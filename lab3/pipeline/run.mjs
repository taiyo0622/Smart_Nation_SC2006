import { spawn } from "node:child_process";
import { readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { pipelineEnvironment } from "./environment.mjs";
import { prepareMigrationUpgrade, rehearseUpgrade } from "./migrations.mjs";

const cwd = fileURLToPath(new URL("../", import.meta.url));
const environment = pipelineEnvironment();
function run(command, args, env = environment) {
  console.log(`\n> ${command} ${args.join(" ")}`);
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} failed (${signal ?? code})`));
    });
  });
}
const npm = (script) => run("npm", ["run", script]);

async function checks() {
  await run(process.execPath, [
    "--test",
    "pipeline/migration-history.test.mjs",
    "pipeline/migration-fixture.test.mjs",
  ]);
  // Bypass the local dotenvx wrappers: CI never needs .env.keys.
  await run(process.execPath, [
    "node_modules/prisma/build/index.js",
    "validate",
  ]);
  await npm("typecheck");
  await npm("typecheck:e2e");
  const files = (await readdir(new URL("../test/", import.meta.url)))
    .filter(
      (name) =>
        name.endsWith(".test.ts") && name !== "backend.integration.test.ts",
    )
    .sort()
    .map((name) => `test/${name}`);
  if (!files.length) throw new Error("No backend tests found");
  await run(process.execPath, ["--import", "tsx", "--test", ...files]);
  await npm("test:frontend");
  await npm("build");
  await run(process.execPath, ["--test", "pipeline/production.test.mjs"]);
}

async function database() {
  const baseline = await prepareMigrationUpgrade(
    process.env.MIGRATION_BASE_REF,
  );
  const value = process.env.PIPELINE_DATABASE_URL;
  if (!value)
    throw new Error(
      "Set PIPELINE_DATABASE_URL to an empty, disposable local PostgreSQL database",
    );
  const url = new URL(value);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    !/^\/pipeline_test(?:_[a-z0-9_]+)?$/.test(url.pathname) ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "Pipeline DB must be loopback-only, named pipeline_test (or pipeline_test_*), with no URL query/fragment",
    );
  }
  const pool = new Pool({
    connectionString: value,
    connectionTimeoutMillis: 5000,
  });
  try {
    const { rows } = await pool.query(
      "SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND c.relkind IN ('r','p','v','m','f','S') LIMIT 1",
    );
    if (rows.length)
      throw new Error(
        "Pipeline DB must be empty; create a fresh disposable database for each run",
      );
  } finally {
    await pool.end();
  }
  const env = { ...environment, DATABASE_URL: value, RUN_DATABASE_TESTS: "1" };
  await run(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    env,
  );
  await run(
    process.execPath,
    ["--import", "tsx", "--test", "test/backend.integration.test.ts"],
    env,
  );
  await rehearseUpgrade({ baseline, databaseUrl: value, environment, run });
}

try {
  const suite = process.argv[2];
  if (!["all", "checks", "e2e", "db"].includes(suite))
    throw new Error("Choose all, checks, e2e, or db");
  if (suite === "all" || suite === "checks") await checks();
  if (suite === "all" || suite === "e2e") await npm("test:e2e");
  if (suite === "db") await database();
} catch (error) {
  // Do not print a database URL or pg error details containing credentials.
  console.error(
    error instanceof Error ? error.message : "Pipeline suite failed",
  );
  process.exitCode = 1;
}
