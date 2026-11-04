import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { createApp } from "../src/app.js";
import { Application } from "../src/Application.js";
import type { Database } from "../src/repositories/Database.js";
import { seedDeletionHistory } from "./account-deletion.fixture.js";
import { AccountRepository } from "../src/repositories/AccountRepository.js";
import type {
  Account,
  ActorContext,
  IdentityAssertion,
  Row,
} from "../src/domain/types.js";
import type {
  IdentityGateway,
  IdentityRemovalTarget,
} from "../src/gateways/ports.js";
import { AppError } from "../src/domain/errors.js";
import { profileData, centreDetailsData } from "../src/domain/validation.js";
import { TestRoutingGateway, TestMapsGateway } from "./fixtures.js";

/** Real SQL tests use one outer transaction; savepoints isolate failures and everything rolls back. */
class RollbackDatabase implements Database {
  private next = 0;
  private queue: Promise<unknown> = Promise.resolve();
  constructor(readonly client: PoolClient) {}
  async rows<T extends QueryResultRow>(
    sql: string,
    values: unknown[] = [],
  ): Promise<T[]> {
    const result = this.queue.then(
      async () => (await this.client.query<T>(sql, values)).rows,
    );
    this.queue = result.catch(() => undefined);
    return result;
  }
  async transaction<T>(work: (db: Database) => Promise<T>): Promise<T> {
    const point = `test_${++this.next}`;
    await this.client.query(`SAVEPOINT ${point}`);
    try {
      const result = await work(this);
      await this.client.query(`RELEASE SAVEPOINT ${point}`);
      return result;
    } catch (error) {
      await this.client.query(`ROLLBACK TO SAVEPOINT ${point}`);
      await this.client.query(`RELEASE SAVEPOINT ${point}`);
      throw error;
    }
  }
}
class TestIdentity implements IdentityGateway {
  identities = new Map<string, IdentityAssertion>();
  removalError = false;
  deletedSubjects = new Set<string>();
  removedIdentities: IdentityRemovalTarget[] = [];
  nextInviteSubject: string | undefined;
  assertIdentityRemoval() {}
  async removeIdentity(target: IdentityRemovalTarget) {
    this.removedIdentities.push(target);
    if (this.removalError) throw new Error("Synthetic provider unavailable");
    this.deletedSubjects.add((target.subject ?? target.invitedSubject)!);
  }
  async authenticate(token: string) {
    const identity = this.identities.get(token);
    if (!identity || this.deletedSubjects.has(identity.subject))
      throw new AppError(401, "INVALID_TOKEN", "Invalid test token");
    return identity;
  }
  async invite() {
    return { subject: this.nextInviteSubject ?? randomUUID() };
  }
  async terminateSession() {}
}

