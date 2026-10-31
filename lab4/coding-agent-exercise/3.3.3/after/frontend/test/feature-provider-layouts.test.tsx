import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { AdminAccountsLayout } from "../src/layouts/AdminAccountsLayout";
import { WorkspaceLayout } from "../src/layouts/WorkspaceLayout";
import { useAdminAccounts } from "../src/contexts/AdminAccountsContext";
import { useCentres } from "../src/contexts/CentreContext";

const env = vi.hoisted(() => ({
  account: { account_id: "admin", role: "SYSTEM_ADMIN", status: "ACTIVE" } as {
    account_id: string;
    role: string;
    status: string;
  } | null,
  loading: false,
  error: "",
  reloadAccount: vi.fn(),
  api: { request: vi.fn() },
}));
vi.mock("../src/contexts/AuthContext", () => ({ useAuth: () => env }));

beforeEach(() => {
  env.account = { account_id: "admin", role: "SYSTEM_ADMIN", status: "ACTIVE" };
  env.api.request.mockReset().mockResolvedValue([]);
});
afterEach(cleanup);

function AccountProbe() {
  const s = useAdminAccounts();
  return (
    <>
      <h1>Accounts feature</h1>
      <input
        aria-label="Account keyword"
        value={s.keyword}
        onChange={(e) => s.setKeyword(e.target.value)}
      />
    </>
  );
}
function WorkspaceProbe() {
  const s = useCentres();
  return (
    <>
      <h1>Workspace feature</h1>
      <output aria-label="Workspace loading">
        {s.loading ? "loading" : "ready"}
      </output>
      <input
        aria-label="Representative"
        value={s.representative}
        onChange={(e) => s.setRepresentative(e.target.value)}
      />
    </>
  );
}
function mount(path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <nav>
        <Link to="/">Browse</Link>
        <Link to="/admin/accounts">Accounts</Link>
        <Link to="/admin/accounts/example">Account details</Link>
        <Link to="/workspace">Workspace</Link>
        <Link to="/workspace/edit">Workspace editor</Link>
      </nav>
      <Routes>
        <Route path="/" element={<h1>Public browse</h1>} />
        <Route element={<AdminAccountsLayout />}>
          <Route path="/admin/accounts" element={<AccountProbe />} />
          <Route path="/admin/accounts/:id" element={<AccountProbe />} />
        </Route>
        <Route element={<WorkspaceLayout />}>
          <Route path="/workspace/*" element={<WorkspaceProbe />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

it("retains account filters between list and detail, then releases them on feature exit", () => {
  mount();
  expect(env.api.request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("link", { name: "Accounts" }));
  fireEvent.change(screen.getByLabelText("Account keyword"), {
    target: { value: "synthetic" },
  });
  fireEvent.click(screen.getByRole("link", { name: "Account details" }));
  expect(
    (screen.getByLabelText("Account keyword") as HTMLInputElement).value,
  ).toBe("synthetic");
  fireEvent.click(screen.getByRole("link", { name: "Browse" }));
  expect(screen.queryByLabelText("Account keyword")).toBeNull();
  fireEvent.click(screen.getByRole("link", { name: "Accounts" }));
  expect(
    (screen.getByLabelText("Account keyword") as HTMLInputElement).value,
  ).toBe("");
});

it("mounts workspace on entry, preserves drafts within its routes and starts fresh after exit", async () => {
  mount();
  expect(env.api.request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("link", { name: "Workspace" }));
  await waitFor(() =>
    expect(screen.getByLabelText("Workspace loading").textContent).toBe(
      "ready",
    ),
  );
  expect(env.api.request).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText("Representative"), {
    target: { value: "Synthetic representative" },
  });
  fireEvent.click(screen.getByRole("link", { name: "Workspace editor" }));
  expect(
    (screen.getByLabelText("Representative") as HTMLInputElement).value,
  ).toBe("Synthetic representative");
  expect(env.api.request).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("link", { name: "Browse" }));
  fireEvent.click(screen.getByRole("link", { name: "Workspace" }));
  await waitFor(() =>
    expect(screen.getByLabelText("Workspace loading").textContent).toBe(
      "ready",
    ),
  );
  expect(
    (screen.getByLabelText("Representative") as HTMLInputElement).value,
  ).toBe("");
  expect(env.api.request).toHaveBeenCalledTimes(2);
});

for (const denied of ["guest", "parent", "suspended admin"]) {
  it(`does not mount protected feature consumers or fetch workspace data for ${denied}`, () => {
    if (denied === "guest") env.account = null;
    else if (denied === "parent") env.account!.role = "PARENT";
    else env.account!.status = "SUSPENDED";
    mount("/admin/accounts");
    expect(
      screen.queryByRole("heading", { name: "Accounts feature" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "Workspace" }));
    expect(
      screen.queryByRole("heading", { name: "Workspace feature" }),
    ).toBeNull();
    expect(env.api.request).not.toHaveBeenCalled();
  });
}

it("permits an active centre account in workspace while keeping account administration unavailable", async () => {
  env.account = {
    account_id: "centre",
    role: "TUITION_CENTRE",
    status: "ACTIVE",
  };
  env.api.request.mockResolvedValue({ centres: [], registrations: [] });
  mount("/admin/accounts");
  expect(
    screen.queryByRole("heading", { name: "Accounts feature" }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("link", { name: "Workspace" }));
  await waitFor(() =>
    expect(screen.getByLabelText("Workspace loading").textContent).toBe(
      "ready",
    ),
  );
  expect(env.api.request).toHaveBeenCalledWith("/workspace", {}, true);
});
