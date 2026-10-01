import { createHash } from "node:crypto";
import { AppError, requireCondition } from "../domain/errors.js";
import type {
  Account,
  ActorContext,
  IdentityAssertion,
  Role,
  Row,
} from "../domain/types.js";
import { roles } from "../domain/types.js";
import type { IdentityGateway } from "../gateways/ports.js";
import { AccountRepository } from "../repositories/AccountRepository.js";
import type { Database } from "../repositories/Database.js";

/** UC-01/02/15. Resolves trusted identities and current local access on every request. */
export class AccountControl {
  /**
   * Construct AccountControl with accounts, identity.
   *
   * Retain injected collaborators so use-case orchestration can be tested independently
   * of HTTP and external providers. Construction performs no business write.
   */
  constructor(
    private readonly accounts: AccountRepository,
    private readonly identity: IdentityGateway,
  ) {}

  /**
   * Resolve a provider-verified access token into a current application actor.
   *
   * Validate expiry, look up issuer/subject, then enforce ACTIVE status, stakeholder
   * role and both account-wide and per-token revocation. Return the actor and token
   * timing for downstream ownership checks; never derive privileges from provider
   * metadata.
   */
  async authenticate(token: string): Promise<ActorContext> {
    // 1. Establish identity with the provider before consulting application permissions.
    const assertion = await this.identity.authenticate(token);
    requireCondition(
      Number.isFinite(assertion.expiresAt.getTime()) &&
        assertion.expiresAt > new Date(),
      401,
      "TOKEN_EXPIRED",
      "Your session expired; sign in again",
    );
    // 2. Resolve the current database account; provider claims never select its role.
    const account = await this.accounts.identity(assertion);
    requireCondition(
      account,
      401,
      "REGISTRATION_REQUIRED",
      "Complete local account registration first",
    );
    this.authorise(account);
    requireCondition(
      !account.access_revoked_before ||
        assertion.issuedAt > account.access_revoked_before,
      401,
      "SESSION_REVOKED",
      "Sign in again after the account access change",
    );
    // 3. Account-wide access changes and per-token logout are independent revocation gates.
    const revoked = await this.accounts.db.rows(
      "SELECT token_hash FROM revoked_access_tokens WHERE token_hash=$1 AND expires_at>now()",
      [this.hash(token)],
    );
    requireCondition(
      !revoked.length,
      401,
      "SESSION_REVOKED",
      "This session has ended",
    );
    // 4. Pass this trusted request context to controls instead of accepting actor IDs in JSON.
    return {
      account,
      token,
      issuedAt: assertion.issuedAt,
      expiresAt: assertion.expiresAt,
    };
  }

  /**
   * Apply the shared ACTIVE-account and stakeholder-role policy.
   *
   * An omitted role allows any supported stakeholder, while a role or role list
   * restricts the operation. Administrators are not implicit parents or centre owners;
   * unsupported roles and inactive states fail with a safe 403.
   */
  authorise(account: Account, role?: Role | readonly Role[]): void {
    requireCondition(
      account.status === "ACTIVE",
      403,
      "ACCOUNT_INACTIVE",
      "Account is not active",
    );
    requireCondition(
      roles.includes(account.role),
      403,
      "ROLE_REQUIRED",
      "Account has no supported stakeholder role",
    );
    const allowed =
      role === undefined ? undefined : typeof role === "string" ? [role] : role;
    requireCondition(
      !allowed || allowed.includes(account.role),
      403,
      "ROLE_REQUIRED",
      `This operation requires ${allowed?.join(" or ") ?? "an active account"}`,
    );
  }

  /**
   * Resolve the Parent aggregate belonging to an authenticated actor.
   *
   * Require PARENT before looking up the aggregate by account ID. Callers must use this
   * server-derived parent ID rather than an ID supplied by the browser.
   */
  async parentId(actor: ActorContext): Promise<string> {
    this.authorise(actor.account, "PARENT");
    return this.accounts.parentId(actor.account.account_id);
  }

