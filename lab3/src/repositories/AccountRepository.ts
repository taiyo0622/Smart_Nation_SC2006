import type { Account, IdentityAssertion, Role, Row } from "../domain/types.js";
import type { Database } from "./Database.js";

/** Account identity and administrative audit persistence; never returns child/message content. */
export class AccountRepository {
  constructor(public readonly db: Database) {}
  async identity(identity: IdentityAssertion): Promise<Account | undefined> {
    return (
      await this.db.rows<Account>(
        "SELECT * FROM accounts WHERE identity_issuer=$1 AND identity_subject=$2",
        [identity.issuer, identity.subject],
      )
    )[0];
  }
  async byId(id: string, lock = false): Promise<Account | undefined> {
    return (
      await this.db.rows<Account>(
        `SELECT * FROM accounts WHERE account_id=$1${lock ? " FOR UPDATE" : ""}`,
        [id],
      )
    )[0];
  }
  async parentId(accountId: string): Promise<string> {
    const rows = await this.db.rows<{ parent_id: string }>(
      "SELECT parent_id FROM parents WHERE account_id=$1",
      [accountId],
    );
    if (!rows[0]) throw new Error("Parent account missing its domain record");
    return rows[0].parent_id;
  }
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
