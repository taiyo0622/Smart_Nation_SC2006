import { startVisiblePolling } from "../visiblePolling";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError } from "../api";
import { useAuth } from "./AuthContext";

export interface ConversationSummary {
  conversation_id: string;
  centre_id: string;
  centre_name: string;
  parent_name: string;
  updated_at: string;
  unread_count: number;
  can_send: boolean;
}
export interface ChatMessage {
  message_id: string;
  conversation_id: string;
  sender_account_id: string | null;
  body: string;
  sent_at: string;
}
interface UpdateCursor {
  after: string;
  afterMessageId: string;
}
interface History {
  version?: string | undefined;
  updateCursor?: UpdateCursor | null;
  conversation: {
    conversation_id: string;
    centre_name: string;
    parent_name: string;
  };
  messages: ChatMessage[];
  canSend: boolean;
  nextCursor: { before: string; beforeMessageId: string } | null;
}
interface PendingSend {
  body: string;
  clientSendKey: string;
}
export interface ThreadState {
  history: History | null;
  draft: string;
  pending: PendingSend | null;
  loading: boolean;
  sending: boolean;
  error: string;
  readError: string;
  acknowledged: string;
}
const emptyThread = (): ThreadState => ({
  history: null,
  draft: "",
  pending: null,
  loading: false,
  sending: false,
  error: "",
  readError: "",
  acknowledged: "",
});
interface ConversationValue {
  inbox: ConversationSummary[];
  inboxLoading: boolean;
  inboxError: string;
  hasMore: boolean;
  opening: boolean;
  openError: string;
  openingCentreId: string;
  syncError: string;
  watch(id?: string): () => void;
  threads: Record<string, ThreadState>;
  loadInbox(older?: boolean): Promise<void>;
  loadThread(id: string, older?: boolean): Promise<void>;
  open(centreId: string): Promise<string | null>;
  edit(id: string, body: string): void;
  send(id: string): Promise<void>;
  acknowledge(id: string, throughMessageId: string): Promise<void>;
}
const Context = createContext<ConversationValue | undefined>(undefined);
const failureText = (e: unknown) =>
  e instanceof Error ? e.message : "Unable to connect. Retry.";
const inaccessible = (e: unknown) =>
  e instanceof ApiError && [401, 403, 404].includes(e.status);
function mergeMessages(a: ChatMessage[], b: ChatMessage[]) {
  return [...new Map([...a, ...b].map((m) => [m.message_id, m])).values()].sort(
    (x, y) =>
      x.sent_at.localeCompare(y.sent_at) ||
      x.message_id.localeCompare(y.message_id),
  );
}