  /**
   * Execute a protected write against a freshly locked account.
   *
   * Reload the actor inside the same database transaction, recheck role/status and
   * access-change revocation, then pass the transaction connection to the work
   * callback. Database.transaction controls commit/rollback; do not use an unrelated
   * connection inside the callback.
   */
  async transaction<T>(
    actor: ActorContext,
    role: Role | undefined,
    work: (db: Database, account: Account) => Promise<T>,
  ): Promise<T> {
    return this.accounts.db.transaction(async (db) => {
      const account = await new AccountRepository(db).byId(
        actor.account.account_id,
        true,
      );
      requireCondition(
        account,
        401,
        "ACCOUNT_NOT_FOUND",
        "Account no longer exists",
      );
      this.authorise(account, role);
      requireCondition(
        !account.access_revoked_before ||
          actor.issuedAt > account.access_revoked_before,
        401,
        "SESSION_REVOKED",
        "Sign in again",
      );
      return work(db, account);
    });
  }

  /**
   * Create or reuse a local account after verified provider signup.
   *
   * Serialize requests for the same issuer/subject. Existing accounts are idempotent
   * only for the same role; intended invitations are activated before new public
   * accounts are created. Public callers can request only Parent or Centre roles
   * through the validated boundary.
   */
  async register(
    token: string,
    displayName: string,
    requestedRole: "PARENT" | "TUITION_CENTRE",
  ): Promise<Account> {
    const assertion = await this.identity.authenticate(token);
    requireCondition(
      assertion.emailVerified,
      403,
      "EMAIL_VERIFICATION_REQUIRED",
      "Verify your provider email first",
    );
    // One identity lock makes concurrent onboarding retries converge on one local account.
    return this.accounts.db.transaction(async (db) => {
      await db.rows("SELECT pg_advisory_xact_lock(hashtext($1))", [
        `identity:${assertion.issuer}:${assertion.subject}`,
      ]);
      const repository = new AccountRepository(db);
      const existing = await repository.identity(assertion);
      if (existing) {
        this.authorise(existing);
        requireCondition(
          existing.role === requestedRole,
          409,
          "ROLE_CONFLICT",
          "An account already exists with a different role",
        );
        return existing;
      }
      // A pre-provisioned invitation retains its assigned role; it is not a public role upgrade.
      const [invited] = await db.rows<Account>(
        "SELECT * FROM accounts WHERE (lower(contact_email)=lower($1) OR invited_identity_subject=$2) AND status='INVITED' FOR UPDATE",
        [assertion.email, assertion.subject],
      );
      if (invited) return this.activateInvitation(db, invited, assertion);
      return repository.insert(
        displayName,
        assertion.email,
        requestedRole,
        assertion,
      );
    });
  }

  /**
   * Bind an invited account to its intended provider subject.
   *
   * Compare the stored invitation subject before setting the verified issuer/subject
   * and ACTIVE state. The invited role is retained; matching an email alone is not
   * sufficient authority to claim the invitation.
   */
  private async activateInvitation(
    db: Database,
    invited: Account,
    assertion: IdentityAssertion,
  ): Promise<Account> {
    requireCondition(
      invited.invited_identity_subject === assertion.subject,
      403,
      "INVITATION_IDENTITY_MISMATCH",
      "Accept the invitation with its intended provider identity",
    );
    const [account] = await db.rows<Account>(
      "UPDATE accounts SET identity_issuer=$2,identity_subject=$3,status='ACTIVE',updated_at=now() WHERE account_id=$1 RETURNING *",
      [invited.account_id, assertion.issuer, assertion.subject],
    );
    return account!;
  }

