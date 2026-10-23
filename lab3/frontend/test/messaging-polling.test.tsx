import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, Link } from "react-router-dom";
import { ConversationProvider } from "../src/contexts/ConversationContext";
import { MessagesPage } from "../src/pages/MessagesPage";
import { startVisiblePolling } from "../src/visiblePolling";
import { ApiError } from "../src/api";
const env = vi.hoisted(() => ({
  account: { account_id: "parent", role: "PARENT", status: "ACTIVE" },
  api: { request: vi.fn() },
}));
vi.mock("../src/contexts/AuthContext", () => ({ useAuth: () => env }));
let visibility: DocumentVisibilityState;
const message = (id: string, second: number) => ({
  message_id: id,
  conversation_id: "one",
  sender_account_id: "owner",
  body: id,
  sent_at: `2026-10-23T08:00:${String(second).padStart(2, "0")}.000001Z`,
});
const conversation = {
  conversation_id: "one",
  centre_id: "centre",
  centre_name: "Centre",
  parent_name: "Parent",
  updated_at: "2026-10-23T08:00:00.000001Z",
  can_send: true,
  unread_count: 0,
};
const initial = {
  conversation,
  version: "v1",
  canSend: true,
  messages: [message("initial", 1)],
  nextCursor: {
    before: message("initial", 1).sent_at,
    beforeMessageId: "initial",
  },
};
const tick = async (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const show = async (value: DocumentVisibilityState) =>
  act(async () => {
    visibility = value;
    document.dispatchEvent(new Event("visibilitychange"));
  });
beforeEach(() => {
  vi.useFakeTimers();
  visibility = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(
    () => visibility,
  );
  env.account = { account_id: "parent", role: "PARENT", status: "ACTIVE" };
  env.api.request.mockReset().mockImplementation(async (path: string) => {
    if (path.endsWith("/changes")) return { version: "v1" };
    if (path.startsWith("/conversations?")) return [conversation];
    if (path.endsWith("/read")) return;
    return initial;
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
async function mount(path = "/messages/one") {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(
      <MemoryRouter initialEntries={[path]}>
        <ConversationProvider>
          <Link to="/outside">Outside</Link>
          <Routes>
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/messages/:id" element={<MessagesPage />} />
            <Route path="/outside" element={<p>Outside page</p>} />
          </Routes>
        </ConversationProvider>
      </MemoryRouter>,
    );
  });
  return view;
}
const calls = (part: string) =>
  env.api.request.mock.calls.filter(([path]) => path.includes(part));
it("checks a visible thread every five seconds without reloading unchanged history", async () => {
  await mount();
  const historyCount = calls("/messages?").length,
    inboxCount = calls("/conversations?").length;
  await tick(4999);
  expect(calls("/changes")).toHaveLength(0);
  await tick(1);
  await tick(5000);
  expect(calls("/changes")).toHaveLength(2);
  expect(calls("/messages?")).toHaveLength(historyCount);
  expect(calls("/conversations?")).toHaveLength(inboxCount);
});
it("polls inbox at fifteen seconds, and only reconciles it when its metadata changes", async () => {
  await mount("/messages");
  await tick(14999);
  expect(calls("/changes")).toHaveLength(0);
  await tick(1);
  expect(calls("/conversations?")).toHaveLength(2);
  await tick(15000);
  expect(calls("/conversations?")).toHaveLength(2);
});
it("pauses in hidden tabs, checks immediately on return and stops outside Messages", async () => {
  await mount();
  await show("hidden");
  await tick(30000);
  expect(calls("/changes")).toHaveLength(0);
  await show("visible");
  expect(calls("/changes")).toHaveLength(1);
  await act(async () =>
    fireEvent.click(screen.getByRole("link", { name: "Outside" })),
  );
  await tick(30000);
  expect(calls("/changes")).toHaveLength(1);
});
it("appends multi-page updates while preserving earlier pages and the composer draft", async () => {
  let changed = false;
  env.api.request.mockImplementation(async (path: string) => {
    if (path.endsWith("/changes")) return { version: changed ? "v2" : "v1" };
    if (path.endsWith("/read")) return;
    if (path.startsWith("/conversations?")) return [conversation];
    if (path.includes("/updates?"))
      return {
        conversation,
        canSend: true,
        version: "v2",
        messages: path.includes("afterMessageId=second")
          ? [message("third", 3)]
          : [message("second", 2)],
        nextAfter: path.includes("afterMessageId=second")
          ? null
          : { after: message("second", 2).sent_at, afterMessageId: "second" },
      };
    return path.includes("before=")
      ? { ...initial, messages: [message("older", 0)], nextCursor: null }
      : initial;
  });
  await mount();
  await act(async () =>
    fireEvent.click(
      screen.getByRole("button", { name: "Load older messages" }),
    ),
  );
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "My unsent draft" },
  });
  changed = true;
  await tick(5000);
  expect(screen.getByText("older")).toBeTruthy();
  expect(screen.getByText("third")).toBeTruthy();
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(
    "My unsent draft",
  );
  expect(
    screen.queryByRole("button", { name: "Load older messages" }),
  ).toBeNull();
  await tick(5000);
  expect(calls("/updates?")).toHaveLength(2);
});
it("discards a pending background response after leaving the thread", async () => {
  let resolve!: (x: unknown) => void;
  env.api.request.mockImplementation(async (path: string) =>
    path.endsWith("/changes")
      ? new Promise((r) => {
          resolve = r;
        })
      : path.endsWith("/read")
        ? undefined
        : path.startsWith("/conversations?")
          ? [conversation]
          : initial,
  );
  await mount();
  await tick(5000);
  const request = calls("/changes")[0]!;
  await act(async () =>
    fireEvent.click(screen.getByRole("link", { name: "Outside" })),
  );
  expect((request[1] as RequestInit).signal?.aborted).toBe(true);
  await act(async () => resolve({ version: "v2" }));
  expect(calls("/updates?")).toHaveLength(0);
});
it("keeps drafts on update failure, backs off, and recovers quietly", async () => {
  let fails = true;
  env.api.request.mockImplementation(async (path: string) => {
    if (path.endsWith("/changes")) {
      if (fails) throw new Error("Network failed");
      return { version: "v1" };
    }
    return path.endsWith("/read")
      ? undefined
      : path.startsWith("/conversations?")
        ? [conversation]
        : initial;
  });
  await mount();
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Retain me" },
  });
  await tick(5000);
  expect(screen.getByText(/Automatic updates unavailable/)).toBeTruthy();
  await tick(9999);
  expect(calls("/changes")).toHaveLength(1);
  fails = false;
  await tick(1);
  expect(screen.queryByText(/Automatic updates unavailable/)).toBeNull();
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(
    "Retain me",
  );
});
it("clears revoked thread access during a change check", async () => {
  await mount();
  env.api.request.mockRejectedValue(
    new ApiError(403, "CENTRE_NOT_APPROVED", "Access ended"),
  );
  await tick(5000);
  expect(screen.queryByText("initial")).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.getByText("Access ended")).toBeTruthy();
});
it("never overlaps cycles and aborts an in-flight check when hidden", async () => {
  let finish!: () => void;
  const task = vi.fn(async (signal: AbortSignal) => {
    await new Promise<void>((r) => {
      finish = r;
    });
    expect(signal.aborted).toBe(true);
  });
  const stop = startVisiblePolling(task, 5000);
  await tick(5000);
  await tick(20000);
  expect(task).toHaveBeenCalledTimes(1);
  await show("hidden");
  await act(async () => finish());
  await tick(30000);
  expect(task).toHaveBeenCalledTimes(1);
  stop();
});