/** Keyed private scope clears synchronously on identity/role/status changes. */
export function ConversationProvider({ children }: { children: ReactNode }) {
  const { account } = useAuth();
  const scope = account
    ? `${account.account_id}:${account.role}:${account.status}`
    : "guest";
  return <ConversationSession key={scope}>{children}</ConversationSession>;
}
function ConversationSession({ children }: { children: ReactNode }) {
  const { api, account } = useAuth();
  const allowed =
    account?.status === "ACTIVE" &&
    ["PARENT", "TUITION_CENTRE"].includes(account.role);
  const [inbox, setInbox] = useState<ConversationSummary[]>([]);
  const [inboxLoading, setInboxLoading] = useState(false),
    [inboxError, setInboxError] = useState("");
  const [hasMore, setHasMore] = useState(false),
    [opening, setOpening] = useState(false),
    [openError, setOpenError] = useState("");
  const [openingCentreId, setOpeningCentreId] = useState("");
  const [syncError, setSyncError] = useState("");
  const inboxBusy = useRef(0);
  const [threads, setThreads] = useState<Record<string, ThreadState>>({});
  const state = useRef(threads),
    alive = useRef(true),
    inboxVersion = useRef(0),
    offset = useRef(0);
  const versions = useRef<Record<string, number>>({}),
    reading = useRef(new Set<string>()),
    openingRef = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const update = useCallback((id: string, change: Partial<ThreadState>) => {
    if (!alive.current) return;
    state.current = {
      ...state.current,
      [id]: { ...(state.current[id] ?? emptyThread()), ...change },
    };
    setThreads(state.current);
  }, []);
  const loadInbox = useCallback(
    async (older = false) => {
      if (!allowed) return;
      inboxBusy.current++;
      const version = ++inboxVersion.current,
        start = older ? offset.current : 0;
      setInboxLoading(true);
      setInboxError("");
      try {
        const rows = await api.request<ConversationSummary[]>(
          `/conversations?limit=50&offset=${start}`,
          {},
          true,
        );
        if (!alive.current || version !== inboxVersion.current) return;
        setInbox((previous) => [
          ...new Map(
            [...(older ? previous : []), ...rows].map((row) => [
              row.conversation_id,
              row,
            ]),
          ).values(),
        ]);
        offset.current = start + rows.length;
        setHasMore(rows.length === 50);
      } catch (e) {
        if (alive.current && version === inboxVersion.current) {
          setInboxError(failureText(e));
          if (inaccessible(e)) setInbox([]);
        }
      } finally {
        inboxBusy.current--;
        if (alive.current && version === inboxVersion.current)
          setInboxLoading(false);
      }
    },
    [api, allowed],
  );
  const loadThread = useCallback(
    async (id: string, older = false) => {
      if (!allowed) return;
      const old = state.current[id] ?? emptyThread();
      if (older && (!old.history?.nextCursor || old.loading)) return;
      const version = (versions.current[id] ?? 0) + 1;
      versions.current[id] = version;
      update(id, { loading: true, error: "" });
      const cursor = older ? old.history?.nextCursor : null;
      const query = new URLSearchParams({ limit: "50" });
      if (cursor) {
        query.set("before", cursor.before);
        query.set("beforeMessageId", cursor.beforeMessageId);
      }
      try {
        const value = await api.request<History>(
          `/conversations/${encodeURIComponent(id)}/messages?${query}`,
          {},
          true,
        );
        if (!alive.current || versions.current[id] !== version) return;
        const current = state.current[id]?.history;
        const priorIds = new Set(
          old.history?.messages.map((m) => m.message_id) ?? [],
        );
        const retained = older
          ? (current?.messages ?? [])
          : (current?.messages ?? []).filter(
              (m) => !priorIds.has(m.message_id),
            );
        update(id, {
          history: {
            ...value,
            // An older page must not acknowledge unseen newer activity.
            version: older ? current?.version : value.version,
            updateCursor: older
              ? (current?.updateCursor ?? null)
              : value.messages.length
                ? {
                    after: value.messages.at(-1)!.sent_at,
                    afterMessageId: value.messages.at(-1)!.message_id,
                  }
                : null,
            messages: mergeMessages(retained, value.messages),
          },
          loading: false,
        });
      } catch (e) {
        if (!alive.current || versions.current[id] !== version) return;
        update(id, {
          ...(inaccessible(e) ? emptyThread() : {}),
          loading: false,
          error: failureText(e),
        });
      }
    },
    [api, allowed, update],
  );
  const watch = useCallback(
    (id?: string) => {
      if (!allowed) return () => {};
      let active = true,
        inboxStamp: string | undefined;
      setSyncError("");
      const stop = startVisiblePolling(
        async (signal) => {
          const valid = () => active && alive.current && !signal.aborted;
          try {
            if (!id) {
              if (inboxBusy.current) return;
              const generation = inboxVersion.current;
              const change = await api.request<{ version: string }>(
                "/conversations/changes",
                { signal },
                true,
              );
              if (!valid() || generation !== inboxVersion.current) return;
              if (change.version !== inboxStamp) {
                const target = Math.max(50, offset.current),
                  rows: ConversationSummary[] = [];
                let page: ConversationSummary[];
                do {
                  page = await api.request<ConversationSummary[]>(
                    `/conversations?limit=50&offset=${rows.length}`,
                    { signal },
                    true,
                  );
                  if (!valid() || generation !== inboxVersion.current) return;
                  rows.push(...page);
                } while (page.length === 50 && rows.length < target);
                setInbox([
                  ...new Map(
                    rows.map((row) => [row.conversation_id, row]),
                  ).values(),
                ]);
                offset.current = rows.length;
                setHasMore(page.length === 50);
                inboxStamp = change.version;
              }
            } else {
              const old = state.current[id];
              if (!old?.history || old.loading || old.sending) return;
              const generation = versions.current[id];
              const currentScope = () =>
                valid() && generation === versions.current[id];
              const change = await api.request<{ version: string }>(
                `/conversations/${encodeURIComponent(id)}/changes`,
                { signal },
                true,
              );
              if (!currentScope()) return;
              if (change.version !== old.history.version) {
                let cursor = old.history.updateCursor ?? null;
                for (let page = 0; page < 10; page++) {
                  const query = new URLSearchParams({ limit: "50" });
                  if (cursor) {
                    query.set("after", cursor.after);
                    query.set("afterMessageId", cursor.afterMessageId);
                  }
                  const result = await api.request<
                    Omit<History, "nextCursor"> & {
                      nextAfter: UpdateCursor | null;
                    }
                  >(
                    `/conversations/${encodeURIComponent(id)}/updates?${query}`,
                    { signal },
                    true,
                  );
                  if (!currentScope()) return;
                  const current = state.current[id]?.history;
                  if (!current) return;
                  const last = result.messages.at(-1);
                  if (last)
                    cursor = {
                      after: last.sent_at,
                      afterMessageId: last.message_id,
                    };
                  update(id, {
                    history: {
                      ...current,
                      conversation: result.conversation,
                      canSend: result.canSend,
                      version: result.nextAfter
                        ? current.version
                        : result.version,
                      updateCursor: cursor,
                      messages: mergeMessages(
                        current.messages,
                        result.messages,
                      ),
                    },
                  });
                  if (!result.nextAfter) break;
                }
              }
            }
            if (valid()) setSyncError("");
          } catch (e) {
            if (!valid()) return;
            if (inaccessible(e)) {
              if (id) update(id, { ...emptyThread(), error: failureText(e) });
              else setInbox([]);
            }
            setSyncError(
              "Automatic updates unavailable. Retrying shortly; you can also Refresh.",
            );
            throw e;
          }
        },
        id ? 5_000 : 15_000,
      );
      return () => {
        active = false;
        stop();
      };
    },
    [api, allowed, update],
  );
  const open = useCallback(
    async (centreId: string) => {
      if (!allowed || account?.role !== "PARENT" || openingRef.current)
        return null;
      openingRef.current = true;
      setOpening(true);
      setOpeningCentreId(centreId);
      setOpenError("");
      try {
        const row = await api.request<{ conversation_id: string }>(
          "/conversations",
          { method: "POST", body: JSON.stringify({ centreId }) },
          true,
        );
        return alive.current ? row.conversation_id : null;
      } catch (e) {
        if (alive.current) setOpenError(failureText(e));
        return null;
      } finally {
        openingRef.current = false;
        if (alive.current) setOpening(false);
      }
    },
    [api, allowed, account?.role],
  );
  const edit = useCallback(
    (id: string, draft: string) => {
      if (!state.current[id]?.pending) update(id, { draft, error: "" });
    },
    [update],
  );
  const send = useCallback(
    async (id: string) => {
      const thread = state.current[id];
      if (!allowed || !thread?.history?.canSend || thread.sending) return;
      const body = thread.draft.trim();
      if (!thread.pending && (!body || body.length > 2000)) {
        update(id, { error: "Enter a message of 1–2,000 characters." });
        return;
      }
      const pending = thread.pending ?? {
        body,
        clientSendKey: crypto.randomUUID(),
      };
      update(id, { pending, sending: true, error: "" });
      try {
        const result = await api.request<{
          message: ChatMessage;
          replayed: boolean;
        }>(
          `/conversations/${encodeURIComponent(id)}/messages`,
          { method: "POST", body: JSON.stringify(pending) },
          true,
        );
        if (!alive.current) return;
        const current = state.current[id];
        if (!current?.history) return;
        update(id, {
          pending: null,
          sending: false,
          draft: "",
          history: {
            ...current.history,
            messages: mergeMessages(current.history.messages, [result.message]),
          },
        });
        void loadInbox();
      } catch (e) {
        if (!alive.current) return;
        const definitive = e instanceof ApiError && e.status < 500;
        update(id, {
          ...(inaccessible(e)
            ? emptyThread()
            : { pending: definitive ? null : pending }),
          sending: false,
          error: failureText(e),
        });
        if (e instanceof ApiError && e.code === "MESSAGING_UNAVAILABLE")
          void loadThread(id);
      }
    },
    [api, allowed, update, loadInbox, loadThread],
  );
  const acknowledge = useCallback(
    async (id: string, throughMessageId: string) => {
      const thread = state.current[id];
      if (
        !allowed ||
        !thread?.history ||
        thread.acknowledged === throughMessageId ||
        reading.current.has(id) ||
        document.visibilityState !== "visible"
      )
        return;
      reading.current.add(id);
      update(id, { readError: "" });
      try {
        await api.request(
          `/conversations/${encodeURIComponent(id)}/read`,
          { method: "POST", body: JSON.stringify({ throughMessageId }) },
          true,
        );
        if (!alive.current) return;
        update(id, { acknowledged: throughMessageId });
        void loadInbox();
      } catch (e) {
        if (alive.current)
          update(id, {
            ...(inaccessible(e) ? emptyThread() : {}),
            ...(inaccessible(e)
              ? { error: failureText(e) }
              : { readError: failureText(e) }),
          });
      } finally {
        reading.current.delete(id);
      }
    },
    [api, allowed, update, loadInbox],
  );
  return (
    <Context.Provider
      value={{
        inbox,
        inboxLoading,
        inboxError,
        hasMore,
        opening,
        openError,
        openingCentreId,
        syncError,
        watch,
        threads,
        loadInbox,
        loadThread,
        open,
        edit,
        send,
        acknowledge,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useConversations() {
  const value = useContext(Context);
  if (!value)
    throw new Error("useConversations must be inside ConversationProvider");
  return value;
}
