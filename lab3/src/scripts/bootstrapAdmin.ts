import { z } from "zod";
import { requireCondition } from "../domain/errors.js";
import { createIdentityGateway } from "../gateways/createIdentityGateway.js";
import { AccountRepository } from "../repositories/AccountRepository.js";
import { PostgresDatabase } from "../repositories/Database.js";
import { closeDatabasePool } from "../db/pool.js";

/** Controlled deployment setup (SRS 20.10), deliberately absent from the public HTTP API. */
async function bootstrap() {
  const token = z.string().min(1).parse(process.env.BOOTSTRAP_ADMIN_TOKEN);
  const displayName = z
    .string()
    .trim()
    .min(1)
    .max(64)
    .parse(process.env.BOOTSTRAP_ADMIN_NAME ?? "Initial administrator");
  const assertion = await createIdentityGateway().authenticate(token);
  requireCondition(
    assertion.emailVerified,
    403,
    "EMAIL_VERIFICATION_REQUIRED",
    "Verify the initial administrator's provider email",
  );
  const database = new PostgresDatabase();
  await database.transaction(async (db) => {
    await db.rows(
      "SELECT pg_advisory_xact_lock(hashtext('account-administration'))",
    );
    requireCondition(
      !(
        await db.rows(
          "SELECT account_id FROM accounts WHERE role='SYSTEM_ADMIN' LIMIT 1",
        )
      ).length,
      409,
      "ADMIN_ALREADY_PROVISIONED",
      "An administrator already exists; use its account administration API",
    );
    const repository = new AccountRepository(db);
    requireCondition(
      !(await repository.identity(assertion)),
      409,
      "IDENTITY_ALREADY_LINKED",
      "Use an identity that has not already registered another role",
    );
    const account = await repository.insert(
      displayName,
      assertion.email,
      "SYSTEM_ADMIN",
      assertion,
    );
    await repository.audit(
      account.account_id,
      "ACCOUNT",
      account.account_id,
      "ACCOUNT_ADDED",
      { role: "SYSTEM_ADMIN", setup: "controlled deployment bootstrap" },
    );
    console.log(`Initial administrator provisioned: ${account.account_id}`);
  });
}
try {
  await bootstrap();
} catch {
  console.error(
    "Administrator bootstrap failed. Check the verified token, deployment configuration and whether an administrator already exists.",
  );
  process.exitCode = 1;
} finally {
  delete process.env.BOOTSTRAP_ADMIN_TOKEN;
  await closeDatabasePool();
}
