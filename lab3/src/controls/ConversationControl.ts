import { createHash } from "node:crypto";
import { requireCondition } from "../domain/errors.js";
import type { ActorContext, Row } from "../domain/types.js";
import { AccountRepository } from "../repositories/AccountRepository.js";
import { CentreRepository } from "../repositories/CentreRepository.js";
import type { Database } from "../repositories/Database.js";
import type { AccountControl } from "./AccountControl.js";

interface Conversation extends Row {
  conversation_id: string;
  parent_id: string | null;
  centre_id: string;
  parent_account_id: string | null;
  owner_account_id: string | null;
  parent_status: string | null;
  owner_status: string | null;
  approved: boolean;
  centre_name: string;
  parent_name: string;
}
/** UC-12. Participant privacy, current-owner access and sender-scoped retry idempotency. */
export class ConversationControl {
  /**
   * Construct ConversationControl with accounts, db.
   *
   * Retain injected collaborators so use-case orchestration can be tested independently
   * of HTTP and external providers. Construction performs no business write.
   */
  constructor(
    private readonly accounts: AccountControl,
    private readonly db: Database,
  ) {}

  /**
   * Resolve a conversation only for an authorized actual participant.
   *
   * Require Parent/Centre, scope the query to the parent account or current centre
   * owner and compute live approval. Centre access requires current approval; admins
   * have no message-content bypass.
   */
  private async participant(
    db: Database,
    actor: ActorContext,
    id: string,
  ): Promise<Conversation> {
    this.accounts.authorise(actor.account, ["PARENT", "TUITION_CENTRE"]);
    const [conversation] = await db.rows<Conversation>(
      `SELECT v.*,c.name AS centre_name,COALESCE(pa.display_name,'Deleted parent') AS parent_name,to_char(v.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS activity_version,p.account_id AS parent_account_id,c.owner_account_id,pa.status AS parent_status,oa.status AS owner_status,
      (c.is_public AND r.status='APPROVED' AND r.applicant_account_id=c.owner_account_id AND oa.role='TUITION_CENTRE' AND oa.status='ACTIVE') IS TRUE AS approved
      FROM conversations v LEFT JOIN parents p ON p.parent_id=v.parent_id LEFT JOIN accounts pa ON pa.account_id=p.account_id JOIN tuition_centres c ON c.centre_id=v.centre_id LEFT JOIN accounts oa ON oa.account_id=c.owner_account_id LEFT JOIN centre_registrations r ON r.registration_id=c.current_approved_registration_id
      WHERE v.conversation_id=$1 AND (($2='PARENT' AND p.account_id=$3) OR ($2='TUITION_CENTRE' AND c.owner_account_id=$3))`,
      [id, actor.account.role, actor.account.account_id],
    );
    requireCondition(
      conversation,
      404,
      "CONVERSATION_NOT_FOUND",
      "Conversation not found",
    );
    if (actor.account.role === "TUITION_CENTRE")
      requireCondition(
        conversation.approved,
        403,
        "CENTRE_NOT_APPROVED",
        "Centre approval is required to access the inbox",
      );
    return conversation;
  }

  /**
   * Open or reuse a Parent-to-approved-centre conversation.
   *
   * Lock and verify the public approved centre in a Parent transaction. The unique
   * parent/centre pair makes retries idempotent without opening conversations for
   * another parent.
   */
  async openConversation(actor: ActorContext, centreId: string) {
    return this.accounts.transaction(actor, "PARENT", async (db) => {
      const centres = new CentreRepository(db);
      await centres.lock(centreId);
      const centre = await centres.byId(centreId);
      requireCondition(
        centre.approved,
        409,
        "CENTRE_NOT_APPROVED",
        "Messaging requires an approved centre with an active owner",
      );
      const parentId = await new AccountRepository(db).parentId(
        actor.account.account_id,
      );
      const [conversation] = await db.rows(
        "INSERT INTO conversations(parent_id,centre_id) VALUES($1,$2) ON CONFLICT(parent_id,centre_id) DO UPDATE SET parent_id=EXCLUDED.parent_id RETURNING *",
        [parentId, centreId],
      );
      return conversation;
    });
  }

