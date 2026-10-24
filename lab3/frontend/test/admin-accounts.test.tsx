import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AdminAccountsProvider } from "../src/contexts/AdminAccountsContext";
import {
  AdminAccountsPage,
  AdminAccountPage,
} from "../src/pages/AdminAccountsPage";
import { InvitationPage } from "../src/pages/InvitationPage";
import { RoleGate } from "../src/components/RoleGate";
import { ApiError } from "../src/api";
import {
  takeInvitationCallback,
  initialiseInvitationSession,
} from "../src/invitationCallback";
import type { SupabaseClient } from "@supabase/supabase-js";
const env = vi.hoisted(() => ({
  account: {
    account_id: "admin",
    display_name: "Administrator",
    role: "SYSTEM_ADMIN",
    status: "ACTIVE",
  } as {
    account_id: string;
    display_name: string;
    role: string;
    status: string;
  } | null,
  session: null as null | { user: { id: string }; access_token: string },
  api: { request: vi.fn() },
  reloadAccount: vi.fn(),
  client: {
    auth: { getSession: vi.fn(), updateUser: vi.fn(), setSession: vi.fn() },
  },
}));
vi.mock("../src/contexts/AuthContext", () => ({ useAuth: () => env }));
const row = {
  account_id: "parent",
  display_name: "Parent fixture",
  contact_email: "parent@example.test",
  role: "PARENT",
  status: "ACTIVE",
  updated_at: "2026-10-23T00:00:00.123Z",
  registrations: [],
};
const centreRow = {
  ...row,
  account_id: "centre",
  display_name: "Centre fixture",
  contact_email: "centre@example.test",
  role: "TUITION_CENTRE",
};
const invitation = {
  account_id: "invited",
  display_name: "Invited person",
  contact_email: "invited@example.test",
  role: "SYSTEM_ADMIN",
  status: "INVITED",
};
let rows = [row, centreRow];
const calls = (part: string, method?: string) =>
  env.api.request.mock.calls.filter(
    ([p, o]) =>
      String(p).includes(part) &&
      (!method || (o as RequestInit)?.method === method),
  );
beforeEach(() => {
  rows = [{ ...row }, { ...centreRow }];
  env.account = {
    account_id: "admin",
    display_name: "Administrator",
    role: "SYSTEM_ADMIN",
    status: "ACTIVE",
  };
  env.session = null;
  env.reloadAccount.mockReset().mockResolvedValue(undefined);
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  env.api.request
    .mockReset()
    .mockImplementation(async (path: string, options?: RequestInit) => {
      if (path.startsWith("/admin/accounts/options"))
        return { roles: ["PARENT", "TUITION_CENTRE"], statuses: ["ACTIVE"] };
      if (path.startsWith("/admin/accounts?")) {
        const q = new URL(path, "http://test").searchParams;
        return rows.filter(
          (a) =>
            (!q.get("role") || a.role === q.get("role")) &&
            (!q.get("status") || a.status === q.get("status")) &&
            (!q.get("keyword") || a.display_name.includes(q.get("keyword")!)),
        );
      }
      if (options?.method === "PUT") {
        const data = JSON.parse(String(options.body));
        rows = rows.map((a) =>
          a.account_id === path.split("/").at(-1) ? { ...a, ...data } : a,
        );
        return rows[0];
      }
      if (path.startsWith("/admin/accounts/"))
        return {
          account:
            rows.find((a) => a.account_id === path.split("/").at(-1)) ?? row,
          registrations: [],
          centres: [],
        };
      if (path === "/auth/invitation") return invitation;
      if (path === "/auth/accept-invitation")
        return { ...invitation, status: "ACTIVE" };
      return { ...row, status: "INVITED" };
    });
  env.client.auth.getSession.mockReset().mockImplementation(async () => ({
    data: { session: env.session },
    error: null,
  }));
  env.client.auth.updateUser
    .mockReset()
    .mockResolvedValue({ data: { user: { id: "invitee" } }, error: null });
  env.client.auth.setSession.mockReset().mockResolvedValue({ error: null });
});
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});
const mount = () =>
  render(
    <MemoryRouter initialEntries={["/admin/accounts"]}>
      <AdminAccountsProvider>
        <RoleGate roles={["SYSTEM_ADMIN"]}>
          <Routes>
            <Route path="/admin/accounts" element={<AdminAccountsPage />} />
            <Route path="/admin/accounts/:id" element={<AdminAccountPage />} />
          </Routes>
        </RoleGate>
      </AdminAccountsProvider>
    </MemoryRouter>,
  );
