import assert from "node:assert/strict";
import { it } from "node:test";
import type { Pool } from "pg";
import { AccountControl } from "../src/controls/AccountControl.js";
import { AccountRepository } from "../src/repositories/AccountRepository.js";
import { PostgresDatabase } from "../src/repositories/Database.js";
import type { Account, ActorContext } from "../src/domain/types.js";
import type { IdentityGateway } from "../src/gateways/ports.js";
import { AppError } from "../src/domain/errors.js";

function fixture({
  commitFails = false,
  providerFails = false,
  shared = false,
  configured = true,
  purgeFails = false,
} = {}) {
  const events: string[] = [];
  const base = {
    identity_issuer: "https://fixture.supabase.test/auth/v1",
    identity_subject: "12345678-1234-4234-8234-123456789abc",
    contact_email: "changed-contact@example.test",
    status: "ACTIVE",
    access_revoked_before: null,
    updated_at: new Date("2026-10-23T01:00:00Z"),
  };
  const admin = {
    ...base,
    account_id: "admin",
    role: "SYSTEM_ADMIN",
    display_name: "Admin",
  } as Account;
  let target: Account | undefined = {
    ...base,
    account_id: "target",
    role: "PARENT",
    display_name: "Target",
  } as Account;
  const client = {
    async query(sql: string, values: unknown[] = []) {
      events.push(sql);
      if (sql === "COMMIT" && commitFails) throw new Error("Commit failed");
      if (sql.includes("SELECT * FROM accounts WHERE account_id="))
        return {
          rows: values[0] === "admin" ? [admin] : target ? [target] : [],
        };
      if (sql.includes("account_id<>$1"))
        return { rows: shared ? [{ account_id: "other" }] : [] };
      if (sql.startsWith("UPDATE accounts SET status=")) {
        target = { ...target!, status: "REMOVED" };
        return { rows: [target] };
      }
      if (sql.startsWith("DELETE FROM accounts")) {
        if (purgeFails) throw new Error("Synthetic purge failure");
        target = undefined;
      }
      return { rows: [] };
    },
    release() {
      events.push("release");
    },
  };
  const db = new PostgresDatabase(
    () => ({ connect: async () => client }) as unknown as Pool,
  );
  const identity: IdentityGateway = {
    async authenticate() {
      throw new Error("Unused");
    },
    async invite() {
      throw new Error("Unused");
    },
    async terminateSession() {},
    assertIdentityRemoval() {
      if (!configured)
        throw new AppError(
          503,
          "AUTH_REMOVAL_NOT_CONFIGURED",
          "Missing service key",
        );
    },
    async removeIdentity(binding) {
      events.push("provider.delete");
      assert.equal(binding.subject, base.identity_subject);
      if (providerFails) throw new Error("Transport failed");
    },
  };
  const actor = {
    account: admin,
    token: "fixture",
    issuedAt: new Date(),
    expiresAt: new Date(Date.now() + 3600000),
  } as ActorContext;
  const control = new AccountControl(new AccountRepository(db), identity);
  return {
    events,
    control,
    actor,
    target,
    remove: () =>
      control.changeStatus(actor, "target", {
        action: "REMOVE",
        confirmed: true,
      }),
  };
}
it("calls provider deletion only after local removal and audit commit", async () => {
  const f = fixture();
  assert.deepEqual(await f.remove(), { deleted: true, accountId: "target" });
  assert.ok(
    f.events.lastIndexOf("COMMIT") > f.events.indexOf("provider.delete"),
  );
  const before = f.events.filter((e) => e === "provider.delete").length;
  assert.deepEqual(await f.remove(), { deleted: true, accountId: "target" });
  assert.equal(f.events.filter((e) => e === "provider.delete").length, before);
  assert.ok(f.events.indexOf("COMMIT") < f.events.indexOf("provider.delete"));
  assert.ok(
    f.events.findIndex((e) => e.startsWith("INSERT INTO audit_logs")) <
      f.events.indexOf("COMMIT"),
  );
});
it("never deletes the provider identity when local commit fails", async () => {
  const f = fixture({ commitFails: true });
  await assert.rejects(f.remove(), /Commit failed/);
  assert.ok(f.events.includes("ROLLBACK"));
  assert.ok(!f.events.includes("provider.delete"));
});
it("does not roll back committed access removal when provider deletion is uncertain", async () => {
  const f = fixture({ providerFails: true });
  await assert.rejects(
    f.remove(),
    (e: unknown) =>
      e instanceof AppError && e.code === "ACCOUNT_AUTH_REMOVAL_PENDING",
  );
  assert.ok(f.events.includes("COMMIT"));
  assert.ok(!f.events.includes("ROLLBACK"));
});
it("refuses missing credentials, shared identities, stale versions and self-removal before external deletion", async () => {
  for (const options of [{ configured: false }, { shared: true }]) {
    const f = fixture(options);
    await assert.rejects(f.remove(), (e: unknown) => e instanceof AppError);
    assert.ok(!f.events.includes("provider.delete"));
    assert.ok(
      !f.events.some((e) => e.startsWith("UPDATE accounts SET status=")),
    );
  }
  const stale = fixture();
  await assert.rejects(
    stale.control.changeStatus(stale.actor, "target", {
      action: "REMOVE",
      confirmed: true,
      expectedUpdatedAt: "2026-10-22T01:00:00Z",
    }),
    (e: unknown) => e instanceof AppError && e.code === "ACCOUNT_STALE",
  );
  assert.ok(!stale.events.includes("provider.delete"));
  const self = fixture();
  await assert.rejects(
    self.control.changeStatus(self.actor, "admin", {
      action: "REMOVE",
      confirmed: true,
    }),
    (e: unknown) => e instanceof AppError && e.code === "SELF_ACCESS_CHANGE",
  );
  assert.ok(!self.events.includes("provider.delete"));
});

