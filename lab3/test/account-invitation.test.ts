import assert from "node:assert/strict";
import { it } from "node:test";
import { AccountControl } from "../src/controls/AccountControl.js";
import { AccountRepository } from "../src/repositories/AccountRepository.js";
import type { Database } from "../src/repositories/Database.js";
import type { IdentityGateway } from "../src/gateways/ports.js";
import { AppError } from "../src/domain/errors.js";
it("invitation lookup/acceptance reject expired or unverified identities before database work", async () => {
  let calls = 0;
  const db: Database = {
    async rows() {
      calls++;
      return [];
    },
    async transaction(work) {
      calls++;
      return work(db);
    },
  };
  for (const expired of [true, false]) {
    const identity: IdentityGateway = {
      async authenticate() {
        return {
          issuer: "fixture",
          subject: "fixture",
          email: "fixture@example.test",
          emailVerified: expired,
          issuedAt: new Date(0),
          expiresAt: new Date(expired ? 0 : Date.now() + 3600000),
        };
      },
      async invite() {
        throw new Error("Not invoked");
      },
      async terminateSession() {},
    };
    const control = new AccountControl(new AccountRepository(db), identity);
    for (const action of [
      () => control.invitation("fixture"),
      () => control.acceptInvitation("fixture"),
    ])
      await assert.rejects(
        action,
        (e: unknown) =>
          e instanceof AppError &&
          e.code ===
            (expired ? "TOKEN_EXPIRED" : "EMAIL_VERIFICATION_REQUIRED"),
      );
  }
  assert.equal(calls, 0);
});
