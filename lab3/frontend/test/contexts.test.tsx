import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthError } from "@supabase/supabase-js";
import { useState } from "react";
import type {
  AuthChangeEvent,
  Session,
  SupabaseClient,
} from "@supabase/supabase-js";
import { AuthProvider, useAuth } from "../src/contexts/AuthContext";
import { ChildProvider, useChildren } from "../src/contexts/ChildContext";
import {
  PreferenceProvider,
  usePreferences,
} from "../src/contexts/PreferenceContext";
import {
  DiscoveryProvider,
  useDiscovery,
} from "../src/contexts/DiscoveryContext";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Synthetic SDK/API only: these tests never contact Supabase, OneMap or PostgreSQL. */
function testSession(accessToken = "test-token"): Session {
  return {
    access_token: accessToken,
    refresh_token: "unused-synthetic-refresh",
    expires_in: 3600,
    token_type: "bearer",
    user: {
      id: "test-parent",
      app_metadata: { role: "SYSTEM_ADMIN" },
      user_metadata: {},
      aud: "authenticated",
      created_at: "2026-10-01T00:00:00Z",
    },
  };
}
function fixture(initial: Session | null = testSession()) {
  let session = initial;
  let callback:
    ((event: AuthChangeEvent, session: Session | null) => void) | undefined;
  const getSession = vi.fn(async () => ({ data: { session }, error: null }));
  const client = {
    auth: {
      getSession,
      onAuthStateChange: (subscriber: typeof callback) => {
        callback = subscriber;
        queueMicrotask(() => callback?.("INITIAL_SESSION", session));
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                callback = undefined;
              },
            },
          },
        };
      },
      signOut: async () => {
        session = null;
        callback?.("SIGNED_OUT", null);
        return { error: null };
      },
    },
  } as unknown as SupabaseClient;
  let registrationRequired = false,
    saveFails = false;
  let boundaryFails = false;
  const savedBodies: unknown[] = [];
  const requests: { path: string; token: string | null }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, options?: RequestInit) => {
      requests.push({
        path: input,
        token: new Headers(options?.headers).get("Authorization"),
      });
      if (input === "/api/auth/me")
        return registrationRequired
          ? Response.json(
              {
                error: {
                  code: "REGISTRATION_REQUIRED",
                  message: "Register locally",
                },
              },
              { status: 401 },
            )
          : Response.json({
              account: {
                account_id: "test-account",
                role: "PARENT",
                status: "ACTIVE",
                display_name: "Synthetic Parent",
              },
            });
      if (input === "/api/children")
        return Response.json([
          {
            child_id: "child-one",
            name: "Synthetic One",
            level: "P4",
            subjects: ["MATHEMATICS"],
          },
          {
            child_id: "child-two",
            name: "Synthetic Two",
            level: "P2",
            subjects: ["ENGLISH"],
          },
        ]);
      if (input.endsWith("/preferences")) {
        if (options?.method === "PUT") {
          savedBodies.push(JSON.parse(options.body as string));
          return saveFails
            ? Response.json(
                {
                  error: {
                    code: "SAVE_FAILED",
                    message: "Retry; draft retained",
                  },
                },
                { status: 503 },
              )
            : Response.json({ saved: true });
        }
        return Response.json(
          {
            error: { code: "PREFERENCES_REQUIRED", message: "Set preferences" },
          },
          { status: 409 },
        );
      }
      if (input === "/api/auth/logout")
        return Response.json({ providerSessionEnded: true });
      if (input === "/api/maps/boundaries")
        return boundaryFails
          ? Response.json(
              {
                error: {
                  code: "ONEMAP_UNAVAILABLE",
                  message: "Boundary provider unavailable",
                },
              },
              { status: 503 },
            )
          : Response.json({
              type: "FeatureCollection",
              source: "OneMap / URA",
              year: 2019,
              features: [],
            });
      throw new Error(`Unexpected fixture request: ${input}`);
    }),
  );
  return {
    client,
    requests,
    savedBodies,
    requireRegistration() {
      registrationRequired = true;
    },
    failSave() {
      saveFails = true;
    },
    failBoundary() {
      boundaryFails = true;
    },
    recoverBoundary() {
      boundaryFails = false;
    },
    emit(event: AuthChangeEvent, next: Session | null) {
      session = next;
      callback?.(event, next);
    },
  };
}

