import { createRoot } from "react-dom/client";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AuthPreviewContext } from "../src/contexts/AuthContext";
import { ConversationProvider } from "../src/contexts/ConversationContext";
import { MessagesPage } from "../src/pages/MessagesPage";
import "../src/styles.css";
const query = new URLSearchParams(location.search),
  centre = query.get("role") === "centre",
  state = query.get("state");
const account = {
  account_id: centre ? "owner" : "parent",
  role: centre ? "TUITION_CENTRE" : "PARENT",
  status: "ACTIVE",
  display_name: centre ? "Centre representative" : "Parent",
};
const conversation = {
  conversation_id: "one",
  centre_id: "centre-one",
  centre_name: "Tiong Bahru Learning Centre",
  parent_name: "Alex Tan",
  updated_at: "2026-10-21T08:35:00.000001Z",
  unread_count: 1,
  can_send: state !== "readonly",
};
let messages = [
  {
    message_id: "first",
    conversation_id: "one",
    sender_account_id: "parent",
    body: "Hello! Is the Primary 4 Mathematics class on Monday still accepting new students?",
    sent_at: "2026-10-21T08:30:00.000001Z",
  },
  {
    message_id: "second",
    conversation_id: "one",
    sender_account_id: "owner",
    body: "Hi Alex, yes, we currently have places available. Are you interested in the 4 pm lesson?",
    sent_at: "2026-10-21T08:35:00.000001Z",
  },
];
let version = 1;
const api = {
  async request(path: string, options?: RequestInit) {
    await new Promise((r) => setTimeout(r, 120));
    if (state === "error")
      throw new Error("Unable to load messages. Please retry.");
    if (path.startsWith("/conversations?"))
      return state === "empty" ? [] : [conversation];
    if (path.endsWith("/read")) return;
    if (path.endsWith("/changes")) return { version: String(version) };
    if (path.includes("/updates?")) {
      const cursor = new URL(path, location.origin).searchParams.get(
        "afterMessageId",
      );
      const index = cursor
        ? messages.findIndex((m) => m.message_id === cursor)
        : -1;
      return {
        conversation,
        version: String(version),
        canSend: state !== "readonly",
        messages: messages.slice(index + 1),
        nextAfter: null,
      };
    }
    if (options?.method === "POST") {
      const body = JSON.parse(options.body as string),
        message = {
          message_id: body.clientSendKey,
          conversation_id: "one",
          sender_account_id: account.account_id,
          body: body.body,
          sent_at: new Date().toISOString(),
        };
      messages = [
        ...messages.filter((m) => m.message_id !== message.message_id),
        message,
      ];
      version++;
      return { message, replayed: false };
    }
    return {
      conversation,
      version: String(version),
      messages,
      canSend: state !== "readonly",
      nextCursor: null,
    };
  },
};
createRoot(document.getElementById("root")!).render(
  <AuthPreviewContext.Provider value={{ account, api } as never}>
    <MemoryRouter
      initialEntries={[
        state === "inbox" || state === "empty" ? "/messages" : "/messages/one",
      ]}
    >
      <ConversationProvider>
        <main className="main-container">
          <p className="fine-print">
            Synthetic messaging preview · no account or database access
          </p>
          <button
            className="button secondary"
            onClick={() => {
              const sent_at = new Date().toISOString();
              messages.push({
                message_id: crypto.randomUUID(),
                conversation_id: "one",
                sender_account_id: centre ? "parent" : "owner",
                body: "Synthetic incoming message for automatic refresh verification.",
                sent_at,
              });
              conversation.updated_at = sent_at;
              version++;
            }}
          >
            Simulate incoming message
          </button>
          <Routes>
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/messages/:id" element={<MessagesPage />} />
          </Routes>
        </main>
      </ConversationProvider>
    </MemoryRouter>
  </AuthPreviewContext.Provider>,
);
