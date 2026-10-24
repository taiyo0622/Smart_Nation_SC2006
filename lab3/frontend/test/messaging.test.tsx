import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  act,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter, Routes, Route, Link } from "react-router-dom";
import { ConversationProvider } from "../src/contexts/ConversationContext";
import { App as ProductionApp } from "../src/App";
import { MessagesPage } from "../src/pages/MessagesPage";
import { ApiError } from "../src/api";
const env = vi.hoisted(() => ({
  account: { account_id: "parent", role: "PARENT", status: "ACTIVE" },
  api: { request: vi.fn() },
}));
vi.mock("../src/contexts/AuthContext", () => ({ useAuth: () => env }));
vi.mock("../src/components/LessonCart", () => ({ LessonCart: () => null }));
vi.mock("../src/contexts/ChildContext", () => ({
  useChildren: () => ({
    selected: {
      child_id: "child",
      name: "Child",
      level: "P4",
      subjects: ["MATHEMATICS"],
    },
    children: [],
    select: vi.fn(),
  }),
}));
vi.mock("../src/components/LessonSaveButton", () => ({
  LessonSaveButton: () => null,
  LessonShortlistStatus: () => null,
}));
const msg = (id: string, body = "Hello", sender = "owner") => ({
  message_id: id,
  conversation_id: "one",
  sender_account_id: sender,
  body,
  sent_at: `2026-10-21T10:00:0${id === "old" ? "0" : "1"}.000001Z`,
});
const history = (messages = [msg("latest")], canSend = true) => ({
  conversation: {
    conversation_id: "one",
    centre_name: "Learning Centre",
    parent_name: "Parent One",
  },
  messages,
  canSend,
  nextCursor: {
    before: "2026-10-21T10:00:01.000001Z",
    beforeMessageId: "latest",
  },
});
const row = {
  conversation_id: "one",
  centre_id: "centre",
  centre_name: "Learning Centre",
  parent_name: "Parent One",
  updated_at: "2026-10-21T10:00:01Z",
  unread_count: 1,
  can_send: true,
};
beforeEach(() => {
  env.account = { account_id: "parent", role: "PARENT", status: "ACTIVE" };
  env.api.request
    .mockReset()
    .mockImplementation(async (path: string, options?: RequestInit) => {
      if (path.startsWith("/conversations?")) return [row];
      if (path.endsWith("/read")) return;
      if (options?.method === "POST" && path.endsWith("/messages"))
        return {
          message: msg(
            "sent",
            JSON.parse(options.body as string).body,
            "parent",
          ),
          replayed: false,
        };
      return history();
    });
});
afterEach(cleanup);
function App() {
  return (
    <MemoryRouter initialEntries={["/messages/one"]}>
      <ConversationProvider>
        <Link to="/messages">Inbox</Link>
        <Routes>
          <Route path="/messages" element={<MessagesPage />} />
          <Route path="/messages/:id" element={<MessagesPage />} />
        </Routes>
      </ConversationProvider>
    </MemoryRouter>
  );
}
it("loads participant history, acknowledges displayed messages and renders plain text", async () => {
  env.api.request.mockImplementation(async (path: string) =>
    path.endsWith("/read")
      ? undefined
      : path.startsWith("/conversations?")
        ? [row]
        : history([msg("latest", "<script>unsafe()</script>\nHello")]),
  );
  render(<App />);
  expect(
    await screen.findByText("<script>unsafe()</script> Hello"),
  ).toBeTruthy();
  expect(document.querySelector("script")).toBeNull();
  await waitFor(() =>
    expect(
      env.api.request.mock.calls.some(([p]) => p === "/conversations/one/read"),
    ).toBe(true),
  );
});
it("keeps an uncertain send immutable and retries with the identical key without duplicates", async () => {
  const sent: unknown[] = [];
  let fail = true;
  env.api.request.mockImplementation(
    async (path: string, options?: RequestInit) => {
      if (path.endsWith("/read")) return;
      if (path.startsWith("/conversations?")) return [row];
      if (options?.method === "POST") {
        const body = JSON.parse(options.body as string);
        sent.push(body);
        if (fail) throw new Error("Connection lost");
        return { message: msg("sent", body.body, "parent"), replayed: true };
      }
      return history();
    },
  );
  render(<App />);
  const input = await screen.findByRole("textbox", { name: "Your message" });
  fireEvent.change(input, { target: { value: "Can I ask about lessons?" } });
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
  await screen.findByText("Connection lost");
  expect((input as HTMLTextAreaElement).disabled).toBe(true);
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Retry send" }));
  await waitFor(() => expect((input as HTMLTextAreaElement).value).toBe(""));
  expect(sent).toHaveLength(2);
  expect(sent[0]).toEqual(sent[1]);
  expect(screen.getAllByText("Can I ask about lessons?")).toHaveLength(1);
});
it("retains drafts across inbox navigation and merges older cursor pages", async () => {
  env.api.request.mockImplementation(async (path: string) =>
    path.endsWith("/read")
      ? undefined
      : path.startsWith("/conversations?")
        ? [row]
        : path.includes("before=")
          ? { ...history([msg("old", "Earlier question")]), nextCursor: null }
          : history(),
  );
  render(<App />);
  const input = await screen.findByRole("textbox");
  fireEvent.change(input, { target: { value: "My draft" } });
  fireEvent.click(screen.getByRole("button", { name: "Load older messages" }));
  await screen.findByText("Earlier question");
  expect(screen.getAllByText("Hello")).toHaveLength(1);
  fireEvent.click(screen.getByRole("link", { name: "Inbox" }));
  fireEvent.click(await screen.findByRole("link", { name: /Learning Centre/ }));
  expect(
    ((await screen.findByRole("textbox")) as HTMLTextAreaElement).value,
  ).toBe("My draft");
});
it("shows authorised historical threads read-only and preserves read-acknowledgement recovery", async () => {
  let readFails = true;
  env.api.request.mockImplementation(async (path: string) => {
    if (path.endsWith("/read")) {
      if (readFails) throw new Error("Read unavailable");
      return;
    }
    return path.startsWith("/conversations?")
      ? [row]
      : history([msg("latest")], false);
  });
  render(<App />);
  await screen.findByText(/Sending is currently unavailable/);
  expect(screen.queryByRole("textbox")).toBeNull();
  await screen.findByRole("button", { name: "Retry read status" });
  readFails = false;
  fireEvent.click(screen.getByRole("button", { name: "Retry read status" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Retry read status" }),
    ).toBeNull(),
  );
});
it("discards old private history and drafts immediately on account changes", async () => {
  let resolve!: (value: unknown) => void;
  env.api.request.mockImplementation(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  const view = render(<App />);
  env.account = { account_id: "other", role: "PARENT", status: "ACTIVE" };
  env.api.request.mockImplementation(async (path: string) =>
    path.startsWith("/conversations?")
      ? [row]
      : path.endsWith("/read")
        ? undefined
        : history([msg("new", "New account content")]),
  );
  view.rerender(<App />);
  await screen.findByText("New account content");
  await act(async () =>
    resolve(history([msg("secret", "Old account secret")])),
  );
  expect(screen.queryByText("Old account secret")).toBeNull();
});
it("clears inaccessible history after approval/ownership access is revoked", async () => {
  render(<App />);
  await screen.findByText("Hello");
  env.api.request.mockRejectedValue(
    new ApiError(403, "CENTRE_NOT_APPROVED", "Inbox access unavailable"),
  );
  fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
  await screen.findByText("Inbox access unavailable");
  expect(screen.queryByText("Hello")).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("wires real participant messaging routes without the child search strip", async () => {
  render(
    <MemoryRouter initialEntries={["/messages"]}>
      <ConversationProvider>
        <ProductionApp />
      </ConversationProvider>
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { name: "Messages" });
  expect(screen.getByRole("link", { name: "Messages" })).toBeTruthy();
  expect(screen.queryByText("Searching for")).toBeNull();
});
it("shows centre inbox counterpart and centre identity independently of child preferences", async () => {
  env.account = {
    account_id: "owner",
    role: "TUITION_CENTRE",
    status: "ACTIVE",
  };
  render(<App />);
  await screen.findByRole("heading", { name: "Parent One" });
  expect(screen.getByText("Learning Centre")).toBeTruthy();
});

it("does not redirect back to a late conversation after leaving centre details", async () => {
  let resolve!: (value: unknown) => void;
  env.api.request.mockImplementation(
    async (path: string, options?: RequestInit) => {
      if (path === "/conversations" && options?.method === "POST")
        return new Promise((r) => {
          resolve = r;
        });
      if (path.startsWith("/centres/"))
        return {
          centre: {
            centre_id: "centre",
            name: "Learning Centre",
            address: "Synthetic address",
            approved: true,
            levels_offered: [],
            subjects_offered: [],
            sessions: [],
            offerings: [],
            fee_per_month: null,
            region: "CENTRAL",
          },
          snapshot: null,
          approvalLabel: "Approved",
          providerState: "AVAILABLE",
        };
      if (path.startsWith("/conversations?")) return [row];
      if (path.endsWith("/read")) return;
      return history();
    },
  );
  render(
    <MemoryRouter initialEntries={["/centres/centre"]}>
      <ConversationProvider>
        <ProductionApp />
      </ConversationProvider>
    </MemoryRouter>,
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Message centre" }),
  );
  fireEvent.click(screen.getByRole("link", { name: "Messages" }));
  await screen.findByRole("heading", { name: "Messages" });
  await act(async () => resolve({ conversation_id: "one" }));
  expect(screen.getByRole("heading", { name: "Messages" })).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
});
it("acknowledges a newly displayed message after an earlier acknowledgement finishes", async () => {
  let finish!: () => void;
  let refreshed = false;
  const read: string[] = [];
  env.api.request.mockImplementation(
    async (path: string, options?: RequestInit) => {
      if (path.endsWith("/read")) {
        read.push(JSON.parse(options!.body as string).throughMessageId);
        if (read.length === 1)
          await new Promise<void>((resolve) => {
            finish = resolve;
          });
        return;
      }
      if (path.startsWith("/conversations?")) return [row];
      return history(
        refreshed
          ? [msg("latest"), msg("next", "New incoming message")]
          : [msg("latest")],
      );
    },
  );
  render(<App />);
  await screen.findByText("Hello");
  await waitFor(() => expect(read).toEqual(["latest"]));
  refreshed = true;
  fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
  await screen.findByText("New incoming message");
  await act(async () => finish());
  await waitFor(() => expect(read).toEqual(["latest", "next"]));
});
it("shows access loss during read acknowledgement and clears private thread content", async () => {
  env.api.request.mockImplementation(async (path: string) => {
    if (path.endsWith("/read"))
      throw new ApiError(403, "CENTRE_NOT_APPROVED", "Thread access ended");
    if (path.startsWith("/conversations?")) return [row];
    return history();
  });
  render(<App />);
  await screen.findByText("Thread access ended");
  expect(screen.queryByText("Hello")).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("labels anonymised senders without showing a composer for a deleted Parent", async () => {
  env.account = {
    account_id: "owner",
    role: "TUITION_CENTRE",
    status: "ACTIVE",
  };
  const deleted = {
    ...history(),
    conversation: {
      conversation_id: "one",
      centre_name: "Learning Centre",
      parent_name: "Deleted parent",
    },
    messages: [{ ...msg("latest"), sender_account_id: null }],
    canSend: false,
  };
  env.api.request.mockImplementation(async (p: string) =>
    p.startsWith("/conversations?")
      ? [{ ...row, parent_name: "Deleted parent", can_send: false }]
      : p.endsWith("/read")
        ? undefined
        : deleted,
  );
  render(<App />);
  await screen.findByText("Deleted account");
  expect(screen.getByRole("heading", { name: "Deleted parent" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Send message" })).toBeNull();
});