  /**
   * List the participant’s inbox and calculate unread counts.
   *
   * Restrict rows to the authenticated parent or current approved owner. Derive send
   * availability from both accounts and approval, and compare messages with that
   * participant’s own read marker.
   */
  async inbox(actor: ActorContext, limit: number, offset: number) {
    this.accounts.authorise(actor.account, ["PARENT", "TUITION_CENTRE"]);
    requireCondition(
      actor.account.role === "PARENT" ||
        actor.account.role === "TUITION_CENTRE",
      403,
      "PARTICIPANT_ROLE_REQUIRED",
      "Administrators cannot access private conversations",
    );
    return this.db.rows(
      `SELECT v.*,c.name AS centre_name,COALESCE(pa.display_name,'Deleted parent') AS parent_name,
      (c.is_public AND r.status='APPROVED' AND r.applicant_account_id=c.owner_account_id AND oa.status='ACTIVE' AND oa.role='TUITION_CENTRE' AND pa.status='ACTIVE') IS TRUE AS can_send,
      (SELECT count(*)::int FROM messages m WHERE m.conversation_id=v.conversation_id AND m.sender_account_id IS DISTINCT FROM $1 AND m.sent_at>COALESCE(CASE WHEN $2='PARENT' THEN v.parent_last_read_at ELSE v.centre_last_read_at END,'-infinity')) AS unread_count
      FROM conversations v LEFT JOIN parents p ON p.parent_id=v.parent_id LEFT JOIN accounts pa ON pa.account_id=p.account_id JOIN tuition_centres c ON c.centre_id=v.centre_id LEFT JOIN accounts oa ON oa.account_id=c.owner_account_id LEFT JOIN centre_registrations r ON r.registration_id=c.current_approved_registration_id
      WHERE ($2='PARENT' AND p.account_id=$1) OR ($2='TUITION_CENTRE' AND c.owner_account_id=$1 AND c.is_public AND r.status='APPROVED' AND r.applicant_account_id=c.owner_account_id AND oa.role='TUITION_CENTRE' AND oa.status='ACTIVE') ORDER BY v.updated_at DESC,v.conversation_id LIMIT $3 OFFSET $4`,
      [actor.account.account_id, actor.account.role, limit, offset],
    );
  }

  private version(value: unknown): string {
    return createHash("sha256").update(JSON.stringify(value)).digest("hex");
  }

  private threadVersion(conversation: Conversation): string {
    return this.version([
      conversation.activity_version,
      conversation.approved,
      conversation.parent_status,
      conversation.owner_status,
      conversation.owner_account_id,
      conversation.centre_name,
      conversation.parent_name,
    ]);
  }

  /** Cheap metadata-only checks: no message scan or unread-count query. */
  async changes(actor: ActorContext, id?: string) {
    if (id)
      return {
        version: this.threadVersion(await this.participant(this.db, actor, id)),
      };
    this.accounts.authorise(actor.account, ["PARENT", "TUITION_CENTRE"]);
    const rows = await this.db.rows(
      `SELECT v.conversation_id,
      v.updated_at::text AS activity, CASE WHEN $2='PARENT' THEN v.parent_last_read_at::text ELSE v.centre_last_read_at::text END AS last_read,
      c.name,pa.display_name,c.owner_account_id,pa.status AS parent_status,oa.status AS owner_status,
      (c.is_public AND r.status='APPROVED' AND r.applicant_account_id=c.owner_account_id AND oa.status='ACTIVE' AND oa.role='TUITION_CENTRE') IS TRUE AS approved
      FROM conversations v LEFT JOIN parents p ON p.parent_id=v.parent_id LEFT JOIN accounts pa ON pa.account_id=p.account_id
      JOIN tuition_centres c ON c.centre_id=v.centre_id LEFT JOIN accounts oa ON oa.account_id=c.owner_account_id
      LEFT JOIN centre_registrations r ON r.registration_id=c.current_approved_registration_id
      WHERE ($2='PARENT' AND p.account_id=$1) OR ($2='TUITION_CENTRE' AND c.owner_account_id=$1 AND c.is_public
      AND r.status='APPROVED' AND r.applicant_account_id=c.owner_account_id AND oa.role='TUITION_CENTRE' AND oa.status='ACTIVE')
      ORDER BY v.conversation_id`,
      [actor.account.account_id, actor.account.role],
    );
    return { version: this.version(rows) };
  }

