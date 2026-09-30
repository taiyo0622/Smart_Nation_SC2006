import { Pool } from "pg";

import { env, hasDatabaseConfiguration } from "../config/env.js";

let pool: Pool | undefined;

export function getDatabasePool(): Pool {
  if (!hasDatabaseConfiguration()) {
    throw new Error("DATABASE_URL has not been configured yet");
  }

  pool ??= new Pool({
    connectionString: env.databaseUrl,
    max: env.dbPoolMax,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    application_name: "tuitionfinder-sg",
  });

  return pool;
}

export async function closeDatabasePool(): Promise<void> {
  if (pool !== undefined) {
    await pool.end();
    pool = undefined;
  }
}