/** Consumer intentionally receives no shared-state props. */
function Probe() {
  const auth = useAuth(),
    children = useChildren(),
    preferences = usePreferences(),
    discovery = useDiscovery();
  return (
    <>
      <output data-testid="role">{auth.account?.role ?? "GUEST"}</output>
      <output data-testid="child">
        {children.selected?.child_id ?? "none"}
      </output>
      <output data-testid="budget">{preferences.draft.budget}</output>
      <output data-testid="regions">
        {preferences.draft.preferredRegions.join(",")}
      </output>
      <output data-testid="loaded">{String(preferences.loaded)}</output>
      <output data-testid="registration">
        {String(auth.needsRegistration)}
      </output>
      <output data-testid="error">{preferences.error}</output>
      <output data-testid="dirty">{String(preferences.dirty)}</output>
      <output data-testid="public-filter">{discovery.filters.region}</output>
      <output data-testid="boundary-loaded">
        {String(!!discovery.boundaries)}
      </output>
      <output data-testid="boundary-error">{discovery.boundaryError}</output>
      <button onClick={discovery.retryBoundaries}>Retry boundary</button>
      <button onClick={discovery.clear}>Clear discovery</button>
      <button onClick={() => children.select("child-two")}>
        Select second
      </button>
      <button
        onClick={() =>
          preferences.setDraft({
            ...preferences.draft,
            budget: 999,
            preferredRegions: ["NORTH_EAST"],
          })
        }
      >
        Change preference draft
      </button>
      <button onClick={() => void preferences.save()}>Save draft</button>
      <button
        onClick={() =>
          discovery.setFilters({ ...discovery.filters, region: "NORTH_EAST" })
        }
      >
        Change guest filter
      </button>
      <button onClick={() => void auth.logout()}>Logout</button>
    </>
  );
}
function mount(client: SupabaseClient | null) {
  return render(
    <AuthProvider client={client}>
      <DiscoveryProvider>
        <ChildProvider>
          <PreferenceProvider>
            <Probe />
          </PreferenceProvider>
        </ChildProvider>
      </DiscoveryProvider>
    </AuthProvider>,
  );
}

