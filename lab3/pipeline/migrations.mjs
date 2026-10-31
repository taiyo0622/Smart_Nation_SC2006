import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { verifyHistory } from "./migration-history.mjs";
import { seedUpgradeFixture } from "./migration-fixture.mjs";

const execute = promisify(execFile);
const root = fileURLToPath(new URL("../../", import.meta.url));
const migrationPath = "lab3/prisma/migrations";
const schemaPath = "lab3/prisma/schema.prisma";
const git = async (...args) =>
  (await execute("git", args, { cwd: root, maxBuffer: 10 * 1024 * 1024 }))
    .stdout;

export async function prepareMigrationUpgrade(baseRef) {
  assert.ok(
    baseRef && /^[a-zA-Z0-9_./^~-]+$/.test(baseRef),
    "Set MIGRATION_BASE_REF to the target branch commit (full Git history is required)",
  );
  const base = (
    await git(
      "rev-parse",
      "--verify",
      "--end-of-options",
      `${baseRef}^{commit}`,
    )
  ).trim();
  const files = (
    await git("ls-tree", "-r", "--name-only", base, "--", migrationPath)
  )
    .trim()
    .split("\n")
    .filter(Boolean);
  const previous = new Map();
  for (const path of files) {
    const match = path.match(
      /^lab3\/prisma\/migrations\/(\d[\w-]*)\/migration\.sql$/,
    );
    if (match) previous.set(match[1], await git("show", `${base}:${path}`));
  }
  assert.ok(
    previous.size,
    "Baseline has no migration history; establish a reviewed baseline before enabling upgrade checks",
  );
  const proposed = new Map();
  for (const entry of await readdir(join(root, migrationPath), {
    withFileTypes: true,
  })) {
    if (entry.isDirectory() && /^\d[\w-]*$/.test(entry.name)) {
      proposed.set(
        entry.name,
        await readFile(
          join(root, migrationPath, entry.name, "migration.sql"),
          "utf8",
        ),
      );
    }
  }
  const additions = verifyHistory(previous, proposed);
  const lock = await git(
    "show",
    `${base}:${migrationPath}/migration_lock.toml`,
  );
  assert.equal(
    await readFile(join(root, migrationPath, "migration_lock.toml"), "utf8"),
    lock,
    "Existing migration provider lock was edited",
  );
  return {
    base,
    previous,
    additions,
    lock,
    schema: await git("show", `${base}:${schemaPath}`),
  };
}

export async function rehearseUpgrade({
  baseline,
  databaseUrl,
  environment,
  run,
}) {
  const temporary = await mkdtemp(join(tmpdir(), "tuitionfinder-migrations-"));
  const url = new URL(databaseUrl);
  // databaseUrl has already passed the runner's loopback and test-name checks.
  const databaseName = `${url.pathname.slice(1)}_upgrade`;
  assert.match(databaseName, /^pipeline_test(?:_[a-z0-9_]+)?_upgrade$/);
  const admin = new Pool({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 5000,
  });
  let pool;
  try {
    // Never reset or reuse a database. CREATE DATABASE fails if it already exists.
    await admin.query(`CREATE DATABASE "${databaseName}"`);
    url.pathname = `/${databaseName}`;
    const env = {
      ...environment,
      DATABASE_URL: url.toString(),
      RUN_DATABASE_TESTS: "1",
    };
    const schema = join(temporary, "schema.prisma");
    await writeFile(schema, baseline.schema);
    await mkdir(join(temporary, "migrations"));
    await writeFile(
      join(temporary, "migrations/migration_lock.toml"),
      baseline.lock,
    );
    for (const [name, sql] of baseline.previous) {
      await mkdir(join(temporary, "migrations", name));
      await writeFile(
        join(temporary, "migrations", name, "migration.sql"),
        sql,
      );
    }
    console.log(
      `Reconstructing baseline ${baseline.base}; ${baseline.additions.length} new migration(s)`,
    );
    const prisma = ["node_modules/prisma/build/index.js"];
    await run(
      process.execPath,
      [...prisma, "migrate", "deploy", "--schema", schema],
      env,
    );
    pool = new Pool({
      connectionString: url.toString(),
      connectionTimeoutMillis: 5000,
    });
    // Future data migrations should add fixtures for the data they transform.
    const verifyFixture = await seedUpgradeFixture(pool);
    await run(process.execPath, [...prisma, "migrate", "deploy"], env);
    await verifyFixture();
    await run(process.execPath, [...prisma, "migrate", "status"], env);
    // Compare Prisma-supported structures. SQL-only triggers, policies, CHECKs
    // and expression/partial indexes still need SQL/application regression tests.
    await run(
      process.execPath,
      [
        ...prisma,
        "migrate",
        "diff",
        "--from-schema-datasource",
        "prisma/schema.prisma",
        "--to-schema-datamodel",
        "prisma/schema.prisma",
        "--exit-code",
      ],
      env,
    );
    await run(
      process.execPath,
      ["--import", "tsx", "--test", "test/backend.integration.test.ts"],
      env,
    );
    console.log(
      "Baseline-to-proposed migration and fixture preservation passed",
    );
  } finally {
    await pool?.end();
    await admin.end();
    await rm(temporary, { recursive: true, force: true });
  }
}