it("retains a blocked retry checkpoint when Auth succeeded but the purge fails", async () => {
  const f = fixture({ purgeFails: true });
  await assert.rejects(
    f.remove(),
    (e: unknown) =>
      e instanceof AppError && e.code === "ACCOUNT_DELETION_PENDING",
  );
  assert.ok(f.events.indexOf("COMMIT") < f.events.indexOf("provider.delete"));
  assert.ok(f.events.includes("ROLLBACK"));
});
it("revalidates a fresh onboarding identity under the deletion lock before inserting any account", async () => {
  const statements: string[] = [];
  let authentications = 0;
  const db = {
    async rows(sql: string) {
      statements.push(sql);
      return [];
    },
    async transaction<T>(
      work: (
        connection: import("../src/repositories/Database.js").Database,
      ) => Promise<T>,
    ): Promise<T> {
      return work(db);
    },
  };
  const identity: IdentityGateway = {
    async authenticate() {
      if (++authentications === 2)
        throw new AppError(
          401,
          "INVALID_TOKEN",
          "Identity deleted during onboarding",
        );
      return {
        issuer: "https://fixture.supabase.test/auth/v1",
        subject: "12345678-1234-4234-8234-123456789abc",
        email: "erased@example.test",
        emailVerified: true,
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + 3600000),
      };
    },
    async invite() {
      throw new Error("Unused");
    },
    async terminateSession() {},
  };
  await assert.rejects(
    new AccountControl(new AccountRepository(db), identity).register(
      "fixture",
      "Do not recreate",
      "PARENT",
    ),
    (e: unknown) => e instanceof AppError && e.code === "INVALID_TOKEN",
  );
  assert.equal(authentications, 2);
  assert.ok(statements.some((sql) => sql.includes("account-administration")));
  assert.ok(!statements.some((sql) => sql.startsWith("INSERT INTO accounts")));
});
