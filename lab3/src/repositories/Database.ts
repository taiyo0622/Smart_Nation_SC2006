import type { Pool, PoolClient, QueryResultRow } from "pg";
import { getDatabasePool } from "../db/pool.js";

/** Unit-of-work port. A transaction supplies the same connection to every repository. */
export interface Database {
  rows<T extends QueryResultRow>(sql: string, values?: unknown[]): Promise<T[]>;
  transaction<T>(work: (db: Database) => Promise<T>): Promise<T>;
}
export class PostgresDatabase implements Database {
  constructor(
    private readonly source: () => Pool = getDatabasePool,
    private readonly connection?: PoolClient,
  ) {}
  async rows<T extends QueryResultRow>(
    sql: string,
    values: unknown[] = [],
  ): Promise<T[]> {
    return (await (this.connection ?? this.source()).query<T>(sql, values))
      .rows;
  }
  /** Rolls back publication, ownership, decision and audit together on any failure. */
  async transaction<T>(work: (db: Database) => Promise<T>): Promise<T> {
    if (this.connection) return work(this);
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
      client.release();
    }
  }
}