  /** Forward paging lets periodic updates append every new message without removing older pages. */
  async updates(
    actor: ActorContext,
    id: string,
    limit: number,
    after?: string,
    afterMessageId?: string,
  ) {
    const conversation = await this.participant(this.db, actor, id);
    const rows = await this.db.rows(
      `SELECT message_id,conversation_id,sender_account_id,body,
      to_char(sent_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS sent_at
      FROM messages WHERE conversation_id=$1 AND ($2::timestamptz IS NULL OR (sent_at,message_id)>($2::timestamptz,$3::uuid))
      ORDER BY sent_at,message_id LIMIT $4`,
      [id, after ?? null, afterMessageId ?? null, limit + 1],
    );
    const messages = rows.slice(0, limit),
      last = messages.at(-1);
    return {
      conversation,
      canSend: conversation.approved && conversation.parent_status === "ACTIVE",
      version: this.threadVersion(conversation),
      messages,
      nextAfter:
        rows.length > limit && last
          ? { after: last.sent_at, afterMessageId: last.message_id }
          : null,
    };
  }

  /**
   * Read an authorized message page with a stable composite cursor.
   *
   * Check participation before selecting content. Fetch newest-first by timestamp/ID,
   * retain the oldest row as the next cursor, then reverse the page for chronological
   * display; reads alone do not mark messages as read.
   */
  async readHistory(
    actor: ActorContext,
    id: string,
    limit: number,
    before?: string,
    beforeMessageId?: string,
  ) {
    const conversation = await this.participant(this.db, actor, id);
    const rows = await this.db.rows(
      "SELECT message_id,conversation_id,sender_account_id,body,to_char(sent_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS sent_at,client_send_key,to_char(sent_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS cursor_time FROM messages WHERE conversation_id=$1 AND ($2::timestamptz IS NULL OR (sent_at,message_id)<($2::timestamptz,$3::uuid)) ORDER BY sent_at DESC,message_id DESC LIMIT $4",
      [id, before ?? null, beforeMessageId ?? null, limit],
    );
    // Preserve the next-page cursor before reversing the rows into display order.
    const oldest = rows.at(-1);
    const messages = rows
      .reverse()
      .map(({ cursor_time: _cursor, ...message }) => message);
    return {
      conversation,
      version: this.threadVersion(conversation),
      messages,
      canSend: conversation.approved && conversation.parent_status === "ACTIVE",
      nextCursor: oldest
        ? { before: oldest.cursor_time, beforeMessageId: oldest.message_id }
        : null,
    };
  }