it("lists accounts with collection-backed filters and denies other stakeholder roles", async () => {
  const view = mount();
  await screen.findByRole("link", { name: /Parent fixture/ });
  expect(screen.getByRole("option", { name: "Tuition Centre" })).toBeTruthy();
  expect(screen.queryByRole("option", { name: "System Admin" })).toBeNull();
  fireEvent.change(screen.getByLabelText("Role"), {
    target: { value: "TUITION_CENTRE" },
  });
  await waitFor(() =>
    expect(screen.queryByRole("link", { name: /Parent fixture/ })).toBeNull(),
  );
  view.unmount();
  env.account = { ...env.account!, role: "PARENT" };
  mount();
  expect(screen.getByText(/not available for your account role/)).toBeTruthy();
});
it("omits unset account filters on initial load, keyword search and clearing", async () => {
  mount();
  await screen.findByRole("link", { name: /Parent fixture/ });
  const lastListQuery = () =>
    new URL(
      env.api.request.mock.calls
        .filter(([path]) => path.startsWith("/admin/accounts?"))
        .at(-1)![0],
      "http://test",
    ).searchParams;
  expect(lastListQuery().has("role")).toBe(false);
  expect(lastListQuery().has("status")).toBe(false);
  expect(lastListQuery().has("keyword")).toBe(false);
  fireEvent.change(screen.getByLabelText("Search name or contact email"), {
    target: { value: "Parent" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  await waitFor(() => expect(lastListQuery().get("keyword")).toBe("Parent"));
  expect(lastListQuery().has("role")).toBe(false);
  expect(lastListQuery().has("status")).toBe(false);
  await screen.findByRole("button", { name: "Clear filters" });
  fireEvent.change(screen.getByLabelText("Role"), {
    target: { value: "PARENT" },
  });
  await waitFor(() => expect(lastListQuery().get("role")).toBe("PARENT"));
  fireEvent.change(screen.getByLabelText("Status"), {
    target: { value: "ACTIVE" },
  });
  await waitFor(() => expect(lastListQuery().get("status")).toBe("ACTIVE"));
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  await waitFor(() => expect(lastListQuery().has("role")).toBe(false));
  expect(lastListQuery().has("status")).toBe(false);
  expect(lastListQuery().has("keyword")).toBe(false);
  for (const [path] of env.api.request.mock.calls) {
    if (
      !path.startsWith("/admin/accounts?") &&
      !path.startsWith("/admin/accounts/options?")
    )
      continue;
    const query = new URL(path, "http://test").searchParams;
    for (const key of ["role", "status", "keyword"]) {
      expect(query.has(key) && query.get(key) === "").toBe(false);
    }
  }
});
it("edits contact metadata, sends the observed version and cancels drafts without a write", async () => {
  mount();
  fireEvent.click(await screen.findByRole("link", { name: /Parent fixture/ }));
  await screen.findByLabelText("Display name");
  fireEvent.change(screen.getByLabelText("Display name"), {
    target: { value: "Unsent name" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Cancel edits" }));
  expect(
    (screen.getByLabelText("Display name") as HTMLInputElement).value,
  ).toBe("Parent fixture");
  expect(calls("/admin/accounts/parent", "PUT")).toHaveLength(0);
  fireEvent.change(screen.getByLabelText("Display name"), {
    target: { value: "Edited name" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save contact details" }));
  await screen.findByText("Account details saved.");
  expect(
    JSON.parse(calls("/admin/accounts/parent", "PUT")[0]![1].body),
  ).toMatchObject({
    displayName: "Edited name",
    expectedUpdatedAt: row.updated_at,
  });
  expect(screen.getByText(/does not change the Supabase sign-in/)).toBeTruthy();
});
it("requires confirmation and never sends a cancelled access action", async () => {
  mount();
  fireEvent.click(await screen.findByRole("link", { name: /Parent fixture/ }));
  await screen.findByLabelText("Display name");
  fireEvent.click(screen.getByRole("button", { name: "Remove account" }));
  const modal = screen.getByRole("dialog");
  expect(
    within(modal).getByText(/Permanently delete this application account/),
  ).toBeTruthy();
  fireEvent.click(within(modal).getByRole("button", { name: "Cancel" }));
  expect(calls("/actions", "POST")).toHaveLength(0);
});
it.each(["provider", "network"])(
  "recovers %s removal failure and explicitly retries with a new observed version",
  async (failure) => {
    let attempts = 0;
    const original = env.api.request.getMockImplementation()!;
    env.api.request.mockImplementation(async (p, o, ...rest) => {
      if (p === "/admin/accounts/parent/actions" && o?.method === "POST") {
        attempts++;
        rows = rows.map((a) =>
          a.account_id === "parent"
            ? { ...a, status: "REMOVED", updated_at: "2026-10-23T03:00:00Z" }
            : a,
        );
        if (attempts === 1 && failure === "network")
          throw new TypeError("Network disconnected");
        if (attempts === 1)
          throw new ApiError(
            503,
            "ACCOUNT_AUTH_REMOVAL_PENDING",
            "Application access is removed; Supabase deletion unconfirmed.",
          );
        rows = rows.filter((a) => a.account_id !== "parent");
        return { deleted: true, accountId: "parent" };
      }
      return original(p, o, ...rest);
    });
    mount();
    fireEvent.click(
      await screen.findByRole("link", { name: /Parent fixture/ }),
    );
    await screen.findByLabelText("Display name");
    fireEvent.click(screen.getByRole("button", { name: "Remove account" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Confirm change",
      }),
    );
    await screen.findByText(
      failure === "provider"
        ? "Application access is removed; Supabase deletion unconfirmed."
        : "Removal could not be confirmed. Refresh account details; if deletion is pending, explicitly Retry deletion.",
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Retry deletion" }),
    );
    expect(attempts).toBe(1);
    expect(
      screen.queryByText(/Account and sign-in permanently deleted/),
    ).toBeNull();
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Cancel",
      }),
    );
    expect(attempts).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Retry deletion" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Confirm change",
      }),
    );
    await screen.findByText(/Account and sign-in permanently deleted/);
    expect(attempts).toBe(2);
    expect(JSON.parse(calls("/actions", "POST")[1]![1].body)).toMatchObject({
      action: "REMOVE",
      confirmed: true,
      expectedUpdatedAt: "2026-10-23T03:00:00Z",
    });
    expect(screen.queryByLabelText("Contact email")).toBeNull();
    expect(
      screen.queryByRole("link", { name: /View account Parent fixture/ }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "Retry deletion" })).toBeNull();
  },
);
it("retains an invitation draft and explains an uncertain send without retrying it automatically", async () => {
  mount();
  await screen.findByRole("link", { name: /Parent fixture/ });
  fireEvent.click(screen.getByRole("button", { name: "Invite account" }));
  fireEvent.change(screen.getByLabelText("Display name"), {
    target: { value: "Invite fixture" },
  });
  fireEvent.change(screen.getByLabelText("Contact email"), {
    target: { value: "invite@example.test" },
  });
  const original = env.api.request.getMockImplementation()!;
  env.api.request.mockImplementation((p, o, ...rest) =>
    p === "/admin/accounts" && o?.method === "POST"
      ? Promise.reject(new Error("Network"))
      : original(p, o, ...rest),
  );
  fireEvent.click(screen.getByRole("button", { name: "Review invitation" }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Send invitation",
    }),
  );
  await screen.findByText(/Email may already have been sent/);
  expect(
    (screen.getByLabelText("Contact email") as HTMLInputElement).value,
  ).toBe("invite@example.test");
  expect(calls("/admin/accounts", "POST")).toHaveLength(1);
});
it("keeps contact drafts after a failed save and clears private views on revoked access", async () => {
  mount();
  fireEvent.click(await screen.findByRole("link", { name: /Parent fixture/ }));
  await screen.findByLabelText("Display name");
  fireEvent.change(screen.getByLabelText("Display name"), {
    target: { value: "Keep draft" },
  });
  env.api.request.mockRejectedValue(new Error("Offline"));
  fireEvent.click(screen.getByRole("button", { name: "Save contact details" }));
  await screen.findByText("Offline");
  expect(
    (screen.getByLabelText("Display name") as HTMLInputElement).value,
  ).toBe("Keep draft");
  env.api.request.mockRejectedValue(
    new ApiError(403, "ROLE_REQUIRED", "Access ended"),
  );
  fireEvent.click(screen.getByRole("button", { name: "Save contact details" }));
  await screen.findByText("Access ended");
  expect(screen.queryByLabelText("Contact email")).toBeNull();
  expect(env.reloadAccount).toHaveBeenCalled();
});
it("discards late account details after the private administrator scope changes", async () => {
  const original = env.api.request.getMockImplementation()!;
  const finishes: ((value: unknown) => void)[] = [];
  env.api.request.mockImplementation((p, ...args) =>
    p === "/admin/accounts/parent"
      ? new Promise((r) => {
          finishes.push(r);
        })
      : original(p, ...args),
  );
  const view = mount();
  fireEvent.click(await screen.findByRole("link", { name: /Parent fixture/ }));
  env.account = { ...env.account!, account_id: "another" };
  view.rerender(
    <MemoryRouter initialEntries={["/admin/accounts"]}>
      <AdminAccountsProvider>
        <Routes>
          <Route path="/admin/accounts" element={<AdminAccountsPage />} />
          <Route path="/admin/accounts/:id" element={<AdminAccountPage />} />
        </Routes>
      </AdminAccountsProvider>
    </MemoryRouter>,
  );
  await act(async () =>
    finishes[0]!({ account: row, registrations: [], centres: [] }),
  );
  expect(screen.queryByLabelText("Contact email")).toBeNull();
});
it("sets an invited password before activation and retries only activation after its failure", async () => {
  env.account = null;
  env.session = { user: { id: "invitee" }, access_token: "fixture-token" };
  let fails = true;
  const original = env.api.request.getMockImplementation()!;
  env.api.request.mockImplementation((p, ...args) =>
    p === "/auth/accept-invitation" && fails
      ? Promise.reject(new Error("Activation offline"))
      : original(p, ...args),
  );
  render(
    <MemoryRouter initialEntries={["/admin/accounts"]}>
      <InvitationPage />
    </MemoryRouter>,
  );
  await screen.findByLabelText("Choose password");
  fireEvent.change(screen.getByLabelText("Choose password"), {
    target: { value: "Strong fixture password!" },
  });
  fireEvent.change(screen.getByLabelText("Confirm password"), {
    target: { value: "Strong fixture password!" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Set password and accept invitation" }),
  );
  await screen.findByText("Activation offline");
  expect(env.client.auth.updateUser).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText("Choose password")).toBeNull();
  fails = false;
  fireEvent.click(screen.getByRole("button", { name: "Retry activation" }));
  await screen.findByText("Account ready");
  expect(env.client.auth.updateUser).toHaveBeenCalledTimes(1);
  expect(env.reloadAccount).toHaveBeenCalled();
});
it("rejects password mismatch without provider mutation or activation", async () => {
  env.account = null;
  env.session = { user: { id: "invitee" }, access_token: "fixture-token" };
  render(
    <MemoryRouter initialEntries={["/admin/accounts"]}>
      <InvitationPage />
    </MemoryRouter>,
  );
  await screen.findByLabelText("Choose password");
  fireEvent.change(screen.getByLabelText("Choose password"), {
    target: { value: "Strong password" },
  });
  fireEvent.change(screen.getByLabelText("Confirm password"), {
    target: { value: "Different password" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Set password and accept invitation" }),
  );
  expect(screen.getByText("Passwords do not match")).toBeTruthy();
  expect(env.client.auth.updateUser).not.toHaveBeenCalled();
  expect(calls("/accept-invitation", "POST")).toHaveLength(0);
});
it("strips invitation tokens before session setup and handles provider rejection safely", async () => {
  window.history.replaceState(
    null,
    "",
    "/app/invitation#access_token=fixture-secret&refresh_token=fixture-refresh&type=invite",
  );
  const callback = takeInvitationCallback();
  expect(window.location.hash).toBe("");
  expect(window.location.href).not.toContain("fixture-secret");
  env.client.auth.setSession.mockResolvedValue({
    error: new Error("PRIVATE_UPSTREAM"),
  });
  await initialiseInvitationSession(
    env.client as unknown as SupabaseClient,
    callback,
  );
  expect(window.location.search).toBe("?error=invalid");
  expect(window.location.href).not.toContain("PRIVATE_UPSTREAM");
});

it("reviews a transfer to another active centre account without changing ownership directly", async () => {
  const original = env.api.request.getMockImplementation()!;
  const profile = {
    name: "Owned centre",
    address: "Synthetic address",
    businessIdentifier: "SYNTHETIC",
    contactEmail: "centre@example.test",
  };
  const candidate = {
    ...centreRow,
    account_id: "new-owner",
    display_name: "New owner",
  };
  env.api.request.mockImplementation((path, options, ...rest) => {
    if (path === "/admin/accounts/centre")
      return Promise.resolve({
        account: centreRow,
        registrations: [],
        centres: [{ centre_id: "owned", name: "Owned centre", profile }],
      });
    if (
      String(path).startsWith("/admin/accounts?") &&
      String(path).includes("role=TUITION_CENTRE")
    )
      return Promise.resolve([centreRow, candidate]);
    return original(path, options, ...rest);
  });
  mount();
  fireEvent.click(await screen.findByRole("link", { name: /Centre fixture/ }));
  await screen.findByLabelText("Owned centre");
  fireEvent.change(screen.getByLabelText("Owned centre"), {
    target: { value: "owned" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Find active centre accounts" }),
  );
  await screen.findByRole("option", { name: /New owner/ });
  fireEvent.change(screen.getByLabelText("Proposed new owner"), {
    target: { value: "new-owner" },
  });
  fireEvent.change(screen.getByLabelText("New representative name"), {
    target: { value: "New representative" },
  });
  fireEvent.change(screen.getByLabelText("Authority evidence"), {
    target: { value: "Synthetic authority evidence" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Review transfer proposal" }),
  );
  expect(
    within(screen.getByRole("dialog")).getByText(
      /Ownership and lessons remain unchanged/,
    ),
  ).toBeTruthy();
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Submit for review",
    }),
  );
  await screen.findByText(/Transfer proposal submitted/);
  expect(
    JSON.parse(calls("ownership-transfer", "POST")[0]![1].body),
  ).toMatchObject({
    applicantId: "new-owner",
    expectedOwnerId: "centre",
    profile,
    confirmed: true,
  });
});
it("does not repeat a successful edit when the subsequent refresh fails", async () => {
  mount();
  fireEvent.click(await screen.findByRole("link", { name: /Parent fixture/ }));
  await screen.findByLabelText("Display name");
  const original = env.api.request.getMockImplementation()!;
  let saved = false;
  env.api.request.mockImplementation((p, o, ...rest) => {
    if (o?.method === "PUT") {
      saved = true;
      return Promise.resolve(row);
    }
    if (saved) throw new Error("Refresh offline");
    return original(p, o, ...rest);
  });
  fireEvent.click(screen.getByRole("button", { name: "Save contact details" }));
  await screen.findByText(/Change saved. Refresh account details/);
  expect(calls("/admin/accounts/parent", "PUT")).toHaveLength(1);
});
it("discards a pending password completion after switching invitation identity", async () => {
  env.account = null;
  env.session = { user: { id: "invitee" }, access_token: "fixture-token" };
  let finish!: (value: unknown) => void;
  env.client.auth.updateUser.mockImplementation(
    () =>
      new Promise((r) => {
        finish = r;
      }),
  );
  const view = render(
    <MemoryRouter initialEntries={["/admin/accounts"]}>
      <InvitationPage />
    </MemoryRouter>,
  );
  await screen.findByLabelText("Choose password");
  fireEvent.change(screen.getByLabelText("Choose password"), {
    target: { value: "Strong fixture password" },
  });
  fireEvent.change(screen.getByLabelText("Confirm password"), {
    target: { value: "Strong fixture password" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Set password and accept invitation" }),
  );
  await waitFor(() => expect(env.client.auth.updateUser).toHaveBeenCalled());
  env.session = { user: { id: "another" }, access_token: "another-token" };
  view.rerender(
    <MemoryRouter initialEntries={["/admin/accounts"]}>
      <InvitationPage />
    </MemoryRouter>,
  );
  await act(async () =>
    finish({ data: { user: { id: "invitee" } }, error: null }),
  );
  expect(calls("/accept-invitation", "POST")).toHaveLength(0);
  expect(
    (screen.getByLabelText("Choose password") as HTMLInputElement).value,
  ).toBe("");
});

it("disables invitations explicitly when provider configuration is unavailable", async () => {
  const original = env.api.request.getMockImplementation()!;
  env.api.request.mockImplementation((p, ...args) =>
    String(p).startsWith("/admin/accounts/options")
      ? Promise.resolve({
          roles: ["PARENT", "TUITION_CENTRE"],
          statuses: ["ACTIVE"],
          invitationsConfigured: false,
        })
      : original(p, ...args),
  );
  mount();
  await screen.findByText(/Account invitations are unavailable/);
  expect(
    (
      screen.getByRole("button", {
        name: "Invite account",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
});

it("clears erased account details when the completed deletion response is lost", async () => {
  const original = env.api.request.getMockImplementation()!;
  let erased = false;
  env.api.request.mockImplementation(async (p, o, ...rest) => {
    if (p === "/admin/accounts/parent/actions" && o?.method === "POST") {
      erased = true;
      rows = rows.filter((a) => a.account_id !== "parent");
      throw new TypeError("Connection lost after completion");
    }
    if (p === "/admin/accounts/parent" && erased)
      throw new ApiError(404, "ACCOUNT_NOT_FOUND", "Account not found");
    return original(p, o, ...rest);
  });
  mount();
  fireEvent.click(await screen.findByRole("link", { name: /Parent fixture/ }));
  await screen.findByLabelText("Display name");
  fireEvent.click(screen.getByRole("button", { name: "Remove account" }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Confirm change",
    }),
  );
  await screen.findByText(/The application account no longer exists/);
  expect(screen.queryByLabelText("Contact email")).toBeNull();
  expect(screen.queryByRole("button", { name: "Retry deletion" })).toBeNull();
  expect(calls("/actions", "POST")).toHaveLength(1);
});

it("opens a dedicated account page and preserves list filters when returning", async () => {
  mount();
  await screen.findByRole("link", { name: /Parent fixture/ });
  expect(
    screen.queryByRole("columnheader", { name: "Registrations" }),
  ).toBeNull();
  fireEvent.change(screen.getByLabelText("Role"), {
    target: { value: "PARENT" },
  });
  await waitFor(() =>
    expect(screen.getAllByRole("link", { name: /View account/ })).toHaveLength(
      1,
    ),
  );
  fireEvent.click(screen.getByRole("link", { name: /Parent fixture/ }));
  await screen.findByLabelText("Contact email");
  expect(screen.queryByRole("table")).toBeNull();
  expect(
    screen.getByRole("heading", { name: "Centre registrations" }),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("link", { name: "Back to accounts" }));
  await screen.findByRole("table");
  expect((screen.getByLabelText("Role") as HTMLSelectElement).value).toBe(
    "PARENT",
  );
});
it("loads a directly opened account page without requiring list selection", async () => {
  render(
    <MemoryRouter initialEntries={["/admin/accounts/parent"]}>
      <AdminAccountsProvider>
        <Routes>
          <Route path="/admin/accounts/:id" element={<AdminAccountPage />} />
        </Routes>
      </AdminAccountsProvider>
    </MemoryRouter>,
  );
  await screen.findByLabelText("Contact email");
  expect(screen.queryByRole("table")).toBeNull();
});