  /**
   * Accept the invitation associated with a verified provider identity.
   *
   * Require verified email, lock the pending account for that subject and delegate the
   * exact identity binding. Missing invitations return 404 and failed activation rolls
   * back.
   */
  async acceptInvitation(token: string): Promise<Account> {
    const assertion = await this.identity.authenticate(token);
    requireCondition(
      assertion.emailVerified,
      403,
      "EMAIL_VERIFICATION_REQUIRED",
      "Verify the invited email",
    );
    return this.accounts.db.transaction(async (db) => {
      const [invited] = await db.rows<Account>(
        "SELECT * FROM accounts WHERE invited_identity_subject=$1 AND status='INVITED' FOR UPDATE",
        [assertion.subject],
      );
      requireCondition(
        invited,
        404,
        "INVITATION_NOT_FOUND",
        "No pending invitation",
      );
      return this.activateInvitation(db, invited, assertion);
    });
  }

  /**
   * Revoke the current bearer locally before requesting provider logout.
   *
   * Persist only its SHA-256 hash until expiry. Provider termination is best-effort and
   * its outcome is returned separately; a provider outage must not undo local
   * revocation.
   */
  async logout(
    actor: ActorContext,
  ): Promise<{ providerSessionEnded: boolean }> {
    await this.accounts.db.rows(
      "INSERT INTO revoked_access_tokens(token_hash,expires_at) VALUES($1,$2) ON CONFLICT DO NOTHING",
      [this.hash(actor.token), actor.expiresAt],
    );
    try {
      await this.identity.terminateSession(actor.token);
      return { providerSessionEnded: true };
    } catch {
      return { providerSessionEnded: false };
    }
  }

  /**
   * Compute the non-reversible lookup key used for token revocation.
   *
   * The raw bearer remains in request memory only; database revocation rows contain the
   * hash, not reusable credentials.
   */
  private hash(token: string) {
    return createHash("sha256").update(token).digest("hex");
  }

  /**
   * List administrative account projections with validated pagination.
   *
   * Require SYSTEM_ADMIN and apply optional keyword, role and status filters through
   * parameterized SQL. Registration summaries are included, but child profiles and
   * private conversation content are not.
   */
  async listAccounts(
    actor: ActorContext,
    filters: {
      keyword?: string | undefined;
      role?: string | undefined;
      status?: string | undefined;
      limit: number;
      offset: number;
    },
  ): Promise<Account[]> {
    this.authorise(actor.account, "SYSTEM_ADMIN");
    return this.accounts.db.rows<Account>(
      `SELECT a.*,COALESCE((SELECT jsonb_agg(jsonb_build_object('registrationId',r.registration_id,'status',r.status,'centreId',r.centre_id)) FROM centre_registrations r WHERE r.applicant_account_id=a.account_id),'[]'::jsonb) AS registrations FROM accounts a
      WHERE ($1::text IS NULL OR display_name ILIKE '%'||$1||'%' OR contact_email ILIKE '%'||$1||'%') AND ($2::text IS NULL OR role::text=$2) AND ($3::text IS NULL OR status::text=$3) ORDER BY created_at,account_id LIMIT $4 OFFSET $5`,
      [
        filters.keyword ?? null,
        filters.role ?? null,
        filters.status ?? null,
        filters.limit,
        filters.offset,
      ],
    );
  }

  /**
   * Load one administrative account and its registration summary.
   *
   * Require SYSTEM_ADMIN and return a safe not-found error for missing accounts. This
   * operation does not expose private child or message aggregates.
   */
  async viewAccount(actor: ActorContext, id: string) {
    this.authorise(actor.account, "SYSTEM_ADMIN");
    const account = await this.accounts.byId(id);
    requireCondition(account, 404, "ACCOUNT_NOT_FOUND", "Account not found");
    const registrations = await this.accounts.db.rows(
      "SELECT registration_id,centre_id,status,submitted_at,decided_at FROM centre_registrations WHERE applicant_account_id=$1 ORDER BY submitted_at DESC",
      [id],
    );
    return { account, registrations };
  }