describe("Context-based frontend state", () => {
  it("fetches public boundaries lazily and reuses them after clearing/reselecting", async () => {
    const data = fixture(null);
    mount(data.client);
    expect(
      data.requests.filter(
        (request) => request.path === "/api/maps/boundaries",
      ),
    ).toHaveLength(0);
    fireEvent.click(screen.getByText("Change guest filter"));
    await waitFor(() =>
      expect(screen.getByTestId("boundary-loaded").textContent).toBe("true"),
    );
    expect(
      data.requests.find((request) => request.path === "/api/maps/boundaries")
        ?.token,
    ).toBeNull();
    fireEvent.click(screen.getByText("Clear discovery"));
    expect(screen.getByTestId("public-filter").textContent).toBe("");
    fireEvent.click(screen.getByText("Change guest filter"));
    expect(
      data.requests.filter(
        (request) => request.path === "/api/maps/boundaries",
      ),
    ).toHaveLength(1);
  });
  it("retains the selected region on failure and supports explicit boundary retry", async () => {
    const data = fixture(null);
    data.failBoundary();
    mount(data.client);
    fireEvent.click(screen.getByText("Change guest filter"));
    await waitFor(() =>
      expect(screen.getByTestId("boundary-error").textContent).toBe(
        "Boundary provider unavailable",
      ),
    );
    expect(screen.getByTestId("public-filter").textContent).toBe("NORTH_EAST");
    expect(screen.getByTestId("boundary-loaded").textContent).toBe("false");
    data.recoverBoundary();
    fireEvent.click(screen.getByText("Retry boundary"));
    await waitFor(() =>
      expect(screen.getByTestId("boundary-loaded").textContent).toBe("true"),
    );
    expect(screen.getByTestId("boundary-error").textContent).toBe("");
  });
  it("uses the backend role, not the provider's metadata role", async () => {
    const data = fixture();
    mount(data.client);
    await waitFor(() =>
      expect(screen.getByTestId("role").textContent).toBe("PARENT"),
    );
    expect(
      data.requests.find((request) => request.path === "/api/auth/me")?.token,
    ).toBe("Bearer test-token");
  });
  it("preserves selected child and dirty preferences across token refresh", async () => {
    const data = fixture();
    mount(data.client);
    await waitFor(() =>
      expect(screen.getByTestId("loaded").textContent).toBe("true"),
    );
    fireEvent.click(screen.getByText("Select second"));
    await waitFor(() =>
      expect(screen.getByTestId("child").textContent).toBe("child-two"),
    );
    await waitFor(() =>
      expect(screen.getByTestId("loaded").textContent).toBe("true"),
    );
    fireEvent.click(screen.getByText("Change preference draft"));
    await act(async () =>
      data.emit("TOKEN_REFRESHED", testSession("refreshed-test-token")),
    );
    await waitFor(() =>
      expect(
        data.requests
          .filter((request) => request.path === "/api/auth/me")
          .at(-1)?.token,
      ).toBe("Bearer refreshed-test-token"),
    );
    expect(screen.getByTestId("child").textContent).toBe("child-two");
    expect(screen.getByTestId("budget").textContent).toBe("999");
    expect(screen.getByTestId("dirty").textContent).toBe("true");
  });
  it("clears private child/preferences on logout while retaining transient guest filters", async () => {
    const data = fixture();
    mount(data.client);
    await waitFor(() =>
      expect(screen.getByTestId("loaded").textContent).toBe("true"),
    );
    fireEvent.click(screen.getByText("Change preference draft"));
    fireEvent.click(screen.getByText("Change guest filter"));
    fireEvent.click(screen.getByText("Logout"));
    await waitFor(() =>
      expect(screen.getByTestId("role").textContent).toBe("GUEST"),
    );
    await waitFor(() =>
      expect(screen.getByTestId("child").textContent).toBe("none"),
    );
    expect(screen.getByTestId("budget").textContent).toBe("");
    expect(screen.getByTestId("public-filter").textContent).toBe("NORTH_EAST");
  });
  it("saves the official North-East preference through the selected child's endpoint", async () => {
    const data = fixture();
    mount(data.client);
    await waitFor(() =>
      expect(screen.getByTestId("loaded").textContent).toBe("true"),
    );
    fireEvent.click(screen.getByText("Change preference draft"));
    fireEvent.click(screen.getByText("Save draft"));
    await waitFor(() => expect(data.savedBodies).toHaveLength(1));
    expect(data.savedBodies[0]).toMatchObject({
      budget: 999,
      preferredRegions: ["NORTH_EAST"],
    });
    expect(
      data.requests.some(
        (request) => request.path === "/api/children/child-one/preferences",
      ),
    ).toBe(true);
    await waitFor(() =>
      expect(screen.getByTestId("dirty").textContent).toBe("false"),
    );
  });
  it("retains a failed save draft and shows a recoverable error", async () => {
    const data = fixture();
    data.failSave();
    mount(data.client);
    await waitFor(() =>
      expect(screen.getByTestId("loaded").textContent).toBe("true"),
    );
    fireEvent.click(screen.getByText("Change preference draft"));
    fireEvent.click(screen.getByText("Save draft"));
    await waitFor(() =>
      expect(screen.getByTestId("error").textContent).toBe(
        "Retry; draft retained",
      ),
    );
    expect(screen.getByTestId("budget").textContent).toBe("999");
    expect(screen.getByTestId("dirty").textContent).toBe("true");
  });
  it("shows explicit local onboarding when the verified identity has no local account", async () => {
    const data = fixture();
    data.requireRegistration();
    mount(data.client);
    await waitFor(() =>
      expect(screen.getByTestId("registration").textContent).toBe("true"),
    );
    expect(screen.getByTestId("role").textContent).toBe("GUEST");
    expect(
      data.requests.some((request) => request.path === "/api/children"),
    ).toBe(false);
  });
});

it("reports an SDK sign-out error while still clearing local identity and refresh storage", async () => {
  const data = fixture();
  vi.spyOn(data.client.auth, "signOut").mockResolvedValue({
    error: new AuthError("Synthetic provider sign-out failed", 503),
  });
  function LogoutProbe() {
    const a = useAuth();
    const [error, setError] = useState("");
    return (
      <>
        <output aria-label="Actor">{a.account?.account_id ?? "guest"}</output>
        <output aria-label="Logout error">{error}</output>
        <button
          onClick={() => void a.logout().catch((e) => setError(e.message))}
        >
          End session
        </button>
      </>
    );
  }
  sessionStorage.setItem("tuitionfinder.auth", "synthetic");
  render(
    <AuthProvider client={data.client}>
      <LogoutProbe />
    </AuthProvider>,
  );
  await waitFor(() =>
    expect(screen.getByLabelText("Actor").textContent).not.toBe("guest"),
  );
  fireEvent.click(screen.getByRole("button", { name: "End session" }));
  await waitFor(() =>
    expect(screen.getByLabelText("Actor").textContent).toBe("guest"),
  );
  expect(screen.getByLabelText("Logout error").textContent).toBe(
    "Synthetic provider sign-out failed",
  );
  expect(sessionStorage.getItem("tuitionfinder.auth")).toBeNull();
});