  /**
   * Send one message with current access checks and retry idempotency.
   *
   * Serialize sends and lock accounts/centre before rechecking sender revocation,
   * participation and live approval. A sender-scoped client key may replay identical
   * content only; otherwise insert the message and update conversation activity
   * together.
   */
  async sendMessage(
    actor: ActorContext,
    id: string,
    data: { body: string; clientSendKey: string },
  ) {
    return this.db.transaction(async (db) => {
      // Serialize the send path, then lock both participants before changing shared state.
      await db.rows("SELECT pg_advisory_xact_lock(hashtext('message-send'))");
      const accounts = new AccountRepository(db);
      const [sender] = await db.rows(
        "SELECT account_id FROM accounts WHERE account_id=$1 FOR UPDATE",
        [actor.account.account_id],
      );
      requireCondition(sender, 401, "ACCOUNT_NOT_FOUND", "Account not found");
      const conversation = await this.participant(db, actor, id);
      await db.rows(
        "SELECT account_id FROM accounts WHERE account_id=ANY($1::uuid[]) ORDER BY account_id FOR UPDATE",
        [
          [
            conversation.parent_account_id,
            conversation.owner_account_id,
          ].filter(Boolean),
        ],
      );
      // HTTP authentication happened earlier; suspension/revocation must be rechecked under lock.
      const currentActor = await accounts.byId(actor.account.account_id);
      this.accounts.authorise(currentActor!);
      requireCondition(
        !currentActor!.access_revoked_before ||
          actor.issuedAt > currentActor!.access_revoked_before,
        401,
        "SESSION_REVOKED",
        "Sign in again",
      );
      await new CentreRepository(db).lock(conversation.centre_id);
      const current = await this.participant(db, actor, id);
      requireCondition(
        current.approved &&
          current.parent_status === "ACTIVE" &&
          current.owner_status === "ACTIVE",
        409,
        "MESSAGING_UNAVAILABLE",
        "Both accounts and centre approval must be active to send",
      );
      // Retry keys are scoped to the sender and may replay only the same conversation/body.
      const [previous] = await db.rows(
        "SELECT *,to_char(sent_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS sent_at FROM messages WHERE sender_account_id=$1 AND client_send_key=$2",
        [actor.account.account_id, data.clientSendKey],
      );
      if (previous) {
        requireCondition(
          previous.conversation_id === id && previous.body === data.body,
          409,
          "SEND_KEY_CONFLICT",
          "This send key already identifies a different message",
        );
        return { message: previous, replayed: true };
      }
      // Insert and activity timestamp advance together, or neither is committed.
      const [message] = await db.rows(
        "INSERT INTO messages(conversation_id,sender_account_id,body,client_send_key,sent_at) VALUES($1,$2,$3,$4,GREATEST(clock_timestamp(),COALESCE((SELECT max(sent_at)+interval '1 microsecond' FROM messages WHERE conversation_id=$1),clock_timestamp()))) RETURNING *,to_char(sent_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS sent_at",
        [id, actor.account.account_id, data.body, data.clientSendKey],
      );
      await db.rows(
        "UPDATE conversations SET updated_at=(SELECT sent_at FROM messages WHERE message_id=$2) WHERE conversation_id=$1",
        [id, message!.message_id],
      );
      return { message, replayed: false };
    });
  }

  /**
   * Advance only the requesting participant’s read marker.
   *
   * Recheck access in a transaction and require the through-message to belong to the
   * same conversation. GREATEST prevents older/retried acknowledgements from moving the
   * marker backward.
   */
  async markRead(actor: ActorContext, id: string, throughMessageId: string) {
    return this.accounts.transaction(actor, undefined, async (db) => {
      await this.participant(db, actor, id);
      const [message] = await db.rows(
        "SELECT message_id FROM messages WHERE conversation_id=$1 AND message_id=$2",
        [id, throughMessageId],
      );
      requireCondition(
        message,
        404,
        "MESSAGE_NOT_FOUND",
        "The read marker must be a message in this conversation",
      );
      const column =
        actor.account.role === "PARENT"
          ? "parent_last_read_at"
          : "centre_last_read_at";
      await db.rows(
        `UPDATE conversations SET ${column}=GREATEST(COALESCE(${column},'-infinity'),(SELECT sent_at FROM messages WHERE conversation_id=$1 AND message_id=$2)) WHERE conversation_id=$1`,
        [id, throughMessageId],
      );
    });
  }
}