describe(
  "Backend use-case acceptance against PostgreSQL (all fixtures rolled back)",
  { skip: process.env.RUN_DATABASE_TESTS !== "1" },
  () => {
    let pool: Pool,
      db: RollbackDatabase,
      app: Application,
      server: Server,
      url: string;
    let parent: ActorContext,
      otherParent: ActorContext,
      owner: ActorContext,
      admin: ActorContext;
    let childId: string,
      centreId: string,
      registrationId: string,
      conversationId: string;
    const identity = new TestIdentity();
    const profile = profileData.parse({
      businessIdentifier: `TEST-${randomUUID()}`,
      name: "Acceptance test centre",
      address: `Test address ${randomUUID()}`,
      postalCode: "238801",
      latitude: 1.3521,
      longitude: 103.8198,
      contactEmail: "centre@example.test",
      phoneNumber: "61234567",
      region: "CENTRAL",
      levelsOffered: ["P3"],
      subjectsOffered: ["MATHEMATICS"],
      offerings: [
        {
          subject: "MATHEMATICS",
          level: "P3",
          tutoringType: "GROUP",
          hourlyRate: 35,
        },
      ],
      sessions: [
        {
          day: "MONDAY",
          startTime: "15:00",
          endTime: "16:00",
          level: "P3",
          subject: "MATHEMATICS",
          tutoringType: "GROUP",
        },
      ],
    });
    const maps = new TestMapsGateway({
      address: profile.address,
      postalCode: profile.postalCode,
      latitude: profile.latitude,
      longitude: profile.longitude,
    });
    async function fixture(role: Account["role"]): Promise<ActorContext> {
      const token = randomUUID();
      const assertion: IdentityAssertion = {
        issuer: "urn:tuitionfinder:acceptance-test",
        subject: randomUUID(),
        email: `${randomUUID()}@example.test`,
        emailVerified: true,
        issuedAt: new Date(Date.now() + 5000),
        expiresAt: new Date(Date.now() + 3600000),
      };
      identity.identities.set(token, assertion);
      const account = await db.transaction(async (tx) =>
        new AccountRepository(tx).insert(
          "Acceptance fixture",
          assertion.email,
          role,
          assertion,
        ),
      );
      return {
        account,
        token,
        issuedAt: assertion.issuedAt,
        expiresAt: assertion.expiresAt,
      };
    }
    async function http(
      path: string,
      actor?: ActorContext,
      method = "GET",
      body?: unknown,
    ) {
      const response = await fetch(`${url}/api${path}`, {
        method,
        headers: {
          ...(actor ? { Authorization: `Bearer ${actor.token}` } : {}),
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return {
        status: response.status,
        headers: response.headers,
        body: (await response.json()) as Row,
      };
    }
    before(async () => {
      assert.ok(
        process.env.DATABASE_URL &&
          !process.env.DATABASE_URL.startsWith("replace-with-"),
        "Configure DATABASE_URL for database acceptance tests",
      );
      pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        max: 1,
        connectionTimeoutMillis: 15000,
      });
      const client = await pool.connect();
      await client.query("BEGIN");
      db = new RollbackDatabase(client);
      const dependencies = {
        database: db,
        identity,
        routing: new TestRoutingGateway(),
        maps,
      };
      app = new Application(dependencies);
      parent = await fixture("PARENT");
      otherParent = await fixture("PARENT");
      owner = await fixture("TUITION_CENTRE");
      admin = await fixture("SYSTEM_ADMIN");
      server = createApp(dependencies).listen(0, "127.0.0.1");
      await once(server, "listening");
      url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });
    after(async () => {
      if (server) {
        server.close();
        await once(server, "close");
      }
      if (db) {
        await db.client.query("ROLLBACK");
        db.client.release();
      }
      if (pool) await pool.end();
    });

    it("UC-01 creates one Parent and Shortlist and cannot grant public admin privileges", async () => {
      const token = randomUUID(),
        assertion: IdentityAssertion = {
          issuer: "urn:tuitionfinder:acceptance-test",
          subject: randomUUID(),
          email: `${randomUUID()}@example.test`,
          emailVerified: true,
          issuedAt: new Date(),
          expiresAt: new Date(Date.now() + 3600000),
        };
      identity.identities.set(token, assertion);
      const first = await app.accounts.register(token, "New Parent", "PARENT"),
        second = await app.accounts.register(token, "Retry Parent", "PARENT");
      assert.equal(first.account_id, second.account_id);
      const [count] = await db.rows<{ count: number }>(
        "SELECT count(*)::int AS count FROM parents p JOIN shortlists s ON s.parent_id=p.parent_id WHERE p.account_id=$1",
        [first.account_id],
      );
      assert.equal(count!.count, 1);
      const response = await http("/auth/register", parent, "POST", {
        displayName: "Escalation",
        role: "SYSTEM_ADMIN",
      });
      assert.equal(response.status, 400);
    });
    it("every stakeholder endpoint rejects missing, invalid and wrong-role tokens before its action", async () => {
      const id = randomUUID();
      const cases: [string, string, Account["role"][]][] = [
        ["GET", "/children", ["PARENT"]],
        ["POST", "/children", ["PARENT"]],
        ["PUT", `/children/${id}`, ["PARENT"]],
        ["DELETE", `/children/${id}`, ["PARENT"]],
        ["GET", `/children/${id}/preferences`, ["PARENT"]],
        ["PUT", `/children/${id}/preferences`, ["PARENT"]],
        ["DELETE", `/children/${id}/preferences/origin`, ["PARENT"]],
        ["PATCH", `/children/${id}/preferences/priorities`, ["PARENT"]],
        ["PATCH", `/children/${id}/preferences/primary-mode`, ["PARENT"]],
        ["GET", `/children/${id}/matches`, ["PARENT"]],
        ["POST", `/children/${id}/matches/rank`, ["PARENT"]],
        ["GET", "/shortlist", ["PARENT"]],
        ["GET", "/shortlist/lessons", ["PARENT"]],
        ["POST", "/shortlist/lesson-cart", ["PARENT"]],
        ["PUT", `/shortlist/entries/${id}/children`, ["PARENT"]],
        ["PUT", `/shortlist/lessons/${id}`, ["PARENT"]],
        ["DELETE", `/shortlist/entries/${id}`, ["PARENT"]],
        ["POST", "/shortlist/compare-lessons", ["PARENT"]],
        ["PUT", `/shortlist/${id}`, ["PARENT"]],
        ["DELETE", `/shortlist/${id}`, ["PARENT"]],
        ["POST", "/shortlist/compare", ["PARENT"]],
        ["POST", "/shortlist/compare-modes", ["PARENT"]],
        ["POST", "/shortlist/travel", ["PARENT"]],
        ["GET", "/workspace", ["TUITION_CENTRE"]],
        ["POST", "/workspace/drafts", ["TUITION_CENTRE"]],
        ["PUT", `/workspace/${id}/draft`, ["TUITION_CENTRE"]],
        ["POST", `/workspace/${id}/submit`, ["TUITION_CENTRE"]],
        ["PUT", `/workspace/${id}/profile`, ["TUITION_CENTRE"]],
        ["GET", `/workspace/registrations/${id}`, ["TUITION_CENTRE"]],
        ["PUT", `/workspace/${id}/lessons/draft`, ["TUITION_CENTRE"]],
        ["GET", "/admin/accounts", ["SYSTEM_ADMIN"]],
        ["GET", "/admin/accounts/options", ["SYSTEM_ADMIN"]],
        ["POST", "/admin/accounts", ["SYSTEM_ADMIN"]],
        ["GET", `/admin/accounts/${id}`, ["SYSTEM_ADMIN"]],
        ["PUT", `/admin/accounts/${id}`, ["SYSTEM_ADMIN"]],
        ["POST", `/admin/accounts/${id}/actions`, ["SYSTEM_ADMIN"]],
        ["POST", `/admin/centres/${id}/ownership-transfer`, ["SYSTEM_ADMIN"]],
        ["GET", "/admin/registrations", ["SYSTEM_ADMIN"]],
        ["GET", `/admin/registrations/${id}`, ["SYSTEM_ADMIN"]],
        ["POST", `/admin/registrations/${id}/decision`, ["SYSTEM_ADMIN"]],
        ["GET", "/conversations", ["PARENT", "TUITION_CENTRE"]],
        ["GET", "/conversations/changes", ["PARENT", "TUITION_CENTRE"]],
        ["GET", `/conversations/${id}/changes`, ["PARENT", "TUITION_CENTRE"]],
        ["GET", `/conversations/${id}/updates`, ["PARENT", "TUITION_CENTRE"]],
        ["POST", "/conversations", ["PARENT"]],
        ["GET", `/conversations/${id}/messages`, ["PARENT", "TUITION_CENTRE"]],
        ["POST", `/conversations/${id}/messages`, ["PARENT", "TUITION_CENTRE"]],
        ["POST", `/conversations/${id}/read`, ["PARENT", "TUITION_CENTRE"]],
        ["GET", "/auth/me", ["PARENT", "TUITION_CENTRE", "SYSTEM_ADMIN"]],
        ["POST", "/auth/login", ["PARENT", "TUITION_CENTRE", "SYSTEM_ADMIN"]],
        ["POST", "/auth/logout", ["PARENT", "TUITION_CENTRE", "SYSTEM_ADMIN"]],
      ];
      // A fresh app per actor keeps the production rate limiter enabled without exhausting it.
      for (const actor of [
        undefined,
        { ...parent, token: "invalid-token" },
        parent,
        owner,
        admin,
      ]) {
        const matrix = createApp({
          database: db,
          identity,
          routing: new TestRoutingGateway(),
          maps,
        }).listen(0, "127.0.0.1");
        await once(matrix, "listening");
        const base = `http://127.0.0.1:${(matrix.address() as AddressInfo).port}`;
        try {
          for (const [method, path, allowed] of cases) {
            const invalid = !actor || actor.token === "invalid-token";
            if (!invalid && allowed.includes(actor.account.role)) continue;
            const response = await fetch(`${base}/api${path}`, {
              method,
              headers: {
                ...(actor ? { Authorization: `Bearer ${actor.token}` } : {}),
                "Content-Type": "application/json",
              },
              ...(method === "GET" ? {} : { body: "{}" }),
            });
            assert.equal(
              response.status,
              invalid ? 401 : 403,
              `${actor?.account.role ?? "anonymous"}: ${method} ${path}`,
            );
            await response.arrayBuffer();
          }
        } finally {
          matrix.close();
          await once(matrix, "close");
        }
      }
      for (const actor of [parent, owner, admin]) {
        const result = await http("/auth/me", actor);
        assert.equal(result.status, 200);
        assert.equal((result.body.account as Account).role, actor.account.role);
      }
      assert.equal((await http("/centres")).status, 200);
    });
    it("role changes use current database roles and invalidate old tokens; expired and inactive accounts are rejected", async () => {
      const target = await fixture("PARENT");
      const assertion = identity.identities.get(target.token)!;
      // PostgreSQL now() is fixed at the outer rollback transaction's start time.
      const [transactionClock] = await db.rows<{ now: Date }>(
        "SELECT now() AS now",
      );
      assertion.issuedAt = new Date(transactionClock!.now.getTime() - 5000);
      target.issuedAt = assertion.issuedAt;
      await app.accounts.changeStatus(admin, target.account.account_id, {
        action: "CHANGE_ROLE",
        role: "TUITION_CENTRE",
        confirmed: true,
      });
      assert.equal((await http("/workspace", target)).status, 401);
      const fresh = { ...target, token: randomUUID() };
      identity.identities.set(fresh.token, {
        ...assertion,
        issuedAt: new Date(Date.now() + 1000),
      });
      assert.equal((await http("/children", fresh)).status, 403);
      assert.equal((await http("/workspace", fresh)).status, 200);
      await app.accounts.changeStatus(admin, target.account.account_id, {
        action: "SUSPEND",
        confirmed: false,
      });
      assert.equal((await http("/auth/me", fresh)).status, 403);
      await app.accounts.changeStatus(admin, target.account.account_id, {
        action: "REMOVE",
        confirmed: true,
      });
      assert.equal((await http("/auth/me", fresh)).status, 401);
      const expired = await fixture("PARENT");
      identity.identities.get(expired.token)!.expiresAt = new Date(
        Date.now() - 1000,
      );
      assert.equal((await http("/children", expired)).status, 401);
    });
    it("commits local removal on provider failure and explicitly retries without rewriting history", async () => {
      const target = await fixture("PARENT");
      const id = target.account.account_id;
      const before = identity.removedIdentities.length;
      await assert.rejects(
        app.accounts.changeStatus(admin, id, {
          action: "REMOVE",
          confirmed: false,
        }),
        (e: unknown) =>
          e instanceof AppError && e.code === "CONFIRMATION_REQUIRED",
      );
      assert.equal(identity.removedIdentities.length, before);
      identity.removalError = true;
      try {
        await assert.rejects(
          app.accounts.changeStatus(admin, id, {
            action: "REMOVE",
            confirmed: true,
          }),
          (e: unknown) =>
            e instanceof AppError && e.code === "ACCOUNT_AUTH_REMOVAL_PENDING",
        );
      } finally {
        identity.removalError = false;
      }
      const [removed] = await db.rows<Account>(
        "SELECT * FROM accounts WHERE account_id=$1",
        [id],
      );
      assert.equal(removed!.status, "REMOVED");
      assert.equal((await http("/auth/me", target)).status, 403);
      const latest = identity.removedIdentities.at(-1)!;
      assert.equal(latest.subject, target.account.identity_subject);
      assert.equal(latest.issuer, target.account.identity_issuer);
      const [audit] = await db.rows<{ audit_id: string }>(
        "SELECT audit_id FROM audit_logs WHERE target_id=$1 AND action='ACCOUNT_REMOVED'",
        [id],
      );
      const synced = await app.accounts.changeStatus(admin, id, {
        action: "REMOVE",
        confirmed: true,
        expectedUpdatedAt: (removed!.updated_at as Date).toISOString(),
      });
      assert.deepEqual(synced, { deleted: true, accountId: id });
      assert.equal(
        (await db.rows("SELECT * FROM accounts WHERE account_id=$1", [id]))
          .length,
        0,
      );
      const [retained] = await db.rows(
        "SELECT * FROM audit_logs WHERE audit_id=$1",
        [audit!.audit_id],
      );
      assert.equal(retained!.target_id, null);
      assert.deepEqual(retained!.changed_metadata, { accountDeleted: true });
      const attempts = identity.removedIdentities.length;
      assert.deepEqual(
        await app.accounts.changeStatus(admin, id, {
          action: "REMOVE",
          confirmed: true,
        }),
        { deleted: true, accountId: id },
      );
      assert.equal(identity.removedIdentities.length, attempts);
    });
    it("removes pending invitation identities and prevents onboarding or invitations reusing their removed subject", async () => {
      const invited = await app.accounts.inviteAccount(admin, {
        displayName: "Removal invite fixture",
        contactEmail: `remove-${randomUUID()}@example.test`,
        role: "PARENT",
      });
      const [stored] = await db.rows<Account>(
        "SELECT * FROM accounts WHERE account_id=$1",
        [invited.account_id],
      );
      const subject = stored!.invited_identity_subject as string;
      identity.removalError = true;
      try {
        await assert.rejects(
          app.accounts.changeStatus(admin, invited.account_id, {
            action: "REMOVE",
            confirmed: true,
          }),
          (e: unknown) =>
            e instanceof AppError && e.code === "ACCOUNT_AUTH_REMOVAL_PENDING",
        );
      } finally {
        identity.removalError = false;
      }
      assert.deepEqual(identity.removedIdentities.at(-1), {
        issuer: null,
        subject: null,
        invitedSubject: subject,
      });
      const token = randomUUID();
      identity.identities.set(token, {
        issuer: "https://test.identity",
        subject,
        email: invited.contact_email,
        emailVerified: true,
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + 3600000),
      });
      await assert.rejects(
        app.accounts.register(token, "Do not reactivate", "PARENT"),
        (e: unknown) => e instanceof AppError && e.code === "ACCOUNT_REMOVED",
      );
      identity.nextInviteSubject = subject;
      try {
        await assert.rejects(
          app.accounts.inviteAccount(admin, {
            displayName: "Reused fixture",
            contactEmail: invited.contact_email,
            role: "PARENT",
          }),
          (e: unknown) =>
            e instanceof AppError && e.code === "REMOVED_IDENTITY_REUSED",
        );
      } finally {
        identity.nextInviteSubject = undefined;
      }
      await app.accounts.changeStatus(admin, invited.account_id, {
        action: "REMOVE",
        confirmed: true,
      });
      assert.equal(
        (
          await db.rows("SELECT 1 FROM accounts WHERE account_id=$1", [
            invited.account_id,
          ])
        ).length,
        0,
      );
      await assert.rejects(
        app.accounts.register(token, "Deleted identity", "PARENT"),
        (e: unknown) => e instanceof AppError && e.code === "INVALID_TOKEN",
      );
      const fresh = await app.accounts.inviteAccount(admin, {
        displayName: "Fresh identity",
        contactEmail: invited.contact_email,
        role: "PARENT",
      });
      assert.notEqual(fresh.account_id, invited.account_id);
    });
    it("UC-05/06 persists a child and preferences while blocking another Parent and admins", async () => {
      const created = await http("/children", parent, "POST", {
        name: "Test child",
        level: "P3",
        subjects: ["MATHEMATICS"],
      });
      assert.equal(created.status, 201);
      childId = String(created.body.child_id);
      const data = {
        subject: "MATHEMATICS",
        budget: 50,
        budgetUnit: "HOURLY",
        preferredRegions: ["CENTRAL"],
        availabilitySlots: [
          { day: "MONDAY", startTime: "14:00", endTime: "18:00" },
        ],
      };
      assert.equal(
        (
          await http(
            `/children/${childId}/preferences`,
            otherParent,
            "PUT",
            data,
          )
        ).status,
        404,
      );
      assert.equal(
        (await http(`/children/${childId}/preferences`, admin, "PUT", data))
          .status,
        403,
      );
      assert.equal(
        (await http(`/children/${childId}/preferences`, parent, "PUT", data))
          .status,
        200,
      );
      const context = await app.preferences.context(parent, childId);
      assert.equal(context.preferences.slots.length, 1);
      assert.deepEqual(context.child.subjects, ["MATHEMATICS"]);
      assert.deepEqual(context.preferences.preferred_regions, ["CENTRAL"]);
      assert.deepEqual(context.preferences.comparison_modes, [
        "PUBLIC_TRANSPORT",
        "CAR",
        "BUS",
      ]);
    });
    it("UC-10 snapshot stays immutable when its private draft changes", async () => {
      const draft = await app.registrations.prepareDraft(
        owner,
        centreDetailsData.parse(profile),
      );
      centreId = String(draft!.centre_id);
      const workspaceBefore = await app.registrations.workspace(owner);
      const privateCentre = workspaceBefore.centres.find(
        (c) => c.centre_id === centreId,
      )!;
      assert.equal(privateCentre.approved, false);
      assert.deepEqual(privateCentre.sessions, []);
      const registration = await app.registrations.submitRegistration(
        owner,
        centreId,
        {
          representativeName: "Test representative",
          authorityEvidence: "Synthetic test evidence",
        },
      );
      registrationId = registration.registration_id;
      await app.registrations.prepareDraft(
        owner,
        centreDetailsData.parse({
          ...profile,
          name: "Later private identity edit",
        }),
        centreId,
      );
      const [saved] = await db.rows<{
        submitted_profile: Record<string, unknown>;
      }>(
        "SELECT submitted_profile FROM centre_registrations WHERE registration_id=$1",
        [registrationId],
      );
      assert.equal(saved!.submitted_profile.name, profile.name);
      for (const key of [
        "feePerMonth",
        "offerings",
        "sessions",
        "levelsOffered",
        "subjectsOffered",
      ])
        assert.equal(Object.hasOwn(saved!.submitted_profile, key), false);
      assert.equal(
        (
          await http(`/workspace/${centreId}/lessons/draft`, owner, "PUT", {
            offerings: [],
          })
        ).status,
        403,
      );
      assert.equal(
        (await http(`/workspace/${centreId}/profile`, owner, "PUT", profile))
          .status,
        403,
      );
      assert.equal(
        (await http(`/workspace/registrations/${registrationId}`, parent))
          .status,
        403,
      );
      const centres = await http("/centres");
      assert.equal(JSON.stringify(centres.body).includes(centreId), false);
      await assert.rejects(
        app.registrations.submitRegistration(owner, centreId, {
          representativeName: "Test",
          authorityEvidence: "Test",
        }),
        (error: unknown) =>
          error instanceof AppError && error.code === "REGISTRATION_PENDING",
      );
    });
    it("UC-16 approves identity and ownership without lessons or public visibility", async () => {
      assert.equal(
        (
          await http(
            `/admin/registrations/${registrationId}/decision`,
            owner,
            "POST",
            { decision: "APPROVED", reason: "Test", version: 1 },
          )
        ).status,
        403,
      );
      await assert.rejects(
        app.registrations.reviewRegistration(admin, registrationId, {
          decision: "APPROVED",
          reason: "Test",
          version: 2,
        }),
        (error: unknown) =>
          error instanceof AppError && error.code === "STALE_REVIEW",
      );
      await app.registrations.reviewRegistration(admin, registrationId, {
        decision: "APPROVED",
        reason: "Synthetic fixture approved",
        version: 1,
      });
      assert.equal((await http(`/centres/${centreId}`)).status, 404);
      const workspaceAfter = await app.registrations.workspace(owner);
      const publishedCentre = workspaceAfter.centres.find(
        (c) => c.centre_id === centreId,
      )!;
      assert.equal(publishedCentre.approved, true);
      assert.equal(publishedCentre.is_public, false);
      assert.equal(publishedCentre.owner_account_id, owner.account.account_id);
      assert.equal((publishedCentre.sessions as unknown[]).length, 0);
      assert.deepEqual(publishedCentre.offerings, []);
      const [audit] = await db.rows<{ count: number }>(
        "SELECT count(*)::int AS count FROM audit_logs WHERE target_id=$1 AND action='REGISTRATION_APPROVED'",
        [registrationId],
      );
      assert.equal(audit!.count, 1);
      await assert.rejects(
        app.registrations.reviewRegistration(admin, registrationId, {
          decision: "DENIED",
          reason: "Retry",
          version: 1,
        }),
        (error: unknown) =>
          error instanceof AppError && error.code === "STALE_REVIEW",
      );
    });
    it("UC-11 publishes the first complete lesson only for the approved owner", async () => {
      const stranger = await fixture("TUITION_CENTRE");
      for (const actor of [stranger, parent, admin]) {
        assert.equal(
          (await http(`/workspace/${centreId}/profile`, actor, "PUT", profile))
            .status,
          403,
        );
        assert.equal(
          (
            await http(`/workspace/${centreId}/lessons/draft`, actor, "PUT", {
              offerings: [],
            })
          ).status,
          403,
        );
      }
      await app.profiles.saveLessonDraft(owner, centreId, {
        offerings: [],
        sessions: [],
      });
      assert.equal((await http(`/centres/${centreId}`)).status, 404);
      assert.equal(
        (
          await http(`/workspace/${centreId}/profile`, owner, "PUT", {
            ...profile,
            sessions: [],
          })
        ).status,
        400,
      );
      const broken: Database = {
        rows: async <T extends QueryResultRow>(
          sql: string,
          values?: unknown[],
        ) => {
          if (sql.startsWith("INSERT INTO sessions"))
            throw new Error("Synthetic session write failure");
          return db.rows<T>(sql, values);
        },
        transaction: (work) => db.transaction(async () => work(broken)),
      };
      const brokenApp = new Application({
        database: broken,
        identity,
        routing: new TestRoutingGateway(),
        maps,
      });
      await assert.rejects(
        brokenApp.profiles.updatePublishedProfile(owner, centreId, profile),
        /Synthetic session write failure/,
      );
      assert.equal((await http(`/centres/${centreId}`)).status, 404);
      const published = await app.profiles.updatePublishedProfile(
        owner,
        centreId,
        profile,
      );
      assert.equal(published.is_public, true);
      assert.equal(published.approved, true);
      assert.equal(published.sessions.length, 1);
      assert.equal((await http(`/centres/${centreId}`)).status, 200);
      const sessionsBefore = published.sessions;
      assert.equal(
        (
          await http(`/workspace/${centreId}/profile`, owner, "PUT", {
            ...profile,
            sessions: [],
            offerings: [],
          })
        ).status,
        400,
      );
      assert.deepEqual(
        (await app.discovery.loadCentreDetails(centreId)).centre.sessions,
        sessionsBefore,
      );
    });
    it("persists hourly offerings and separates group/individual lessons without converting legacy fees", async () => {
      // Seed historical monthly data through SQL, never through hourly-only writers.
      await db.rows(
        "UPDATE tuition_centres SET fee_per_month=200,offerings='[]'::jsonb WHERE centre_id=$1",
        [centreId],
      );
      const legacy = (await app.discovery.loadCentreDetails(centreId)).centre;
      assert.equal(legacy.fee_per_month, 200);
      assert.deepEqual(legacy.offerings, []);
      const hourly = profileData.parse({
        ...profile,
        offerings: [
          {
            subject: "MATHEMATICS",
            level: "P3",
            tutoringType: "GROUP",
            hourlyRate: 35.5,
            feeComments: "Minimum 2 hours per lesson",
          },
          {
            subject: "MATHEMATICS",
            level: "P3",
            tutoringType: "INDIVIDUAL",
            hourlyRate: 95,
          },
        ],
        sessions: [
          { ...profile.sessions[0], tutoringType: "GROUP" },
          { ...profile.sessions[0], tutoringType: "INDIVIDUAL" },
        ],
      });
      const published = await app.profiles.updatePublishedProfile(
        owner,
        centreId,
        hourly,
      );
      assert.equal(published.fee_per_month, null);
      assert.equal(published.offerings?.length, 2);
      assert.equal(published.sessions.length, 2);
      const context = await app.preferences.context(parent, childId);
      context.preferences.budget_unit = "HOURLY";
      context.preferences.budget = 50;
      const matched = await app.matching.evaluateCandidate(context, published);
      assert.equal(matched.matches, true);
      assert.equal(matched.fee, 35.5);
      assert.equal(matched.session?.tutoring_type, "GROUP");
      await app.profiles.updatePublishedProfile(owner, centreId, profile);
    });
    it("persists JC academic years, A-level lessons and child years without changing legacy profiles", async () => {
      const child = await http("/children", parent, "POST", {
        name: "Synthetic JC learner",
        level: "JC2",
        subjects: ["MATHEMATICS"],
      });
      assert.equal(child.status, 201);
      const jc = profileData.parse({
        ...profile,
        offerings: [
          {
            subject: "MATHEMATICS",
            level: "JC1",
            tutoringType: "GROUP",
            hourlyRate: 80,
          },
        ],
        sessions: [
          { ...profile.sessions[0], level: "JC1", tutoringType: "GROUP" },
        ],
      });
      try {
        const published = await app.profiles.updatePublishedProfile(
          owner,
          centreId,
          jc,
        );
        assert.deepEqual(published.levels_offered, ["JC1"]);
        assert.equal(Object.hasOwn(published.offerings![0]!, "exam"), false);
        assert.equal(published.sessions[0]?.level, "JC1");
      } finally {
        await app.profiles.updatePublishedProfile(owner, centreId, profile);
      }
    });
    it("UC-07/14 matches through HTTP and reapplies priorities without changing verdicts", async () => {
      const result = await http(`/children/${childId}/matches`, parent);
      assert.equal(result.status, 200);
      const matches = result.body.matches as Row[];
      assert.ok(matches.some((m) => (m.centre as Row).centre_id === centreId));
      const priorities = await http(
        `/children/${childId}/preferences/priorities`,
        parent,
        "PATCH",
        { rankingPriorities: ["RATING", "MONTHLY_FEE"] },
      );
      assert.equal(priorities.status, 200);
      const ranked = await http(
        `/children/${childId}/matches/rank`,
        parent,
        "POST",
        { resultSetId: result.body.resultSetId },
      );
      assert.equal(ranked.status, 200);
      assert.deepEqual(ranked.body.counts, result.body.counts);
      assert.deepEqual(ranked.body.rankingPriorities, ["MONTHLY_FEE"]);
      assert.equal(
        (
          await http(`/children/${childId}/matches/rank`, otherParent, "POST", {
            resultSetId: result.body.resultSetId,
          })
        ).status,
        404,
      );
    });
    it("UC-11 publishes hourly offering edits, rejects monthly writes and requires review for identity changes", async () => {
      const hourly = profileData.parse({
        ...profile,
        offerings: [
          {
            subject: "MATHEMATICS",
            level: "P3",
            tutoringType: "GROUP",
            hourlyRate: 35,
          },
        ],
        sessions: profile.sessions.map((session) => ({
          ...session,
          tutoringType: "GROUP",
        })),
      });
      await assert.rejects(
        app.profiles.updatePublishedProfile(owner, centreId, {
          ...profile,
          feePerMonth: 200,
        }),
      );
      const updated = await app.profiles.updatePublishedProfile(
        owner,
        centreId,
        hourly,
      );
      assert.equal(updated.fee_per_month, null);
      assert.equal(updated.offerings?.[0]?.hourlyRate, 35);
      await assert.rejects(
        app.profiles.updatePublishedProfile(owner, centreId, {
          ...hourly,
          name: "Unreviewed name",
        }),
        (error: unknown) =>
          error instanceof AppError &&
          error.code === "IDENTITY_REVIEW_REQUIRED",
      );
    });
    it("UC-08 idempotently saves references and refuses a twenty-first shortlist centre", async () => {
      assert.equal(
        (await app.shortlist.addCentre(parent, centreId)).added,
        true,
      );
      assert.equal(
        (await app.shortlist.addCentre(parent, centreId)).alreadySaved,
        true,
      );
      let overflowCentreId = "";
      for (let i = 0; i < 20; i++) {
        const [centre] = await db.rows<{ centre_id: string }>(
          "INSERT INTO tuition_centres(name,address,postal_code,latitude,longitude,levels_offered,subjects_offered,offering_source,is_public,published_at) VALUES($1,'Test address','238801',1.3521,103.8198,'{}','{}','SYNTHETIC',true,now()) RETURNING centre_id",
          [`Fixture ${randomUUID()}`],
        );
        if (i < 19) await app.shortlist.addCentre(parent, centre!.centre_id);
        else {
          overflowCentreId = centre!.centre_id;
          await assert.rejects(
            app.shortlist.addCentre(parent, centre!.centre_id),
            (error: unknown) =>
              error instanceof AppError && error.code === "SHORTLIST_FULL",
          );
        }
      }
      await assert.rejects(
        db.transaction(async (tx) =>
          tx.rows(
            "INSERT INTO shortlist_entries(shortlist_id,centre_id) SELECT s.shortlist_id,$1 FROM shortlists s JOIN parents p ON p.parent_id=s.parent_id WHERE p.account_id=$2",
            [overflowCentreId, parent.account.account_id],
          ),
        ),
        (error: unknown) => (error as { code?: string }).code === "23514",
      );
      const listed = await app.shortlist.list(parent);
      assert.equal(listed.entries.length, 20);
      const tagged = await app.shortlist.addCentre(parent, centreId, {
        source: "DETAILS",
        note: "Maths for Emma",
      });
      assert.equal(tagged.contextAdded, true);
      assert.equal(tagged.foundContexts.length, 1);
      const repeatedTag = await app.shortlist.addCentre(parent, centreId, {
        source: "DETAILS",
        note: "Maths for Emma",
      });
      assert.equal(repeatedTag.contextAdded, false);
      const anotherTag = await app.shortlist.addCentre(parent, centreId, {
        source: "DETAILS",
        note: "English for Ben",
      });
      assert.equal(anotherTag.foundContexts.length, 2);
      assert.equal((await app.shortlist.list(parent)).entries.length, 20);
      assert.deepEqual(
        (await app.shortlist.list(parent)).entries.find(
          (entry) => entry.centreId === centreId,
        )!.foundContexts,
        anotherTag.foundContexts,
      );
      assert.equal((await app.shortlist.list(otherParent)).entries.length, 0);
      // Use the fixture Parent's entries; other real Parents may also have saved centres.
      const otherSavedId = listed.entries.find(
        (entry) => entry.centreId !== centreId,
      )!.centreId;
      const comparison = await app.shortlist.compareCentres(parent, childId, [
        centreId,
        otherSavedId,
      ]);
      assert.equal(comparison.columns.length, 2);
      await assert.rejects(
        app.shortlist.compareCentres(otherParent, childId, [
          centreId,
          otherSavedId,
        ]),
        (error: unknown) =>
          error instanceof AppError && error.code === "NOT_SHORTLISTED",
      );
    });
    it("UC-08/09 saves and compares specific lessons while preserving legacy history and retired Sessions", async () => {
      const lessonParent = await fixture("PARENT");
      // A new test Parent has no children or preferences. All records share the outer rollback.
      await app.shortlist.addCentre(lessonParent, centreId, {
        source: "DETAILS",
        note: "Original centre save",
      });
      const legacy = (await app.lessonShortlist.list(lessonParent)).entries[0]!;
      const twoLessons = {
        ...profile,
        sessions: [
          profile.sessions[0]!,
          { ...profile.sessions[0]!, day: "TUESDAY" as const },
        ],
      };
      await app.profiles.updatePublishedProfile(owner, centreId, twoLessons);
      const sessions = await db.rows<{ session_id: string; day: string }>(
        "SELECT session_id,day FROM sessions WHERE centre_id=$1 AND is_active ORDER BY day",
        [centreId],
      );
      assert.equal(sessions.length, 2);
      const first = await app.lessonShortlist.save(
        lessonParent,
        sessions[0]!.session_id,
        { note: "Chosen slot" },
      );
      const converted = await app.lessonShortlist.save(
        lessonParent,
        sessions[0]!.session_id,
        { replaceEntryId: legacy.entryId },
      );
      assert.equal(converted.entryId, legacy.entryId);
      assert.deepEqual(converted.entry.addedAt, legacy.addedAt);
      assert.equal(converted.entry.foundContexts.length, 2);
      assert.notEqual(first.entryId, converted.entryId);
      const second = await app.lessonShortlist.save(
        lessonParent,
        sessions[1]!.session_id,
        {},
      );
      assert.equal(
        (await app.lessonShortlist.list(lessonParent)).entries.length,
        2,
      );
      assert.equal((await app.shortlist.list(lessonParent)).entries.length, 0);
      assert.equal(converted.entry.changed, false);
      assert.equal(converted.entry.lesson!.fee, 35);
      assert.equal(converted.entry.lesson!.feeUnit, "HOURLY");
      const comparison = await app.lessonShortlist.compare(lessonParent, [
        converted.entryId,
        second.entryId,
      ]);
      assert.equal(comparison.columns.length, 2);
      await assert.rejects(
        app.lessonShortlist.compare(otherParent, [
          converted.entryId,
          second.entryId,
        ]),
        (error: unknown) =>
          error instanceof AppError && error.code === "NOT_SHORTLISTED",
      );
      const [tagChild] = await db.rows<{ child_id: string }>(
        `INSERT INTO child_profiles(parent_id,name,level,subjects) SELECT parent_id,'Cart fixture','P6',ARRAY['ENGLISH']::subject[] FROM parents WHERE account_id=$1 RETURNING child_id`,
        [lessonParent.account.account_id],
      );
      // 4416600 requires level-matched child tags and an atomic failure otherwise.
      await assert.rejects(
        app.lessonShortlist.saveCart(
          lessonParent,
          sessions.map((s) => ({ sessionId: s.session_id })),
          [tagChild!.child_id],
        ),
        (error: unknown) =>
          error instanceof AppError && error.code === "CHILD_LEVEL_MISMATCH",
      );
      assert.ok(
        (await app.lessonShortlist.list(lessonParent)).entries.every(
          (entry) => entry.children.length === 0,
        ),
      );
      await db.rows("UPDATE child_profiles SET level='P3' WHERE child_id=$1", [
        tagChild!.child_id,
      ]);
      const tagged = await app.lessonShortlist.saveCart(
        lessonParent,
        sessions.map((s) => ({ sessionId: s.session_id })),
        [tagChild!.child_id],
      );
      assert.equal(tagged.entries.length, 2);
      assert.ok(tagged.entries.every((e) => e.children.length === 1));
      await assert.rejects(
        app.lessonShortlist.saveCart(
          lessonParent,
          [{ sessionId: sessions[0]!.session_id }, { sessionId: randomUUID() }],
          [tagChild!.child_id],
        ),
        /no longer publicly/,
      );
      await db.rows("DELETE FROM child_profiles WHERE child_id=$1", [
        tagChild!.child_id,
      ]);
      assert.ok(
        (await app.lessonShortlist.list(lessonParent)).entries.every(
          (e) => e.children.length === 0,
        ),
      );
      await app.profiles.updatePublishedProfile(owner, centreId, profile);
      const retired = (
        await app.lessonShortlist.list(lessonParent)
      ).entries.find(
        (e) =>
          e.sessionId === sessions.find((s) => s.day === "TUESDAY")!.session_id,
      )!;
      assert.equal(retired.unavailable, true);
      assert.ok(retired.savedLesson);
      assert.equal(
        (
          await db.rows(
            "SELECT session_id FROM sessions WHERE centre_id=$1 AND NOT is_active",
            [centreId],
          )
        ).length >= 1,
        true,
      );
      await assert.rejects(
        app.lessonShortlist.compare(lessonParent, [
          converted.entryId,
          second.entryId,
        ]),
        (error: unknown) =>
          error instanceof AppError && error.code === "LESSON_UNAVAILABLE",
      );
    });
    it("UC-12 enforces participant privacy, unread state and same-key message retries", async () => {
      const conversation = await app.conversations.openConversation(
        parent,
        centreId,
      );
      conversationId = String(conversation!.conversation_id);
      const repeat = await app.conversations.openConversation(parent, centreId);
      assert.equal(repeat!.conversation_id, conversationId);
      const first = await app.conversations.sendMessage(
        parent,
        conversationId,
        { body: "Hello centre", clientSendKey: "retry-test" },
      );
      const again = await app.conversations.sendMessage(
        parent,
        conversationId,
        { body: "Hello centre", clientSendKey: "retry-test" },
      );
      assert.equal(first.message!.message_id, again.message!.message_id);
      assert.equal(again.replayed, true);
      await assert.rejects(
        app.conversations.sendMessage(parent, conversationId, {
          body: "Different message",
          clientSendKey: "retry-test",
        }),
        (error: unknown) =>
          error instanceof AppError && error.code === "SEND_KEY_CONFLICT",
      );
      assert.equal(
        (await http(`/conversations/${conversationId}/messages`, admin)).status,
        403,
      );
      assert.equal(
        (await http(`/conversations/${conversationId}/messages`, otherParent))
          .status,
        404,
      );
      const inbox = await app.conversations.inbox(owner, 50, 0);
      assert.equal(
        inbox.find((c) => c.conversation_id === conversationId)!.unread_count,
        1,
      );
      await app.conversations.markRead(
        owner,
        conversationId,
        String(first.message!.message_id),
      );
      assert.equal(
        (await app.conversations.inbox(owner, 50, 0)).find(
          (c) => c.conversation_id === conversationId,
        )!.unread_count,
        0,
      );
      await app.conversations.sendMessage(parent, conversationId, {
        body: "Second message",
        clientSendKey: "second",
      });
      const latest = await app.conversations.readHistory(
        parent,
        conversationId,
        1,
      );
      assert.equal(latest.messages.length, 1);
      const cursor = latest.nextCursor!;
      const older = await app.conversations.readHistory(
        parent,
        conversationId,
        1,
        String(cursor.before),
        String(cursor.beforeMessageId),
      );
      assert.equal(older.messages.length, 1);
      assert.notEqual(
        older.messages[0]!.message_id,
        latest.messages[0]!.message_id,
      );
    });
    it("UC-12 keeps new messages unread after acknowledgement within one transaction", async () => {
      const first = await app.conversations.sendMessage(
        parent,
        conversationId,
        { body: "Read this first", clientSendKey: randomUUID() },
      );
      await app.conversations.markRead(
        owner,
        conversationId,
        String(first.message!.message_id),
      );
      const second = await app.conversations.sendMessage(
        parent,
        conversationId,
        { body: "New after read", clientSendKey: randomUUID() },
      );
      assert.ok(
        String(second.message!.sent_at) > String(first.message!.sent_at),
      );
      const inbox = await app.conversations.inbox(owner, 50, 0);
      assert.equal(
        inbox.find((c) => c.conversation_id === conversationId)!.unread_count,
        1,
      );
      const history = await app.conversations.readHistory(
        parent,
        conversationId,
        50,
      );
      assert.equal(history.conversation.centre_name, profile.name);
      assert.ok(history.conversation.parent_name);
      assert.match(String(history.messages.at(-1)!.sent_at), /\.\d{6}Z$/);
    });
    it("UC-12 metadata checks and forward updates preserve privacy and precise paging", async () => {
      const before = await app.conversations.changes(parent, conversationId);
      assert.deepEqual(
        await app.conversations.changes(parent, conversationId),
        before,
      );
      const inboxBefore = await app.conversations.changes(owner);
      const sent = await app.conversations.sendMessage(parent, conversationId, {
        body: "Automatic update fixture",
        clientSendKey: randomUUID(),
      });
      const changed = await app.conversations.changes(parent, conversationId);
      assert.notEqual(changed.version, before.version);
      assert.notEqual(
        (await app.conversations.changes(owner)).version,
        inboxBefore.version,
      );
      const history = await app.conversations.readHistory(
        parent,
        conversationId,
        100,
      );
      assert.equal(history.version, changed.version);
      const collected: string[] = [];
      let after: string | undefined, afterId: string | undefined;
      for (let page = 0; page < 100; page++) {
        const next = await app.conversations.updates(
          parent,
          conversationId,
          1,
          after,
          afterId,
        );
        collected.push(...next.messages.map((m) => String(m.message_id)));
        assert.equal(next.version, changed.version);
        if (!next.nextAfter) break;
        after = String(next.nextAfter.after);
        afterId = String(next.nextAfter.afterMessageId);
        assert.match(after, /\.\d{6}Z$/);
      }
      assert.deepEqual(
        collected,
        history.messages.map((m) => String(m.message_id)),
      );
      assert.equal(new Set(collected).size, collected.length);
      const empty = await app.conversations.updates(
        parent,
        conversationId,
        50,
        String(sent.message!.sent_at),
        String(sent.message!.message_id),
      );
      assert.deepEqual(empty.messages, []);
      const ownerBeforeRead = await app.conversations.changes(owner);
      const parentBeforeRead = await app.conversations.changes(parent);
      await app.conversations.markRead(
        owner,
        conversationId,
        String(sent.message!.message_id),
      );
      assert.notEqual(
        (await app.conversations.changes(owner)).version,
        ownerBeforeRead.version,
      );
      assert.equal(
        (await app.conversations.changes(parent)).version,
        parentBeforeRead.version,
      );
      assert.equal(
        (await app.conversations.changes(parent, conversationId)).version,
        changed.version,
      );
      for (const path of [
        "/changes",
        `/${conversationId}/changes`,
        `/${conversationId}/updates`,
      ]) {
        assert.equal((await http(`/conversations${path}`, admin)).status, 403);
        if (path !== "/changes")
          assert.equal(
            (await http(`/conversations${path}`, otherParent)).status,
            404,
          );
        const response = await http(`/conversations${path}`, parent);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("cache-control"), "no-store");
        assert.equal(
          (await http(`/conversations${path}?unexpected=true`, parent)).status,
          400,
        );
      }
      assert.equal(
        (
          await http(
            `/conversations/${conversationId}/updates?after=${encodeURIComponent(String(sent.message!.sent_at))}`,
            parent,
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await http(
            `/conversations/${conversationId}/updates?limit=101`,
            parent,
          )
        ).status,
        400,
      );
    });
    it("UC-12 inbox and thread consistently deny stale centre approval while Parent history remains read-only", async () => {
      const [original] = await db.rows(
        "SELECT applicant_account_id FROM centre_registrations WHERE registration_id=$1",
        [registrationId],
      );
      try {
        await db.rows(
          "UPDATE centre_registrations SET applicant_account_id=$1 WHERE registration_id=$2",
          [otherParent.account.account_id, registrationId],
        );
        assert.equal(
          (await app.conversations.inbox(owner, 50, 0)).some(
            (c) => c.conversation_id === conversationId,
          ),
          false,
        );
        await assert.rejects(
          app.conversations.readHistory(owner, conversationId, 50),
          (e: unknown) =>
            e instanceof AppError && e.code === "CENTRE_NOT_APPROVED",
        );
        assert.equal(
          (await app.conversations.updates(parent, conversationId, 50)).canSend,
          false,
        );
        for (const action of [
          () => app.conversations.changes(owner, conversationId),
          () => app.conversations.updates(owner, conversationId, 50),
        ]) {
          await assert.rejects(
            action,
            (e: unknown) =>
              e instanceof AppError && e.code === "CENTRE_NOT_APPROVED",
          );
        }
        const history = await app.conversations.readHistory(
          parent,
          conversationId,
          50,
        );
        assert.equal(history.canSend, false);
        assert.ok(history.messages.length);
      } finally {
        await db.rows(
          "UPDATE centre_registrations SET applicant_account_id=$1 WHERE registration_id=$2",
          [original!.applicant_account_id, registrationId],
        );
      }
    });
    it("UC-06 persists and clears departure readiness without changing lesson windows", async () => {
      const data = {
        subject: "MATHEMATICS" as const,
        budget: 300,
        preferredRegions: ["CENTRAL" as const],
        availabilitySlots: [
          {
            day: "MONDAY" as const,
            startTime: "14:00",
            endTime: "18:00",
            departureTime: "13:15",
          },
        ],
        origin: null,
        primaryTransportMode: "PUBLIC_TRANSPORT" as const,
        comparisonModes: ["PUBLIC_TRANSPORT" as const, "BUS" as const],
      };
      await app.preferences.savePreferences(parent, childId, data);
      const saved = await app.preferences.loadPreferences(parent, childId);
      assert.equal(saved.slots[0]!.departure_time, "13:15:00");
      assert.equal(saved.slots[0]!.start_time, "14:00:00");
      assert.equal(saved.slots[0]!.end_time, "18:00:00");
      await app.preferences.savePreferences(parent, childId, {
        ...data,
        availabilitySlots: data.availabilitySlots.map((slot) => ({
          ...slot,
          departureTime: null,
        })),
      });
      assert.equal(
        (await app.preferences.loadPreferences(parent, childId)).slots[0]!
          .departure_time,
        null,
      );
    });
    it("UC-13 exact-lesson travel revalidates public Sessions and owns multi-lesson selections", async () => {
      const travelParent = await fixture("PARENT");
      const child = await app.children.createChild(travelParent, {
        name: "Travel child",
        level: "P3",
        subjects: ["MATHEMATICS"],
      });
      await app.preferences.savePreferences(travelParent, child.child_id, {
        subject: "MATHEMATICS",
        budget: 300,
        preferredRegions: ["CENTRAL"],
        origin: null,
        primaryTransportMode: "PUBLIC_TRANSPORT",
        comparisonModes: ["PUBLIC_TRANSPORT", "BUS"],
        availabilitySlots: [
          {
            day: "MONDAY",
            startTime: "00:00",
            endTime: "23:59",
            departureTime: "12:00",
          },
        ],
      });
      const [row] = await db.rows<{ session_id: string }>(
        "SELECT session_id FROM sessions WHERE centre_id=$1 AND is_active LIMIT 1",
        [centreId],
      );
      const noOrigin = await http("/shortlist/travel", travelParent, "POST", {
        childId: child.child_id,
        sessionIds: [row!.session_id],
        modes: ["BUS", "CAR"],
      });
      assert.equal(noOrigin.status, 200);
      assert.equal(
        (noOrigin.body.journeys as { addOrigin: boolean }[])[0]!.addOrigin,
        true,
      );
      assert.equal(
        (
          await http("/shortlist/travel", otherParent, "POST", {
            childId: child.child_id,
            sessionIds: [row!.session_id],
            modes: ["BUS", "CAR"],
          })
        ).status,
        404,
      );
      assert.equal(
        (
          await http("/shortlist/travel", travelParent, "POST", {
            childId: child.child_id,
            sessionIds: [row!.session_id, row!.session_id],
            modes: ["BUS", "CAR"],
          })
        ).status,
        400,
      );
      const [second] = await db.rows<{ session_id: string }>(
        "INSERT INTO sessions(centre_id,day,start_time,end_time,subject,level,tutoring_type) VALUES($1,'FRIDAY','09:00','10:00','MATHEMATICS','P3','GROUP') RETURNING session_id",
        [centreId],
      );
      assert.equal(
        (
          await http("/shortlist/travel", travelParent, "POST", {
            childId: child.child_id,
            sessionIds: [row!.session_id, second!.session_id],
            modes: ["BUS", "CAR"],
          })
        ).status,
        403,
      );
      await app.lessonShortlist.save(travelParent, row!.session_id, {});
      await app.lessonShortlist.save(travelParent, second!.session_id, {});
      const sameCentre = await app.shortlist.compareLessonModes(
        travelParent,
        child.child_id,
        [row!.session_id, second!.session_id],
        ["BUS", "CAR"],
      );
      assert.equal(sameCentre.journeys.length, 2);
      assert.notEqual(
        sameCentre.journeys[0]!.session.session_id,
        sameCentre.journeys[1]!.session.session_id,
      );
      await db.rows("UPDATE sessions SET is_active=false WHERE session_id=$1", [
        second!.session_id,
      ]);
      await assert.rejects(
        app.shortlist.compareLessonModes(
          travelParent,
          child.child_id,
          [second!.session_id],
          ["BUS", "CAR"],
        ),
        (e) => e instanceof AppError && e.code === "LESSON_UNAVAILABLE",
      );
    });
    it("UC-13 compares the same lesson across modes without changing the primary mode", async () => {
      await app.preferences.savePreferences(parent, childId, {
        subject: "MATHEMATICS",
        budget: 300,
        preferredRegions: ["CENTRAL"],
        availabilitySlots: [
          { day: "MONDAY", startTime: "14:00", endTime: "18:00" },
        ],
        origin: {
          address: "Test origin",
          latitude: 1.3,
          longitude: 103.8,
          bufferMinutes: 5,
          maxTravelMinutes: 45,
        },
        primaryTransportMode: "PUBLIC_TRANSPORT",
        comparisonModes: ["PUBLIC_TRANSPORT", "BUS", "CAR"],
      });
      const compared = await app.shortlist.compareModes(
        parent,
        childId,
        [centreId],
        ["PUBLIC_TRANSPORT", "BUS"],
      );
      const estimates = compared.centres[0]!.estimates;
      assert.equal(estimates.length, 2);
      assert.equal(estimates[0]!.sessionId, estimates[1]!.sessionId);
      assert.equal(estimates[0]!.arrivalTime, estimates[1]!.arrivalTime);
      assert.equal(estimates[0]!.effectiveMinutes, 30.25);
      assert.equal(
        (await app.preferences.context(parent, childId)).preferences
          .primary_transport_mode,
        "PUBLIC_TRANSPORT",
      );
      await app.preferences.setPriorities(parent, childId, [
        "TRAVEL_TIME",
        "MONTHLY_FEE",
      ]);
      const withoutOrigin = await app.preferences.removeOrigin(parent, childId);
      assert.equal(withoutOrigin.origin_address, null);
      assert.deepEqual(withoutOrigin.ranking_priorities, ["MONTHLY_FEE"]);
    });
    it("UC-16 denial preserves prior publication and a failed audit rolls back the decision", async () => {
      await app.registrations.prepareDraft(
        owner,
        centreDetailsData.parse({ ...profile, name: "Proposed identity" }),
        centreId,
      );
      const denied = await app.registrations.submitRegistration(
        owner,
        centreId,
        { representativeName: "Test", authorityEvidence: "Test" },
      );
      await app.registrations.reviewRegistration(
        admin,
        denied.registration_id,
        {
          decision: "DENIED",
          reason: "Synthetic denial",
          version: denied.version,
        },
      );
      assert.equal(
        (await app.discovery.loadCentreDetails(centreId)).centre.name,
        profile.name,
      );
      const retried = await app.registrations.submitRegistration(
        owner,
        centreId,
        { representativeName: "Test", authorityEvidence: "Test" },
      );
      const failing: Database = {
        rows: async <T extends QueryResultRow>(
          sql: string,
          values?: unknown[],
        ) => {
          if (sql.startsWith("INSERT INTO audit_logs"))
            throw new Error("Simulated audit failure");
          return db.rows<T>(sql, values);
        },
        transaction: (work) => db.transaction(async () => work(failing)),
      };
      const failureApp = new Application({
        database: failing,
        identity,
        routing: new TestRoutingGateway(),
        maps,
      });
      await assert.rejects(
        failureApp.registrations.reviewRegistration(
          admin,
          retried.registration_id,
          { decision: "APPROVED", reason: "Test", version: retried.version },
        ),
        /Simulated audit failure/,
      );
      const [registration] = await db.rows(
        "SELECT status FROM centre_registrations WHERE registration_id=$1",
        [retried.registration_id],
      );
      assert.equal(registration!.status, "PENDING");
      assert.equal(
        (await app.discovery.loadCentreDetails(centreId)).centre.name,
        profile.name,
      );
      const beforeApproval = (await app.discovery.loadCentreDetails(centreId))
        .centre;
      await app.registrations.reviewRegistration(
        admin,
        retried.registration_id,
        {
          decision: "APPROVED",
          reason: "Reviewed identity only",
          version: retried.version,
        },
      );
      const afterApproval = (await app.discovery.loadCentreDetails(centreId))
        .centre;
      assert.equal(afterApproval.name, "Proposed identity");
      assert.deepEqual(afterApproval.sessions, beforeApproval.sessions);
      assert.deepEqual(afterApproval.offerings, beforeApproval.offerings);
      assert.equal(afterApproval.fee_per_month, beforeApproval.fee_per_month);
      const [storedDraft] = await db.rows<{ profile_data: { name: string } }>(
        "SELECT profile_data FROM centre_drafts WHERE centre_id=$1",
        [centreId],
      );
      assert.equal(storedDraft!.profile_data.name, "Proposed identity");
    });
    it("UC-15 suspension disables approval and sending; self-suspension is blocked", async () => {
      await assert.rejects(
        app.accounts.changeStatus(admin, admin.account.account_id, {
          action: "SUSPEND",
          confirmed: false,
        }),
        (error: unknown) =>
          error instanceof AppError && error.code === "SELF_ACCESS_CHANGE",
      );
      await app.accounts.changeStatus(admin, owner.account.account_id, {
        action: "SUSPEND",
        confirmed: false,
      });
      assert.equal(
        (await app.discovery.loadCentreDetails(centreId)).centre.approved,
        false,
      );
      assert.equal((await http("/workspace", owner)).status, 403);
      await assert.rejects(
        app.conversations.sendMessage(parent, conversationId, {
          body: "Blocked",
          clientSendKey: "blocked",
        }),
        (error: unknown) =>
          error instanceof AppError && error.code === "MESSAGING_UNAVAILABLE",
      );
      await app.accounts.changeStatus(admin, owner.account.account_id, {
        action: "REACTIVATE",
        confirmed: false,
      });
    });
    it("UC-15 invitations bind the intended identity and role changes protect domain dependencies", async () => {
      const invitation = await app.accounts.inviteAccount(admin, {
        displayName: "Invited representative",
        contactEmail: `${randomUUID()}@example.test`,
        role: "TUITION_CENTRE",
      });
      assert.equal(invitation.status, "INVITED");
      const [stored] = await db.rows<{ invited_identity_subject: string }>(
        "SELECT invited_identity_subject FROM accounts WHERE account_id=$1",
        [invitation.account_id],
      );
      const token = randomUUID();
      identity.identities.set(token, {
        issuer: "urn:tuitionfinder:acceptance-test",
        subject: stored!.invited_identity_subject,
        email: invitation.contact_email,
        emailVerified: true,
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + 3600000),
      });
      assert.equal(
        (await app.accounts.acceptInvitation(token)).account_id,
        invitation.account_id,
      );
      await assert.rejects(
        app.accounts.changeStatus(admin, parent.account.account_id, {
          action: "CHANGE_ROLE",
          confirmed: true,
          role: "TUITION_CENTRE",
        }),
        (error: unknown) =>
          error instanceof AppError && error.code === "ROLE_DEPENDENCIES",
      );
      const transferable = await fixture("PARENT");
      await app.accounts.changeStatus(admin, transferable.account.account_id, {
        action: "CHANGE_ROLE",
        confirmed: true,
        role: "TUITION_CENTRE",
      });
      assert.equal(
        (
          await db.rows("SELECT parent_id FROM parents WHERE account_id=$1", [
            transferable.account.account_id,
          ])
        ).length,
        0,
      );
    });
    it("UC-15 administrative projections, dependent filters, duplicate contacts and stale writes stay scoped", async () => {
      const viewed = await app.accounts.viewAccount(
        admin,
        owner.account.account_id,
      );
      assert.ok(viewed.centres.some((c) => c.centre_id === centreId));
      const projected = viewed.centres.find((c) => c.centre_id === centreId)!;
      assert.equal(
        (projected.profile as Record<string, unknown>).businessIdentifier,
        profile.businessIdentifier,
      );
      assert.ok(
        !("offerings" in (projected.profile as Record<string, unknown>)),
      );
      const options = await http(
        "/admin/accounts/options?role=TUITION_CENTRE",
        admin,
      );
      assert.equal(options.status, 200);
      assert.equal(options.headers.get("cache-control"), "no-store");
      assert.ok(Array.isArray(options.body.roles));
      assert.ok(Array.isArray(options.body.statuses));
      assert.equal(
        (await http("/admin/accounts/options?unexpected=1", admin)).status,
        400,
      );
      assert.equal((await http("/auth/invitation")).status, 401);
      const target = await fixture("PARENT");
      await assert.rejects(
        app.accounts.updateAccount(admin, target.account.account_id, {
          displayName: "Duplicate",
          contactEmail: parent.account.contact_email,
        }),
        (e: unknown) => e instanceof AppError && e.code === "DUPLICATE_ACCOUNT",
      );
      await assert.rejects(
        app.accounts.updateAccount(admin, target.account.account_id, {
          displayName: "Stale",
          contactEmail: target.account.contact_email,
          expectedUpdatedAt: new Date(0).toISOString(),
        }),
        (e: unknown) => e instanceof AppError && e.code === "ACCOUNT_STALE",
      );
      const fresh = await app.accounts.viewAccount(
        admin,
        target.account.account_id,
      );
      const observed = new Date(String(fresh.account.updated_at)).toISOString();
      // Preserve pg's millisecond value, rather than its human-readable Date string.
      const timestamp =
        fresh.account.updated_at instanceof Date
          ? fresh.account.updated_at.toISOString()
          : observed;
      const updated = await app.accounts.updateAccount(
        admin,
        target.account.account_id,
        {
          displayName: "Updated fixture",
          contactEmail: target.account.contact_email,
          expectedUpdatedAt: timestamp,
        },
      );
      assert.equal(updated.display_name, "Updated fixture");
      await assert.rejects(
        app.accounts.changeStatus(admin, target.account.account_id, {
          action: "SUSPEND",
          confirmed: true,
          expectedUpdatedAt: new Date(0).toISOString(),
        }),
        (e: unknown) => e instanceof AppError && e.code === "ACCOUNT_STALE",
      );
      await assert.rejects(
        app.registrations.initiateOwnershipTransfer(
          admin,
          centreId,
          owner.account.account_id,
          profile,
          { representativeName: "Stale", authorityEvidence: "Fixture" },
          true,
          randomUUID(),
        ),
        (e: unknown) => e instanceof AppError && e.code === "OWNERSHIP_CHANGED",
      );
    });
    it("UC-15 invitation lookup and repeated acceptance bind only the intended verified identity", async () => {
      const invited = await app.accounts.inviteAccount(admin, {
        displayName: "Invitation fixture",
        contactEmail: `${randomUUID()}@example.test`,
        role: "PARENT",
      });
      const [stored] = await db.rows(
        "SELECT invited_identity_subject FROM accounts WHERE account_id=$1",
        [invited.account_id],
      );
      const token = randomUUID();
      identity.identities.set(token, {
        issuer: "urn:tuitionfinder:acceptance-test",
        subject: String(stored!.invited_identity_subject),
        email: invited.contact_email,
        emailVerified: true,
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + 3600000),
      });
      const pending = await app.accounts.invitation(token);
      assert.equal(pending.status, "INVITED");
      assert.equal(pending.role, "PARENT");
      assert.ok(!("invited_identity_subject" in pending));
      await assert.rejects(
        app.accounts.invitation(otherParent.token),
        (e: unknown) =>
          e instanceof AppError && e.code === "INVITATION_NOT_FOUND",
      );
      assert.equal(
        (await app.accounts.acceptInvitation(token)).account_id,
        invited.account_id,
      );
      assert.equal(
        (await app.accounts.acceptInvitation(token)).account_id,
        invited.account_id,
      );
      assert.equal((await app.accounts.invitation(token)).status, "ACTIVE");
      const [count] = await db.rows<{ count: number }>(
        "SELECT count(*)::int AS count FROM parents p JOIN shortlists s ON s.parent_id=p.parent_id WHERE p.account_id=$1",
        [invited.account_id],
      );
      assert.equal(count!.count, 1);
    });
    it("UC-15/16 ownership transfer keeps prior ownership until reviewed approval", async () => {
      // Resolve the outstanding identity proposal by denial before initiating a separate transfer.
      const [pending] = await db.rows<{
        registration_id: string;
        version: number;
      }>(
        "SELECT registration_id,version FROM centre_registrations WHERE centre_id=$1 AND status='PENDING'",
        [centreId],
      );
      if (pending)
        await app.registrations.reviewRegistration(
          admin,
          pending.registration_id,
          {
            decision: "DENIED",
            reason: "Close synthetic proposal",
            version: pending.version,
          },
        );
      const newOwner = await fixture("TUITION_CENTRE");
      const transfer = await app.registrations.initiateOwnershipTransfer(
        admin,
        centreId,
        newOwner.account.account_id,
        profile,
        {
          representativeName: "New representative",
          authorityEvidence: "Synthetic transfer evidence",
        },
        true,
      );
      const [before] = await db.rows(
        "SELECT owner_account_id FROM tuition_centres WHERE centre_id=$1",
        [centreId],
      );
      assert.equal(before!.owner_account_id, owner.account.account_id);
      await app.registrations.reviewRegistration(
        admin,
        transfer.registration_id,
        {
          decision: "APPROVED",
          reason: "Reviewed synthetic authority",
          version: transfer.version,
        },
      );
      const [after] = await db.rows(
        "SELECT owner_account_id FROM tuition_centres WHERE centre_id=$1",
        [centreId],
      );
      assert.equal(after!.owner_account_id, newOwner.account.account_id);
      assert.equal(
        (
          await http(`/workspace/${centreId}/lessons/draft`, owner, "PUT", {
            offerings: [],
          })
        ).status,
        403,
      );
      assert.equal(
        (await http(`/workspace/${centreId}/profile`, owner, "PUT", profile))
          .status,
        403,
      );
      assert.equal(
        (await http(`/conversations/${conversationId}/messages`, owner)).status,
        404,
      );
      assert.equal(
        (await http(`/conversations/${conversationId}/messages`, newOwner))
          .status,
        200,
      );
      const [audit] = await db.rows(
        "SELECT count(*)::int AS count FROM audit_logs WHERE target_id=$1 AND action='OWNERSHIP_TRANSFERRED'",
        [centreId],
      );
      assert.equal(audit!.count, 1);
    });
    it("UC-06 subject-only preferences round-trip NULL budget and empty slots through HTTP", async () => {
      const created = await http("/children", parent, "POST", {
        name: "Optional filters",
        level: "P3",
        subjects: ["MATHEMATICS"],
      });
      const id = String(created.body.child_id);
      const saved = await http(`/children/${id}/preferences`, parent, "PUT", {
        subject: "MATHEMATICS",
      });
      assert.equal(saved.status, 200);
      const loaded = await http(`/children/${id}/preferences`, parent);
      assert.equal(loaded.body.budget, null);
      assert.deepEqual(loaded.body.slots, []);
      assert.equal((loaded.body.preferred_regions as string[]).length, 5);
      assert.equal(
        (await http(`/children/${id}/preferences`, otherParent)).status,
        404,
      );
      const context = await app.preferences.context(parent, id);
      assert.equal(context.preferences.budget, null);
      const changed = await http(`/children/${id}/preferences`, parent, "PUT", {
        subject: "MATHEMATICS",
        budget: 40,
        budgetUnit: "HOURLY",
      });
      assert.equal(changed.status, 200);
      assert.equal(
        (await app.preferences.context(parent, id)).preferences.budget,
        40,
      );
      assert.equal(
        (
          await http(`/children/${id}/preferences`, parent, "PUT", {
            subject: "MATHEMATICS",
            budget: null,
          })
        ).status,
        200,
      );
      assert.equal(
        (await app.preferences.context(parent, id)).preferences.budget,
        null,
      );
    });
    it("UC-02 logout immediately revokes the bearer token; confirmed child deletion cascades", async () => {
      assert.equal(
        (
          await http(`/children/${childId}`, parent, "DELETE", {
            confirmed: false,
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await http(`/children/${childId}`, parent, "DELETE", {
            confirmed: true,
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await db.rows(
            "SELECT preferences_id FROM search_preferences WHERE child_id=$1",
            [childId],
          )
        ).length,
        0,
      );
      assert.equal((await http("/auth/logout", parent, "POST")).status, 200);
      assert.equal((await http("/children", parent)).status, 401);
    });
    it("rejects unauthenticated direct requests and keeps private tables behind RLS", async () => {
      assert.equal((await http("/children")).status, 401);
      const [state] = await db.rows<{ secure: boolean }>(
        "SELECT bool_and(relrowsecurity) AS secure FROM pg_class WHERE relnamespace='public'::regnamespace AND relname=ANY($1::text[])",
        [
          [
            "accounts",
            "child_profiles",
            "centre_drafts",
            "centre_registrations",
            "messages",
            "audit_logs",
          ],
        ],
      );
      assert.equal(state!.secure, true);
    });
    it("permanently purges private data while native shared history remains anonymous, private and read-only", async () => {
      const a = {
        admin,
        owner: await fixture("TUITION_CENTRE"),
        parent: await fixture("PARENT"),
        other: await fixture("PARENT"),
        former: await fixture("TUITION_CENTRE"),
        reviewer: await fixture("SYSTEM_ADMIN"),
      };
      const d = await seedDeletionHistory(db, a);
      const before = identity.removedIdentities.length;
      const blocked = await http(
        `/admin/accounts/${a.owner.account.account_id}/actions`,
        admin,
        "POST",
        { action: "REMOVE", confirmed: true },
      );
      assert.equal(blocked.status, 409);
      assert.equal(
        (blocked.body.error as Row).code,
        "CENTRE_TRANSFER_REQUIRED",
      );
      assert.equal(identity.removedIdentities.length, before);
      const removal = await http(
        `/admin/accounts/${a.parent.account.account_id}/actions`,
        admin,
        "POST",
        { action: "REMOVE", confirmed: true },
      );
      assert.equal(removal.status, 200);
      assert.deepEqual(removal.body, {
        deleted: true,
        accountId: a.parent.account.account_id,
      });
      for (const [table, key, id] of [
        ["accounts", "account_id", a.parent.account.account_id],
        ["parents", "parent_id", d.parentId],
        ["child_profiles", "child_id", d.childId],
        ["search_preferences", "preferences_id", d.preferencesId],
        ["availability_slots", "preferences_id", d.preferencesId],
        ["shortlists", "parent_id", d.parentId],
        ["shortlist_entries", "entry_id", d.entryId],
        ["shortlist_entry_children", "child_id", d.childId],
      ])
        assert.equal(
          (await db.rows(`SELECT 1 FROM ${table} WHERE ${key}=$1`, [id]))
            .length,
          0,
          table,
        );
      const inbox = await app.conversations.inbox(a.owner, 50, 0);
      const item = inbox.find((r) => r.conversation_id === d.conversationId)!;
      assert.equal(item.parent_name, "Deleted parent");
      assert.equal(item.can_send, false);
      assert.equal(item.unread_count, 1);
      const messages = await http(
        `/conversations/${d.conversationId}/messages`,
        a.owner,
      );
      assert.equal(messages.status, 200);
      assert.equal(messages.body.canSend, false);
      assert.equal(
        (messages.body.messages as Row[]).find(
          (m) => m.body === "Preserved parent question",
        )!.sender_account_id,
        null,
      );
      assert.equal(
        (await http(`/conversations/${d.conversationId}/messages`, a.other))
          .status,
        404,
      );
      assert.equal(
        (await http(`/conversations/${d.conversationId}/messages`, admin))
          .status,
        403,
      );
      assert.equal(
        (
          await http(
            `/conversations/${d.conversationId}/messages`,
            a.owner,
            "POST",
            { body: "No recipient", clientSendKey: randomUUID() },
          )
        ).status,
        409,
      );
      await app.accounts.changeStatus(admin, a.former.account.account_id, {
        action: "REMOVE",
        confirmed: true,
      });
      await app.accounts.changeStatus(admin, a.reviewer.account.account_id, {
        action: "REMOVE",
        confirmed: true,
      });
      const [old] = await db.rows(
        "SELECT * FROM centre_registrations WHERE registration_id=$1",
        [d.historyId],
      );
      assert.equal(old!.applicant_account_id, null);
      assert.equal(old!.representative_name, "Account deleted");
      assert.equal(old!.authority_evidence, "Account deleted");
      const [pending] = await db.rows(
        "SELECT * FROM centre_registrations WHERE registration_id=$1",
        [d.pendingId],
      );
      assert.equal(pending!.status, "DENIED");
      assert.equal(pending!.applicant_account_id, null);
      const [current] = await db.rows(
        "SELECT * FROM centre_registrations WHERE registration_id=$1",
        [d.approvedId],
      );
      assert.equal(current!.status, "APPROVED");
      assert.equal(current!.previous_registration_id, d.historyId);
      assert.equal(current!.decided_by_account_id, null);
      assert.ok(current!.decided_at);
      const [centre] = await db.rows(
        "SELECT * FROM tuition_centres WHERE centre_id=$1",
        [d.centreId],
      );
      assert.equal(centre!.owner_account_id, a.owner.account.account_id);
      assert.equal(centre!.current_approved_registration_id, d.approvedId);
      assert.equal(
        (
          await app.conversations.readHistory(
            a.owner,
            d.otherConversationId,
            50,
          )
        ).canSend,
        true,
      );
      const [audit] = await db.rows(
        "SELECT * FROM audit_logs WHERE audit_id=$1",
        [d.auditId],
      );
      assert.equal(audit!.actor_account_id, null);
      assert.equal(audit!.target_id, null);
      assert.deepEqual(audit!.changed_metadata, { accountDeleted: true });
      assert.equal(
        (await http(`/admin/accounts/${a.parent.account.account_id}`, admin))
          .status,
        404,
      );
      assert.deepEqual(
        (
          await http(
            `/admin/accounts/${a.parent.account.account_id}/actions`,
            admin,
            "POST",
            { action: "REMOVE", confirmed: true },
          )
        ).body,
        { deleted: true, accountId: a.parent.account.account_id },
      );
    });
  },
);