  /**
   * Provision a local invitation and request a provider invitation.
   *
   * Inside an admin transaction, reject duplicate active/invited email addresses,
   * insert the intended role, bind the returned provider subject and record an audit
   * event. Provider email delivery cannot itself be rolled back, even though local
   * writes can.
   */
  async inviteAccount(
    actor: ActorContext,
    data: { displayName: string; contactEmail: string; role: Role },
  ): Promise<Account> {
    return this.transaction(actor, "SYSTEM_ADMIN", async (db) => {
      const repository = new AccountRepository(db);
      const duplicates = await db.rows(
        "SELECT account_id FROM accounts WHERE lower(contact_email)=lower($1) AND status<>'REMOVED'",
        [data.contactEmail],
      );
      requireCondition(
        !duplicates.length,
        409,
        "DUPLICATE_ACCOUNT",
        "An account or invitation already exists for this email",
      );
      const account = await repository.insert(
        data.displayName,
        data.contactEmail,
        data.role,
      );
      const invited = await this.identity.invite(data.contactEmail);
      await db.rows(
        "UPDATE accounts SET invited_identity_subject=$2 WHERE account_id=$1",
        [account.account_id, invited.subject],
      );
      await repository.audit(
        actor.account.account_id,
        "ACCOUNT",
        account.account_id,
        "ACCOUNT_ADDED",
        {
          role: data.role,
          displayName: data.displayName,
          contactEmail: data.contactEmail,
        },
      );
      return account;
    });
  }

  /**
   * Update administrative display/contact information, not login credentials.
   *
   * Lock the target inside an admin transaction, reject removed accounts and audit the
   * update atomically. Supabase email/password identity is separate from the
   * application contact-email field.
   */
  async updateAccount(
    actor: ActorContext,
    targetId: string,
    data: { displayName: string; contactEmail: string },
  ): Promise<Account> {
    return this.transaction(actor, "SYSTEM_ADMIN", async (db) => {
      const repository = new AccountRepository(db);
      const target = await repository.byId(targetId, true);
      requireCondition(
        target && target.status !== "REMOVED",
        404,
        "ACCOUNT_NOT_FOUND",
        "Account not found",
      );
      const [updated] = await db.rows<Account>(
        "UPDATE accounts SET display_name=$2,contact_email=$3,updated_at=now() WHERE account_id=$1 RETURNING *",
        [targetId, data.displayName, data.contactEmail],
      );
      await repository.audit(
        actor.account.account_id,
        "ACCOUNT",
        targetId,
        "ACCOUNT_UPDATED",
        data,
      );
      return updated!;
    });
  }

