import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { it } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { Database } from "../src/repositories/Database.js";
import type { Row, ActorContext, Role } from "../src/domain/types.js";
import type { IdentityGateway } from "../src/gateways/ports.js";
import { AccountRepository } from "../src/repositories/AccountRepository.js";
import { AccountControl } from "../src/controls/AccountControl.js";
import { ConversationControl } from "../src/controls/ConversationControl.js";
import { AppError } from "../src/domain/errors.js";
import { seedDeletionHistory } from "./account-deletion.fixture.js";
const folder = new URL("../prisma/migrations/", import.meta.url),
  migration = "20261023120000_account_deletion_history";
class EngineDb implements Database {
  private next = 0;
  constructor(readonly engine: PGlite) {}
  async rows<T extends Row>(sql: string, values: unknown[] = []): Promise<T[]> {
    return (
      await this.engine.query<T>(
        sql,
        values.map((v) =>
          Array.isArray(v)
            ? `{${v.map((x) => JSON.stringify(String(x))).join(",")}}`
            : v,
        ),
      )
    ).rows;
  }
  async transaction<T>(work: (db: Database) => Promise<T>): Promise<T> {
    const id = `delete_${++this.next}`;
    await this.engine.exec(`SAVEPOINT ${id}`);
    try {
      const value = await work(this);
      await this.engine.exec(`RELEASE SAVEPOINT ${id}`);
      return value;
    } catch (e) {
      await this.engine.exec(
        `ROLLBACK TO SAVEPOINT ${id}; RELEASE SAVEPOINT ${id}`,
      );
      throw e;
    }
  }
}
async function setup(include = true) {
  const engine = new PGlite(),
    db = new EngineDb(engine);
  for (const name of (await readdir(folder)).sort())
    if (/^\d/.test(name) && (include || name < migration))
      await engine.exec(
        await readFile(new URL(`${name}/migration.sql`, folder), "utf8"),
      );
  async function actor(role: Role) {
    const subject = randomUUID();
    const account = await new AccountRepository(db).insert(
      "Synthetic " + role,
      `${randomUUID()}@example.test`,
      role,
      {
        issuer: "https://fixture.supabase.test/auth/v1",
        subject,
        email: "fixture@example.test",
        emailVerified: true,
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + 3600000),
      },
    );
    return {
      account,
      token: subject,
      issuedAt: new Date(Date.now() + 1000),
      expiresAt: new Date(Date.now() + 3600000),
    } as ActorContext;
  }
  const actors = {
    admin: await actor("SYSTEM_ADMIN"),
    owner: await actor("TUITION_CENTRE"),
    parent: await actor("PARENT"),
    other: await actor("PARENT"),
    former: await actor("TUITION_CENTRE"),
    reviewer: await actor("SYSTEM_ADMIN"),
  };
  const data = await seedDeletionHistory(db, actors);
  const identity: IdentityGateway = {
    async authenticate() {
      throw new Error("Unused");
    },
    async invite() {
      throw new Error("Unused");
    },
    async terminateSession() {},
    assertIdentityRemoval() {},
    async removeIdentity() {},
  };
  const control = new AccountControl(new AccountRepository(db), identity),
    chat = new ConversationControl(control, db);
  return { engine, db, actors, data, control, chat };
}
async function snapshot(db: Database) {
  const names = await db.rows<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
  );
  const result: Record<string, unknown> = {};
  for (const { tablename } of names)
    result[tablename] = await db.rows(
      `SELECT count(*)::text AS count,md5(COALESCE(string_agg(t::text,E'\\n' ORDER BY t::text),'')) AS checksum FROM "${tablename}" t`,
    );
  return result;
}
it("account deletion migration preserves existing rows and supports nullable history links with rollback", async () => {
  const f = await setup(false);
  try {
    const before = await snapshot(f.db);
    await f.engine.exec(
      await readFile(new URL(`${migration}/migration.sql`, folder), "utf8"),
    );
    assert.deepEqual(await snapshot(f.db), before);
    await f.engine.exec("BEGIN");
    await f.control.changeStatus(
      f.actors.admin,
      f.actors.parent.account.account_id,
      { action: "REMOVE", confirmed: true },
    );
    assert.equal(
      (
        await f.db.rows("SELECT 1 FROM accounts WHERE account_id=$1", [
          f.actors.parent.account.account_id,
        ])
      ).length,
      0,
    );
    await f.engine.exec("ROLLBACK");
    assert.deepEqual(await snapshot(f.db), before);
    // Completed decisions still require date and reason; a deleted reviewer is permitted.
    await assert.rejects(
      f.db.rows(
        "UPDATE centre_registrations SET decision_reason=NULL WHERE registration_id=$1",
        [f.data.approvedId],
      ),
    );
  } finally {
    await f.engine.close();
  }
});
it("purges private Parent data, preserves anonymous read-only peer history and permits no administrator message bypass", async () => {
  const f = await setup();
  try {
    await f.engine.exec("BEGIN");
    const { parent, admin, owner, other } = f.actors;
    const before = (await f.chat.changes(owner)).version;
    assert.deepEqual(
      await f.control.changeStatus(admin, parent.account.account_id, {
        action: "REMOVE",
        confirmed: true,
      }),
      { deleted: true, accountId: parent.account.account_id },
    );
    for (const [table, key, id] of [
      ["accounts", "account_id", parent.account.account_id],
      ["parents", "parent_id", f.data.parentId],
      ["child_profiles", "child_id", f.data.childId],
      ["search_preferences", "preferences_id", f.data.preferencesId],
      ["availability_slots", "preferences_id", f.data.preferencesId],
      ["shortlists", "parent_id", f.data.parentId],
      ["shortlist_entries", "entry_id", f.data.entryId],
      ["shortlist_entry_children", "child_id", f.data.childId],
    ])
      assert.equal(
        (await f.db.rows(`SELECT 1 FROM ${table} WHERE ${key}=$1`, [id]))
          .length,
        0,
        table,
      );
    const inbox = await f.chat.inbox(owner, 50, 0);
    const row = inbox.find((r) => r.conversation_id === f.data.conversationId)!;
    assert.equal(row.parent_name, "Deleted parent");
    assert.equal(row.can_send, false);
    assert.equal(row.unread_count, 1);
    assert.notEqual((await f.chat.changes(owner)).version, before);
    const history = await f.chat.readHistory(owner, f.data.conversationId, 50);
    assert.equal(history.canSend, false);
    assert.equal(history.messages.length, 2);
    const question = history.messages.find(
      (message) => message.body === "Preserved parent question",
    )!;
    assert.equal(question.sender_account_id, null);
    await assert.rejects(
      f.chat.readHistory(other, f.data.conversationId, 50),
      (e: unknown) => e instanceof AppError && e.status === 404,
    );
    await assert.rejects(
      f.chat.readHistory(admin, f.data.conversationId, 50),
      (e: unknown) => e instanceof AppError && e.status === 403,
    );
    await assert.rejects(
      f.chat.sendMessage(owner, f.data.conversationId, {
        body: "No recipient",
        clientSendKey: "blocked-key",
      }),
      (e: unknown) =>
        e instanceof AppError && e.code === "MESSAGING_UNAVAILABLE",
    );
    await f.chat.markRead(
      owner,
      f.data.conversationId,
      String(history.messages.at(-1)!.message_id),
    );
    assert.equal(
      (await f.chat.inbox(owner, 50, 0)).find(
        (r) => r.conversation_id === f.data.conversationId,
      )!.unread_count,
      0,
    );
    const [audit] = await f.db.rows(
      "SELECT * FROM audit_logs WHERE audit_id=$1",
      [f.data.auditId],
    );
    assert.equal(audit!.actor_account_id, null);
    assert.equal(audit!.target_id, null);
    assert.deepEqual(audit!.changed_metadata, { accountDeleted: true });
    const returning = await new AccountRepository(f.db).insert(
      "Fresh same-email account",
      parent.account.contact_email,
      "PARENT",
      {
        issuer: "https://fixture.supabase.test/auth/v1",
        subject: randomUUID(),
        email: parent.account.contact_email,
        emailVerified: true,
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + 3600000),
      },
    );
    const newActor = { ...parent, account: returning };
    assert.deepEqual(await f.chat.inbox(newActor, 50, 0), []);
    await f.engine.exec("ROLLBACK");
  } finally {
    await f.engine.close();
  }
});
it("requires ownership transfer, preserves registration chains and deletes a former representative or reviewer without changing current approval", async () => {
  const f = await setup();
  try {
    await f.engine.exec("BEGIN");
    const { admin, owner, former, reviewer } = f.actors;
    await assert.rejects(
      f.control.changeStatus(admin, owner.account.account_id, {
        action: "REMOVE",
        confirmed: true,
      }),
      (e: unknown) =>
        e instanceof AppError && e.code === "CENTRE_TRANSFER_REQUIRED",
    );
    await f.control.changeStatus(admin, former.account.account_id, {
      action: "REMOVE",
      confirmed: true,
    });
    const [old] = await f.db.rows(
      "SELECT * FROM centre_registrations WHERE registration_id=$1",
      [f.data.historyId],
    );
    assert.equal(old!.applicant_account_id, null);
    assert.equal(old!.initiated_by_account_id, null);
    assert.equal(old!.representative_name, "Account deleted");
    assert.equal(old!.authority_evidence, "Account deleted");
    assert.equal(
      (old!.submitted_profile as Row).contactEmail,
      "deleted@example.invalid",
    );
    const [pending] = await f.db.rows(
      "SELECT * FROM centre_registrations WHERE registration_id=$1",
      [f.data.pendingId],
    );
    assert.equal(pending!.status, "DENIED");
    assert.equal(pending!.applicant_account_id, null);
    assert.ok(pending!.decision_reason);
    assert.equal(
      (
        await f.db.rows(
          "SELECT 1 FROM centre_drafts WHERE editor_account_id=$1",
          [former.account.account_id],
        )
      ).length,
      0,
    );
    assert.equal(
      (await f.chat.readHistory(owner, f.data.otherConversationId, 50))
        .messages[0]!.sender_account_id,
      null,
    );
    await f.control.changeStatus(admin, reviewer.account.account_id, {
      action: "REMOVE",
      confirmed: true,
    });
    const [current] = await f.db.rows(
      "SELECT * FROM centre_registrations WHERE registration_id=$1",
      [f.data.approvedId],
    );
    assert.equal(current!.status, "APPROVED");
    assert.equal(
      (current!.submitted_profile as Row).contactEmail,
      "deleted@example.invalid",
    );
    assert.equal(current!.decided_by_account_id, null);
    assert.equal(current!.previous_registration_id, f.data.historyId);
    assert.ok(current!.decided_at);
    assert.equal(current!.decision_reason, "Transferred authority checked");
    const [centre] = await f.db.rows(
      "SELECT * FROM tuition_centres WHERE centre_id=$1",
      [f.data.centreId],
    );
    assert.equal(centre!.owner_account_id, owner.account.account_id);
    assert.equal(centre!.current_approved_registration_id, f.data.approvedId);
    assert.equal(
      (await f.chat.readHistory(owner, f.data.otherConversationId, 50)).canSend,
      true,
    );
    await f.engine.exec("ROLLBACK");
  } finally {
    await f.engine.close();
  }
});
it("rolls back every private-data/anonymisation write if final account deletion fails, then recovers explicitly", async () => {
  const f = await setup();
  try {
    await f.engine.exec("BEGIN");
    await f.engine.exec(
      `CREATE FUNCTION deletion_test_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Synthetic purge failure'; END $$; CREATE TRIGGER deletion_test_failure BEFORE DELETE ON accounts FOR EACH ROW EXECUTE FUNCTION deletion_test_failure()`,
    );
    const id = f.actors.parent.account.account_id;
    await assert.rejects(
      f.control.changeStatus(f.actors.admin, id, {
        action: "REMOVE",
        confirmed: true,
      }),
      (e: unknown) =>
        e instanceof AppError && e.code === "ACCOUNT_DELETION_PENDING",
    );
    assert.equal(
      (
        await f.db.rows("SELECT status FROM accounts WHERE account_id=$1", [id])
      )[0]!.status,
      "REMOVED",
    );
    assert.equal(
      (
        await f.db.rows("SELECT name FROM child_profiles WHERE child_id=$1", [
          f.data.childId,
        ])
      )[0]!.name,
      "Private child",
    );
    assert.equal(
      (
        await f.db.rows(
          "SELECT parent_id FROM conversations WHERE conversation_id=$1",
          [f.data.conversationId],
        )
      )[0]!.parent_id,
      f.data.parentId,
    );
    assert.equal(
      (
        await f.db.rows(
          "SELECT actor_account_id FROM audit_logs WHERE audit_id=$1",
          [f.data.auditId],
        )
      )[0]!.actor_account_id,
      id,
    );
    await f.engine.exec(
      "DROP TRIGGER deletion_test_failure ON accounts; DROP FUNCTION deletion_test_failure()",
    );
    assert.deepEqual(
      await f.control.changeStatus(f.actors.admin, id, {
        action: "REMOVE",
        confirmed: true,
      }),
      { deleted: true, accountId: id },
    );
    assert.equal(
      (await f.db.rows("SELECT 1 FROM accounts WHERE account_id=$1", [id]))
        .length,
      0,
    );
    await f.engine.exec("ROLLBACK");
  } finally {
    await f.engine.close();
  }
});
