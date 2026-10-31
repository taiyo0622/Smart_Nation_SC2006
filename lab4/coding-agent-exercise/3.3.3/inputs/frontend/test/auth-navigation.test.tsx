import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  MemoryRouter,
  Link,
  Routes,
  Route,
  useLocation,
} from "react-router-dom";
import {
  AuthNavigationProvider,
  useAuthNavigation,
} from "../src/contexts/AuthNavigationContext";
import {
  AuthContinuation,
  LoginLink,
} from "../src/components/AuthContinuation";
import { RoleGate } from "../src/components/RoleGate";
import { AuthPage } from "../src/pages/AuthPage";
import {
  AUTH_RETURN_KEY,
  RETURN_LIFETIME,
  validDestination,
  validIntent,
  loginDestination,
} from "../src/authDestination";
import type { Account } from "../src/types";
import { App } from "../src/App";

const env = vi.hoisted(() => ({
  account: null as Account | null,
  loading: false,
  session: null,
  needsRegistration: false,
  error: "",
  logoutEpoch: 0,
  api: { request: vi.fn() },
  client: { auth: { signInWithPassword: vi.fn(), signUp: vi.fn() } },
  reloadAccount: vi.fn(),
  logout: vi.fn(),
  selected: null as { child_id: string } | null,
  preferences: {
    loaded: false,
    error: "",
    preferenceAction: "required" as string | null,
  },
}));
vi.mock("../src/contexts/AuthContext", () => ({ useAuth: () => env }));
vi.mock("../src/contexts/ChildContext", () => ({
  useChildren: () => ({
    selected: env.selected,
    children: [],
    select: vi.fn(),
  }),
}));
vi.mock("../src/contexts/PreferenceContext", () => ({
  usePreferences: () => env.preferences,
}));
vi.mock("../src/components/LessonCart", () => ({ LessonCart: () => null }));
vi.mock("../src/pages/BrowsePage", () => ({
  BrowsePage: () => <h1>Public browse</h1>,
}));
vi.mock("../src/pages/ChildrenPage", () => ({
  ChildrenPage: () => <h1>Children screen</h1>,
}));
const parent = {
  account_id: "parent",
  role: "PARENT",
  status: "ACTIVE",
  display_name: "Parent",
} as Account;
function Probe() {
  const n = useAuthNavigation(),
    l = useLocation();
  return (
    <>
      <output aria-label="Path">
        {l.pathname}
        {l.search}
      </output>
      <output aria-label="Intent">{n?.intent?.path ?? "none"}</output>
      <Link to="/">Browse away</Link>
    </>
  );
}
function KeyedShell() {
  const n = useAuthNavigation();
  return <App key={`${env.account?.account_id}:${n?.signingOut}`} />;
}
function Harness({
  path = "/shortlist",
  shell = false,
}: {
  path?: string;
  shell?: boolean;
}) {
  return (
    <MemoryRouter initialEntries={[path]}>
      <AuthNavigationProvider>
        <Probe />
        {shell ? (
          <KeyedShell />
        ) : (
          <>
            <AuthContinuation />
            <Routes>
              <Route path="/auth" element={<AuthPage />} />
              <Route
                path="/shortlist"
                element={
                  <RoleGate roles={["PARENT"]}>
                    <h1>Saved lessons</h1>
                  </RoleGate>
                }
              />
              <Route
                path="/results"
                element={
                  <RoleGate roles={["PARENT"]}>
                    <h1>Results screen</h1>
                  </RoleGate>
                }
              />
              <Route path="/children" element={<h1>Child setup</h1>} />
              <Route path="/preferences" element={<h1>Preference setup</h1>} />
              <Route
                path="/centres/a"
                element={<LoginLink role="PARENT">Save lesson login</LoginLink>}
              />
              <Route path="*" element={<h1>Destination screen</h1>} />
            </Routes>
          </>
        )}
      </AuthNavigationProvider>
    </MemoryRouter>
  );
}
beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  Object.assign(env, {
    account: null,
    loading: false,
    needsRegistration: false,
    error: "",
    logoutEpoch: 0,
    selected: null,
  });
  env.preferences = { loaded: false, error: "", preferenceAction: "required" };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it.each([
  "https://evil.test",
  "//evil.test",
  "/\\evil",
  "/auth",
  "/invitation",
  "/app/results",
  "/unknown",
  "/results?next=https://evil",
  "/results#x",
  "/centres/%2fsecret",
  "/centres/../auth",
  "/messages/a?token=secret",
])("rejects unsafe or unknown target %s", (path) =>
  expect(validDestination(path)).toBeNull(),
);
it("accepts only known routes and the narrowly validated workspace centre selector", () => {
  expect(
    validDestination(
      "/workspace/centres/details?centre=123e4567-e89b-12d3-a456-426614174000",
    ),
  ).toBeTruthy();
  expect(
    validDestination("/workspace/lessons?centre=foreign&returnTo=x"),
  ).toBeNull();
  expect(validDestination("/admin/accounts/owner")).toBeTruthy();
  expect(
    validIntent({
      path: "/results",
      role: null,
      createdAt: Date.now() - RETURN_LIFETIME,
      identity: null,
    }),
  ).toBeNull();
  expect(
    validIntent({
      path: "/results",
      role: null,
      createdAt: Date.now() + 10000,
      identity: null,
    }),
  ).toBeNull();
});
it("returns a guest to Shortlist after login without requiring children or preferences", async () => {
  const view = render(<Harness />);
  fireEvent.click(screen.getByRole("link", { name: "Log in or register" }));
  await screen.findByRole("heading", { name: "Welcome back" });
  expect(screen.getByLabelText("Intent").textContent).toBe("/shortlist");
  env.account = parent;
  view.rerender(<Harness />);
  await screen.findByRole("heading", { name: "Saved lessons" });
  await waitFor(() =>
    expect(screen.getByLabelText("Intent").textContent).toBe("none"),
  );
  expect(env.api.request).not.toHaveBeenCalled();
});
it("persists destination through profile completion and reload, without storing credentials or mutation bodies", async () => {
  env.needsRegistration = true;
  const path = loginDestination("/centres/a", "PARENT");
  const view = render(<Harness path={path} />);
  await screen.findByRole("heading", { name: "Complete your profile" });
  const stored = JSON.parse(sessionStorage.getItem(AUTH_RETURN_KEY)!);
  expect(Object.keys(stored).sort()).toEqual([
    "createdAt",
    "identity",
    "path",
    "role",
  ]);
  view.unmount();
  env.needsRegistration = false;
  env.account = parent;
  render(<Harness path="/auth" />);
  await waitFor(() =>
    expect(screen.getByLabelText("Path").textContent).toBe("/centres/a"),
  );
  expect(env.api.request).not.toHaveBeenCalled();
});
it("denies a wrong-role or inactive account and does not follow the requested destination", async () => {
  env.account = { ...parent, role: "TUITION_CENTRE" };
  const view = render(<Harness path={loginDestination("/shortlist")} />);
  await screen.findByText(
    "Your current account cannot access that destination.",
  );
  expect(screen.getByLabelText("Path").textContent).toContain("/auth");
  env.account = { ...parent, status: "SUSPENDED" };
  view.rerender(<Harness path="/auth" />);
  expect(
    screen.getByText("Your current account cannot access that destination."),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("link", { name: "Continue browsing" }));
  await waitFor(() =>
    expect(sessionStorage.getItem(AUTH_RETURN_KEY)).toBeNull(),
  );
});
it("rejects hostile direct login return parameters with clear recovery", async () => {
  env.account = parent;
  render(<Harness path="/auth?returnTo=%252f%252fevil.test" />);
  await screen.findByText(/That return destination is unavailable/);
  expect(screen.getByLabelText("Path").textContent).toContain("/auth");
});
it("preserves Results intent through explicit child and preference setup, then consumes it", async () => {
  env.account = parent;
  const view = render(<Harness path={loginDestination("/results")} />);
  await screen.findByText(
    "Add or select a child to continue to your requested screen.",
  );
  fireEvent.click(screen.getByRole("link", { name: "Continue with a child" }));
  await screen.findByRole("heading", { name: "Child setup" });
  env.selected = { child_id: "child" };
  view.rerender(<Harness />);
  fireEvent.click(
    screen.getByRole("link", { name: "Continue to preferences" }),
  );
  await screen.findByRole("heading", { name: "Preference setup" });
  expect(
    screen
      .getByRole("button", { name: "Complete setup to continue" })
      .hasAttribute("disabled"),
  ).toBe(true);
  env.preferences = { loaded: true, error: "", preferenceAction: null };
  view.rerender(<Harness />);
  fireEvent.click(screen.getByRole("link", { name: "Continue to Results" }));
  await waitFor(() =>
    expect(screen.getByLabelText("Intent").textContent).toBe("none"),
  );
  expect(env.api.request).not.toHaveBeenCalled();
});
it("retains setup intent during preference failure and abandons it when browsing away", async () => {
  env.account = parent;
  env.selected = { child_id: "child" };
  env.preferences = { loaded: false, error: "Offline", preferenceAction: null };
  render(<Harness path={loginDestination("/results")} />);
  await screen.findByText(
    "Save valid preferences for this child to continue to Results.",
  );
  fireEvent.click(screen.getByRole("link", { name: "Cancel and browse" }));
  await waitFor(() =>
    expect(sessionStorage.getItem(AUTH_RETURN_KEY)).toBeNull(),
  );
});
it("binds pending intent to an identity and clears it on an account switch", async () => {
  env.account = parent;
  const view = render(<Harness path={loginDestination("/results")} />);
  await screen.findByText(/Add or select a child to continue/);
  expect(JSON.parse(sessionStorage.getItem(AUTH_RETURN_KEY)!).identity).toBe(
    "parent",
  );
  env.account = { ...parent, account_id: "other" };
  view.rerender(<Harness />);
  await waitFor(() =>
    expect(sessionStorage.getItem(AUTH_RETURN_KEY)).toBeNull(),
  );
  expect(screen.getByLabelText("Intent").textContent).toBe("none");
});
it("clears explicit logout intent and reaches public browsing even when server revocation fails", async () => {
  env.account = parent;
  env.logout.mockImplementation(async () => {
    env.account = null;
    env.logoutEpoch++;
    throw new Error("Server unavailable");
  });
  render(<Harness path="/children" shell />);
  fireEvent.click(screen.getByRole("button", { name: "Log out" }));
  await screen.findByRole("heading", { name: "Public browse" });
  expect(screen.getByText(/Local sign-out is complete/)).toBeTruthy();
  expect(screen.getByLabelText("Path").textContent).toBe("/");
});
it("uses existing role landings when no destination was requested", async () => {
  env.account = parent;
  render(<Harness path="/auth" />);
  await screen.findByRole("heading", { name: "Child setup" });
});
it.each(["TUITION_CENTRE", "SYSTEM_ADMIN"] as const)(
  "resumes an allowed %s destination",
  async (role) => {
    env.account = { ...parent, role };
    const target =
      role === "SYSTEM_ADMIN" ? "/admin/accounts/other" : "/workspace/centres";
    render(<Harness path={loginDestination(target)} />);
    await waitFor(() =>
      expect(screen.getByLabelText("Path").textContent).toBe(target),
    );
    expect(screen.getByLabelText("Intent").textContent).toBe("none");
  },
);
it("requires a Parent for centre-action login and never replays the requested save", async () => {
  const view = render(<Harness path="/centres/a" />);
  fireEvent.click(screen.getByRole("link", { name: "Save lesson login" }));
  await screen.findByRole("heading", { name: "Welcome back" });
  env.account = { ...parent, role: "TUITION_CENTRE" };
  view.rerender(<Harness />);
  await screen.findByText(
    "Your current account cannot access that destination.",
  );
  expect(env.api.request).not.toHaveBeenCalled();
});
it("rejects duplicate return parameters", async () => {
  env.account = parent;
  render(<Harness path="/auth?returnTo=%2Fresults&returnTo=%2Fchildren" />);
  await screen.findByText(/That return destination is unavailable/);
});
it("keeps a valid in-memory destination if session storage is blocked", async () => {
  const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("Blocked");
  });
  const view = render(<Harness path={loginDestination("/shortlist")} />);
  await screen.findByRole("heading", { name: "Welcome back" });
  env.account = parent;
  view.rerender(<Harness />);
  await screen.findByRole("heading", { name: "Saved lessons" });
  spy.mockRestore();
});
it("does not resume through an unresolved account or temporary account error", async () => {
  env.account = parent;
  env.loading = true;
  const view = render(<Harness path={loginDestination("/shortlist")} />);
  expect(screen.getByLabelText("Path").textContent).toContain("/auth");
  env.loading = false;
  env.error = "Temporary account failure";
  view.rerender(<Harness />);
  expect(screen.getByLabelText("Path").textContent).toContain("/auth");
  env.error = "";
  view.rerender(<Harness />);
  await screen.findByRole("heading", { name: "Saved lessons" });
});
it("replaces the route with Browse on successful explicit logout", async () => {
  env.account = parent;
  env.logout.mockImplementation(async () => {
    env.account = null;
    env.logoutEpoch++;
  });
  render(<Harness path="/children" shell />);
  fireEvent.click(screen.getByRole("button", { name: "Log out" }));
  await screen.findByRole("heading", { name: "Public browse" });
  expect(screen.queryByText(/could not be confirmed/)).toBeNull();
});
it("keeps Results continuation blocked while preferences have unsaved edits", async () => {
  env.account = parent;
  env.selected = { child_id: "child" };
  env.preferences = { loaded: true, error: "", preferenceAction: null };
  Object.assign(env.preferences, { dirty: true });
  sessionStorage.setItem(
    AUTH_RETURN_KEY,
    JSON.stringify({
      path: "/results",
      role: null,
      createdAt: Date.now(),
      identity: "parent",
    }),
  );
  const view = render(<Harness path="/preferences" />);
  expect(
    screen
      .getByRole("button", { name: "Complete setup to continue" })
      .hasAttribute("disabled"),
  ).toBe(true);
  Object.assign(env.preferences, { dirty: false });
  view.rerender(<Harness />);
  expect(
    screen.getByRole("link", { name: "Continue to Results" }),
  ).toBeTruthy();
});

it("expires retained intent after thirty minutes with recovery guidance", () => {
  vi.useFakeTimers();
  render(<Harness path={loginDestination("/shortlist")} />);
  act(() => {
    vi.advanceTimersByTime(RETURN_LIFETIME + 1);
  });
  expect(screen.getByText(/Your return destination expired/)).toBeTruthy();
  expect(sessionStorage.getItem(AUTH_RETURN_KEY)).toBeNull();
});
