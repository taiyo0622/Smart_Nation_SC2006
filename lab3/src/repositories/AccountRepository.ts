import type { Account, IdentityAssertion, Role, Row } from "../domain/types.js";
import type { Database } from "./Database.js";

/** Account identity and administrative audit persistence; never returns child/message content. */
export class AccountRepository {
  /**
   * Construct AccountRepository with db.
   *
   * Retain the database unit of work. A transaction-scoped repository must keep using
   * that same connection; policy checks and transaction ownership remain with the
   * caller.
   */
  constructor(public readonly db: Database) {}
  /**
   * Look up the local account for a verified issuer/subject pair.
   *
   * Provider identities are namespaced by issuer. Do not replace this binding with an
   * unverified email or user-supplied account ID.
   */
  async identity(identity: IdentityAssertion): Promise<Account | undefined> {
    return (
      await this.db.rows<Account>(
        "SELECT * FROM accounts WHERE identity_issuer=$1 AND identity_subject=$2",
        [identity.issuer, identity.subject],
      )
    )[0];
  }

  /**
   * Load an account with an optional transactional row lock.
   *
   * FOR UPDATE is used only on the transaction connection supplied to this repository;
   * callers decide whether a missing row is a domain error.
   */
  async byId(id: string, lock = false): Promise<Account | undefined> {
    return (
      await this.db.rows<Account>(
        `SELECT * FROM accounts WHERE account_id=$1${lock ? " FOR UPDATE" : ""}`,
        [id],
      )
    )[0];
  }

  /**
   * Resolve the Parent aggregate associated with one account.
   *
   * Callers enforce PARENT access first. A missing aggregate is an invariant failure
   * rather than permission to select another parent.
   */
  async parentId(accountId: string): Promise<string> {
    const rows = await this.db.rows<{ parent_id: string }>(
      "SELECT parent_id FROM parents WHERE account_id=$1",
      [accountId],
    );
    if (!rows[0]) throw new Error("Parent account missing its domain record");
    return rows[0].parent_id;
  }

  /**
   * Idempotently create the Parent and its composed Shortlist.
   *
   * Use upserts so repeated setup does not duplicate aggregates. Both writes use the
   * supplied database/transaction connection.
   */
  async createParent(accountId: string): Promise<void> {
    const [parent] = await this.db.rows<{ parent_id: string }>(
      "INSERT INTO parents(account_id) VALUES($1) ON CONFLICT(account_id) DO UPDATE SET account_id=EXCLUDED.account_id RETURNING parent_id",
      [accountId],
    );
    await this.db.rows(
      "INSERT INTO shortlists(parent_id) VALUES($1) ON CONFLICT(parent_id) DO NOTHING",
      [parent!.parent_id],
    );
  }

  /**
   * Insert a local account and any role-specific aggregate.
   *
   * A supplied verified identity creates ACTIVE status; otherwise the account starts
   * INVITED. Parent creation also provisions its shortlist, so callers must wrap this
   * operation in a transaction.
   */
  async insert(
    displayName: string,
    email: string,
    role: Role,
    identity?: IdentityAssertion,
  ): Promise<Account> {
    const [account] = await this.db.rows<Account>(
      "INSERT INTO accounts(display_name,contact_email,role,status,identity_issuer,identity_subject) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
      [
        displayName,
        email,
        role,
        identity ? "ACTIVE" : "INVITED",
        identity?.issuer ?? null,
        identity?.subject ?? null,
      ],
    );
    if (role === "PARENT") await this.createParent(account!.account_id);
    return account!;
  }

  /**
   * Persist an administrative event without raw credentials.
   *
   * Record actor, target, action, structured metadata and optional reason using
   * parameterized SQL. Use the same transaction as the action so audit failure rolls
   * back the business change.
   */
  async audit(
    actor: string,
    targetType: string,
    target: string,
    action: string,
    metadata: Row,
    reason: string | null = null,
  ): Promise<void> {
    await this.db.rows(
      "INSERT INTO audit_logs(actor_account_id,target_type,target_id,action,changed_metadata,reason) VALUES($1,$2,$3,$4,$5,$6)",
      [actor, targetType, target, action, JSON.stringify(metadata), reason],
    );
  }
}