  /**
   * Apply a confirmed role change or supported account-state transition.
   *
   * Serialize administrator lifecycle operations, lock actor/target, protect
   * self-access and the last active admin, and reject role changes with domain
   * dependencies. Update domain records and token revocation time with the audit entry
   * in one transaction.
   */
  async changeStatus(
    actor: ActorContext,
    targetId: string,
    data: { action: string; confirmed: boolean; role?: Role | undefined },
  ): Promise<Account> {
    // Serialize admin lifecycle changes before actor/target locking to protect the last admin.
    return this.accounts.db.transaction(async (db) => {
      await db.rows(
        "SELECT pg_advisory_xact_lock(hashtext('account-administration'))",
      );
      return new AccountControl(
        new AccountRepository(db),
        this.identity,
      ).transaction(actor, "SYSTEM_ADMIN", async () => {
        const repository = new AccountRepository(db);
        const target = await repository.byId(targetId, true);
        requireCondition(
          target && target.status !== "REMOVED",
          404,
          "ACCOUNT_NOT_FOUND",
          "Account not found",
        );
        const isRole = data.action === "CHANGE_ROLE";
        const destructive = data.action === "REMOVE" || isRole;
        requireCondition(
          !destructive || data.confirmed,
          400,
          "CONFIRMATION_REQUIRED",
          "Explicit confirmation is required",
        );
        requireCondition(
          targetId !== actor.account.account_id ||
            (data.action !== "REMOVE" && data.action !== "SUSPEND"),
          409,
          "SELF_ACCESS_CHANGE",
          "Cannot remove or suspend yourself",
        );
        if (
          target.role === "SYSTEM_ADMIN" &&
          target.status === "ACTIVE" &&
          (data.action === "REMOVE" ||
            data.action === "SUSPEND" ||
            (isRole && data.role !== "SYSTEM_ADMIN"))
        ) {
          // Removing/demoting the final active administrator would strand administration.
          const [count] = await db.rows<{ count: number }>(
            "SELECT count(*)::int AS count FROM accounts WHERE role='SYSTEM_ADMIN' AND status='ACTIVE'",
          );
          requireCondition(
            count!.count > 1,
            409,
            "LAST_ADMIN",
            "Cannot remove the last active administrator",
          );
        }
        let action: string;
        let updated: Account;
        if (isRole) {
          requireCondition(
            data.role && data.role !== target.role,
            400,
            "ROLE_REQUIRED",
            "Choose a different supported role",
          );
          const dependencies = await db.rows(
            "SELECT 1 FROM tuition_centres WHERE owner_account_id=$1 UNION ALL SELECT 1 FROM centre_drafts WHERE editor_account_id=$1 UNION ALL SELECT 1 FROM centre_registrations WHERE applicant_account_id=$1 UNION ALL SELECT 1 FROM child_profiles c JOIN parents p ON p.parent_id=c.parent_id WHERE p.account_id=$1 UNION ALL SELECT 1 FROM conversations c JOIN parents p ON p.parent_id=c.parent_id WHERE p.account_id=$1 UNION ALL SELECT 1 FROM shortlist_entries e JOIN shortlists s ON s.shortlist_id=e.shortlist_id JOIN parents p ON p.parent_id=s.parent_id WHERE p.account_id=$1",
            [targetId],
          );
          // Refuse conversions that would orphan ownership or alter historical domain meaning.
          requireCondition(
            !dependencies.length,
            409,
            "ROLE_DEPENDENCIES",
            "Owned or historical domain records prevent this role change",
          );
          if (target.role === "PARENT") {
            await db.rows(
              "DELETE FROM shortlists WHERE parent_id IN(SELECT parent_id FROM parents WHERE account_id=$1)",
              [targetId],
            );
            await db.rows("DELETE FROM parents WHERE account_id=$1", [
              targetId,
            ]);
          }
          [updated] = (await db.rows<Account>(
            "UPDATE accounts SET role=$2,access_revoked_before=now(),updated_at=now() WHERE account_id=$1 RETURNING *",
            [targetId, data.role],
          )) as [Account];
          if (data.role === "PARENT") await repository.createParent(targetId);
          action = "ROLE_CHANGED";
        } else {
          const transitions: Record<string, [string, string, string]> = {
            SUSPEND: ["ACTIVE", "SUSPENDED", "ACCOUNT_SUSPENDED"],
            REACTIVATE: ["SUSPENDED", "ACTIVE", "ACCOUNT_REACTIVATED"],
            REMOVE: [target.status, "REMOVED", "ACCOUNT_REMOVED"],
          };
          const transition = transitions[data.action];
          requireCondition(
            transition && target.status === transition[0],
            409,
            "INVALID_ACCOUNT_TRANSITION",
            "Account state does not allow this action",
          );
          [updated] = (await db.rows<Account>(
            "UPDATE accounts SET status=$2::account_status,removed_at=CASE WHEN $2::account_status='REMOVED' THEN now() ELSE NULL END,access_revoked_before=now(),updated_at=now() WHERE account_id=$1 RETURNING *",
            [targetId, transition[1]],
          )) as [Account];
          action = transition[2];
        }
        await repository.audit(
          actor.account.account_id,
          "ACCOUNT",
          targetId,
          action,
          {
            before: { role: target.role, status: target.status },
            after: { role: updated.role, status: updated.status },
          },
        );
        return updated;
      });
    });
  }
}