it("does not skip an incoming message between the last snapshot and an own send", async () => {
  let sent = false;
  env.api.request.mockImplementation(
    async (path: string, options?: RequestInit) => {
      if (path.endsWith("/changes")) return { version: sent ? "v2" : "v1" };
      if (path.endsWith("/read")) return;
      if (path.startsWith("/conversations?")) return [conversation];
      if (options?.method === "POST") {
        sent = true;
        return {
          message: { ...message("own", 3), sender_account_id: "parent" },
          replayed: false,
        };
      }
      if (path.includes("/updates?"))
        return {
          conversation,
          version: "v2",
          canSend: true,
          messages: [
            message("incoming", 2),
            { ...message("own", 3), sender_account_id: "parent" },
          ],
          nextAfter: null,
        };
      return initial;
    },
  );
  await mount();
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Send this" },
  });
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Send message" })),
  );
  await tick(5000);
  expect(calls("/updates?")[0]![0]).toContain("afterMessageId=initial");
  expect(screen.getByText("incoming")).toBeTruthy();
  expect(screen.getAllByText("own")).toHaveLength(1);
});
it("does not mark new activity as caught up when loading an older page", async () => {
  env.api.request.mockImplementation(async (path: string) => {
    if (path.endsWith("/changes")) return { version: "v2" };
    if (path.endsWith("/read")) return;
    if (path.startsWith("/conversations?")) return [conversation];
    if (path.includes("/updates?"))
      return {
        conversation,
        version: "v2",
        canSend: true,
        messages: [message("incoming", 2)],
        nextAfter: null,
      };
    return path.includes("before=")
      ? {
          ...initial,
          version: "v2",
          messages: [message("older", 0)],
          nextCursor: null,
        }
      : initial;
  });
  await mount();
  await act(async () =>
    fireEvent.click(
      screen.getByRole("button", { name: "Load older messages" }),
    ),
  );
  await tick(5000);
  expect(screen.getByText("incoming")).toBeTruthy();
  expect(screen.getByText("older")).toBeTruthy();
});
it("caps repeated failure backoff at one minute", async () => {
  const task = vi.fn(async () => {
    throw new Error("offline");
  });
  const stop = startVisiblePolling(task, 5000);
  await tick(5000);
  await tick(10000);
  await tick(20000);
  await tick(40000);
  expect(task).toHaveBeenCalledTimes(4);
  await tick(59999);
  expect(task).toHaveBeenCalledTimes(4);
  await tick(1);
  expect(task).toHaveBeenCalledTimes(5);
  await tick(60000);
  expect(task).toHaveBeenCalledTimes(6);
  stop();
});

