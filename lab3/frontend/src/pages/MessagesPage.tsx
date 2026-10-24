import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, MessageSquare, RefreshCw, Send } from "lucide-react";
import { useConversations } from "../contexts/ConversationContext";
import { useAuth } from "../contexts/AuthContext";
import { Notice, PageHeading } from "../components/ui";

const dateTime = (value: string) =>
  new Intl.DateTimeFormat("en-SG", {
    timeZone: "Asia/Singapore",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(value));
/** Both participant roles use the same context-owned inbox/thread workflow. */
export function MessagesPage() {
  const { id } = useParams(),
    { account } = useAuth();
  const chat = useConversations();
  const thread = id ? chat.threads[id] : undefined;
  const latest = thread?.history?.messages.at(-1)?.message_id;
  useEffect(() => chat.watch(id), [id, chat.watch]);
  useEffect(() => {
    if (id) void chat.loadThread(id);
    else void chat.loadInbox();
  }, [id, chat.loadThread, chat.loadInbox]);
  useEffect(() => {
    if (!id || !latest || thread?.readError) return;
    const mark = () => {
      if (document.visibilityState === "visible")
        void chat.acknowledge(id, latest);
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [id, latest, thread?.readError, thread?.acknowledged, chat.acknowledge]);
  const parent = account?.role === "PARENT";
  if (!id)
    return (
      <>
        <PageHeading
          eyebrow="Stay in touch"
          title="Messages"
          description={
            parent
              ? "Your conversations with tuition centres."
              : "Parent enquiries across your approved centres."
          }
          action={
            <button
              className="button secondary"
              disabled={chat.inboxLoading}
              onClick={() => void chat.loadInbox()}
            >
              <RefreshCw size={16} /> Refresh
            </button>
          }
        />
        {chat.syncError && <Notice>{chat.syncError}</Notice>}
        <section
          className="message-inbox"
          aria-label="Conversation inbox"
          aria-busy={chat.inboxLoading}
        >
          {chat.inboxError && (
            <Notice kind="error">
              {chat.inboxError}{" "}
              <button onClick={() => void chat.loadInbox()}>Retry inbox</button>
            </Notice>
          )}
          {chat.inboxLoading && <p role="status">Loading conversations…</p>}
          {!chat.inboxLoading && !chat.inboxError && !chat.inbox.length && (
            <div className="message-empty">
              <MessageSquare size={32} />
              <h2>No conversations yet</h2>
              <p>
                {parent
                  ? "Open an approved centre’s details and choose Message centre to start an enquiry."
                  : "Parent enquiries will appear here when they contact an approved public centre you manage."}
              </p>
              <Link
                className="button secondary"
                to={parent ? "/" : "/workspace"}
              >
                {parent ? "Find centres" : "My centres"}
              </Link>
            </div>
          )}
          {chat.inbox.map((row) => (
            <Link
              key={row.conversation_id}
              className="conversation-row"
              to={`/messages/${row.conversation_id}`}
            >
              <span className="conversation-icon" aria-hidden="true">
                <MessageSquare size={21} />
              </span>
              <span className="conversation-label">
                <strong>{parent ? row.centre_name : row.parent_name}</strong>
                <span>
                  {parent ? "Centre conversation" : row.centre_name}
                  {!row.can_send && " · Sending unavailable"}
                </span>
              </span>
              <span className="conversation-meta">
                <time dateTime={row.updated_at}>
                  {dateTime(row.updated_at)}
                </time>
                {row.unread_count > 0 && (
                  <span
                    className="badge"
                    aria-label={`${row.unread_count} unread messages`}
                  >
                    {row.unread_count} unread
                  </span>
                )}
              </span>
            </Link>
          ))}
          {chat.hasMore && (
            <button
              className="button secondary"
              disabled={chat.inboxLoading}
              onClick={() => void chat.loadInbox(true)}
            >
              Load more conversations
            </button>
          )}
        </section>
      </>
    );
  const history = thread?.history;
  return (
    <>
      <Link className="back-link" to="/messages">
        <ArrowLeft size={16} /> All messages
      </Link>
      <PageHeading
        eyebrow="Conversation"
        title={
          history
            ? parent
              ? history.conversation.centre_name
              : history.conversation.parent_name
            : "Messages"
        }
        description={
          history
            ? parent
              ? "Ask about lessons and availability."
              : history.conversation.centre_name
            : "Loading conversation details."
        }
        action={
          <button
            className="button secondary"
            disabled={thread?.loading}
            onClick={() => void chat.loadThread(id)}
          >
            <RefreshCw size={16} /> Refresh
          </button>
        }
      />
      {chat.syncError && <Notice>{chat.syncError}</Notice>}
      <section
        className="message-thread"
        aria-label="Conversation"
        aria-busy={thread?.loading}
      >
        {thread?.error && (
          <Notice kind="error">
            {thread.error}
            {!history && (
              <button onClick={() => void chat.loadThread(id)}>
                Retry conversation
              </button>
            )}
          </Notice>
        )}
        {thread?.loading && <p role="status">Loading messages…</p>}
        {history && (
          <>
            <div className="message-thread-note">
              Private conversation · Times shown in Singapore time. New messages
              update automatically while this page is visible.
            </div>
            {history.nextCursor && (
              <button
                className="button secondary message-older"
                disabled={thread.loading}
                onClick={() => void chat.loadThread(id, true)}
              >
                Load older messages
              </button>
            )}
            <ol className="message-list" aria-label="Messages">
              {history.messages.map((message) => (
                <li
                  key={message.message_id}
                  className={`message-bubble${message.sender_account_id === account?.account_id ? " own" : ""}`}
                >
                  <span className="message-sender">
                    {message.sender_account_id === null
                      ? "Deleted account"
                      : message.sender_account_id === account?.account_id
                        ? "You"
                        : parent
                          ? history.conversation.centre_name
                          : history.conversation.parent_name}
                  </span>
                  <p>{message.body}</p>
                  <time dateTime={message.sent_at}>
                    {dateTime(message.sent_at)}
                  </time>
                </li>
              ))}
            </ol>
            {!history.messages.length && (
              <p className="message-start">
                Start the conversation with a question about lessons or
                availability.
              </p>
            )}
            {thread.readError && (
              <Notice kind="error">
                Unable to update read status.{" "}
                <button
                  onClick={() => latest && void chat.acknowledge(id, latest)}
                >
                  Retry read status
                </button>
              </Notice>
            )}
            {!history.canSend ? (
              <Notice>
                Sending is currently unavailable. You can read the history while
                you still have access. Refresh to check availability.
              </Notice>
            ) : (
              <form
                className="message-composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  void chat.send(id);
                }}
              >
                <label htmlFor="message-body">Your message</label>
                <textarea
                  id="message-body"
                  value={thread.draft}
                  onChange={(e) => chat.edit(id, e.target.value)}
                  disabled={!!thread.pending}
                  rows={4}
                  aria-describedby="message-help"
                  aria-invalid={thread.draft.trim().length > 2000}
                  placeholder="Ask a question about the centre or its lessons…"
                />
                <div className="message-composer-footer">
                  <p id="message-help">
                    {thread.pending
                      ? "Delivery is being checked. Retry sends the same message safely."
                      : "Up to 2,000 characters. Drafts stay here until you leave this account or reload."}
                    <span>
                      {thread.draft.trim().length.toLocaleString()} / 2,000
                    </span>
                  </p>
                  <button
                    className="button primary"
                    type="submit"
                    disabled={
                      thread.sending ||
                      (!thread.pending &&
                        (!thread.draft.trim() ||
                          thread.draft.trim().length > 2000))
                    }
                  >
                    <Send size={16} />
                    {thread.sending
                      ? "Sending…"
                      : thread.pending
                        ? "Retry send"
                        : "Send message"}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </section>
    </>
  );
}
