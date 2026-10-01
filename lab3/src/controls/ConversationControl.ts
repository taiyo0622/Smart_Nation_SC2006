import { requireCondition } from "../domain/errors.js";
import type { ActorContext, Row } from "../domain/types.js";
import { AccountRepository } from "../repositories/AccountRepository.js";
import { CentreRepository } from "../repositories/CentreRepository.js";
import type { Database } from "../repositories/Database.js";
import type { AccountControl } from "./AccountControl.js";

interface Conversation extends Row {
  conversation_id: string;
  parent_id: string;
  centre_id: string;
  parent_account_id: string;
  owner_account_id: string | null;
  parent_status: string;
  owner_status: string | null;
  approved: boolean;
}
/** UC-12. Participant privacy, current-owner access and sender-scoped retry idempotency. */
export class ConversationControl {
  constructor(
    private readonly accounts: AccountControl,
    private readonly db: Database,
  ) {}
  private async participant(
    db: Database,
    actor: ActorContext,
    id: string,
  ): Promise<Conversation> {
    this.accounts.authorise(actor.account);
    const [conversation] = await db.rows<Conversation>(
      `SELECT v.*,p.account_id AS parent_account_id,c.owner_account_id,pa.status AS parent_status,oa.status AS owner_status,
      (c.is_public AND r.status='APPROVED' AND r.applicant_account_id=c.owner_account_id AND oa.role='TUITION_CENTRE' AND oa.status='ACTIVE') IS TRUE AS approved
      FROM conversations v JOIN parents p ON p.parent_id=v.parent_id JOIN accounts pa ON pa.account_id=p.account_id JOIN tuition_centres c ON c.centre_id=v.centre_id LEFT JOIN accounts oa ON oa.account_id=c.owner_account_id LEFT JOIN centre_registrations r ON r.registration_id=c.current_approved_registration_id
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
  async inbox(actor: ActorContext, limit: number, offset: number) {
    this.accounts.authorise(actor.account);
    requireCondition(
      actor.account.role === "PARENT" ||
        actor.account.role === "TUITION_CENTRE",
      403,
      "PARTICIPANT_ROLE_REQUIRED",
      "Administrators cannot access private conversations",
    );
    return this.db.rows(
      `SELECT v.*,c.name AS centre_name,pa.display_name AS parent_name,
      (c.is_public AND r.status='APPROVED' AND r.applicant_account_id=c.owner_account_id AND oa.status='ACTIVE' AND oa.role='TUITION_CENTRE' AND pa.status='ACTIVE') IS TRUE AS can_send,
      (SELECT count(*)::int FROM messages m WHERE m.conversation_id=v.conversation_id AND m.sender_account_id<>$1 AND m.sent_at>COALESCE(CASE WHEN $2='PARENT' THEN v.parent_last_read_at ELSE v.centre_last_read_at END,'-infinity')) AS unread_count
      FROM conversations v JOIN parents p ON p.parent_id=v.parent_id JOIN accounts pa ON pa.account_id=p.account_id JOIN tuition_centres c ON c.centre_id=v.centre_id LEFT JOIN accounts oa ON oa.account_id=c.owner_account_id LEFT JOIN centre_registrations r ON r.registration_id=c.current_approved_registration_id
      WHERE ($2='PARENT' AND p.account_id=$1) OR ($2='TUITION_CENTRE' AND c.owner_account_id=$1 AND c.is_public AND r.status='APPROVED' AND oa.status='ACTIVE') ORDER BY v.updated_at DESC,v.conversation_id LIMIT $3 OFFSET $4`,
      [actor.account.account_id, actor.account.role, limit, offset],
    );
  }
  async readHistory(
    actor: ActorContext,
    id: string,
    limit: number,
    before?: string,
    beforeMessageId?: string,
  ) {
    const conversation = await this.participant(this.db, actor, id);
    const rows = await this.db.rows(
      "SELECT message_id,conversation_id,sender_account_id,body,sent_at,client_send_key,to_char(sent_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS cursor_time FROM messages WHERE conversation_id=$1 AND ($2::timestamptz IS NULL OR (sent_at,message_id)<($2::timestamptz,$3::uuid)) ORDER BY sent_at DESC,message_id DESC LIMIT $4",
      [id, before ?? null, beforeMessageId ?? null, limit],
    );
    const oldest = rows.at(-1);
    const messages = rows
      .reverse()
      .map(({ cursor_time: _cursor, ...message }) => message);
    return {
      conversation,
      messages,
      canSend: conversation.approved && conversation.parent_status === "ACTIVE",
      nextCursor: oldest
        ? { before: oldest.cursor_time, beforeMessageId: oldest.message_id }
        : null,
    };
  }
  /** Serializes short local sends before locking participants; a retry key never changes content. */
  async sendMessage(
    actor: ActorContext,
    id: string,
    data: { body: string; clientSendKey: string },
  ) {
    return this.db.transaction(async (db) => {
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
      const [previous] = await db.rows(
        "SELECT * FROM messages WHERE sender_account_id=$1 AND client_send_key=$2",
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
      const [message] = await db.rows(
        "INSERT INTO messages(conversation_id,sender_account_id,body,client_send_key) VALUES($1,$2,$3,$4) RETURNING *",
        [id, actor.account.account_id, data.body, data.clientSendKey],
      );
      await db.rows(
        "UPDATE conversations SET updated_at=now() WHERE conversation_id=$1",
        [id],
      );
      return { message, replayed: false };
    });
  }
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