it("aborts old-account polling and discards its response after an account switch", async () => {
  let resolve!: (x: unknown) => void;
  env.api.request.mockImplementation(async (path: string) => {
    if (path.endsWith("/changes"))
      return new Promise((r) => {
        resolve = r;
      });
    if (path.endsWith("/read")) return;
    if (path.startsWith("/conversations?")) return [conversation];
    return initial;
  });
  const view = await mount();
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Private draft" },
  });
  await tick(5000);
  const request = calls("/changes")[0]!;
  env.account = { account_id: "another", role: "PARENT", status: "ACTIVE" };
  env.api.request.mockImplementation(async (path: string) =>
    path.endsWith("/read")
      ? undefined
      : path.startsWith("/conversations?")
        ? []
        : { ...initial, messages: [message("new-account", 1)] },
  );
  await act(async () =>
    view.rerender(
      <MemoryRouter initialEntries={["/messages/one"]}>
        <ConversationProvider>
          <Routes>
            <Route path="/messages/:id" element={<MessagesPage />} />
          </Routes>
        </ConversationProvider>
      </MemoryRouter>,
    ),
  );
  expect((request[1] as RequestInit).signal?.aborted).toBe(true);
  await act(async () => resolve({ version: "v2" }));
  expect(screen.queryByText("initial")).toBeNull();
  expect(screen.getByText("new-account")).toBeTruthy();
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("");
  expect(calls("/updates?")).toHaveLength(0);
});

it("bounds a long catch-up and resumes from the sequential cursor next cycle", async () => {
  env.api.request.mockImplementation(async (path: string) => {
    if (path.endsWith("/changes")) return { version: "v2" };
    if (path.endsWith("/read")) return;
    if (path.startsWith("/conversations?")) return [conversation];
    if (path.includes("/updates?")) {
      const previous = new URL(path, "http://test").searchParams.get(
        "afterMessageId",
      );
      const index =
        previous === "initial"
          ? 2
          : Number(previous!.replace("catchup-", "")) + 1;
      const next = message(`catchup-${index}`, index);
      return {
        conversation,
        version: "v2",
        canSend: true,
        messages: [next],
        nextAfter:
          index < 13
            ? { after: next.sent_at, afterMessageId: next.message_id }
            : null,
      };
    }
    return initial;
  });
  await mount();
  await tick(5000);
  expect(calls("/updates?")).toHaveLength(10);
  expect(screen.getByText("catchup-11")).toBeTruthy();
  expect(screen.queryByText("catchup-13")).toBeNull();
  await tick(5000);
  expect(calls("/updates?")).toHaveLength(12);
  expect(screen.getByText("catchup-13")).toBeTruthy();
  await tick(5000);
  expect(calls("/updates?")).toHaveLength(12);
});
