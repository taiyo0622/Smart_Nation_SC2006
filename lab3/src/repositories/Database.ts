import type { Pool, PoolClient, QueryResultRow } from "pg";
import { getDatabasePool } from "../db/pool.js";

/** Unit-of-work port. A transaction supplies the same connection to every repository. */
export interface Database {
  rows<T extends QueryResultRow>(sql: string, values?: unknown[]): Promise<T[]>;
  transaction<T>(work: (db: Database) => Promise<T>): Promise<T>;
}
export class PostgresDatabase implements Database {
  /**
   * Construct PostgresDatabase with source, connection.
   *
   * Retain the database unit of work. A transaction-scoped repository must keep using
   * that same connection; policy checks and transaction ownership remain with the
   * caller.
   */
  constructor(
    private readonly source: () => Pool = getDatabasePool,
    private readonly connection?: PoolClient,
  ) {}

  /**
   * Execute parameterized SQL on the current unit-of-work connection.
   *
   * Reuse an existing transaction connection when present; otherwise acquire through
   * the shared pool. Return rows only, leaving domain policy in the control/repository
   * layers.
   */
  async rows<T extends QueryResultRow>(
    sql: string,
    values: unknown[] = [],
  ): Promise<T[]> {
    return (await (this.connection ?? this.source()).query<T>(sql, values))
      .rows;
  }

  /**
   * Run a unit of work with commit, rollback and guaranteed release.
   *
   * Nested calls reuse the current connection rather than committing independently. An
   * outer call begins the transaction, commits only on callback success and rolls back
   * on failure before releasing the client.
   */
  async transaction<T>(work: (db: Database) => Promise<T>): Promise<T> {
    if (this.connection) return work(this);
    // Only the outer unit of work owns BEGIN/COMMIT/ROLLBACK and pool-client release.
    const client = await this.source().connect();
    try {
      await client.query("BEGIN");
      const result = await work(new PostgresDatabase(this.source, client));
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      // Release on both success and failure so repeated errors cannot exhaust the pool.
      client.release();
    }
  }
}
