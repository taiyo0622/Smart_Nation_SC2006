import { afterEach, describe, expect, it, vi } from "vitest";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { ApiClient } from "../src/api";
import { AUTH_STORAGE_KEY } from "../src/authStorage";

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

/** SDK/provider doubles only; no real users, credentials or network calls. */
function session(token: string, subject = "parent-one"): Session {
  return {
    access_token: token,
    refresh_token: `synthetic-refresh-${token}`,
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
    user: {
      id: subject,
      aud: "authenticated",
      app_metadata: {},
      user_metadata: {},
      created_at: "2026-10-01T00:00:00Z",
    },
  };
}
function fixture() {
  let current: Session | null = session("old-access");
  const expired = vi.fn();
  const getSession = vi.fn(async () => ({
    data: { session: current },
    error: null,
  }));
  const refreshSession = vi.fn(
    async (): Promise<{
      data: { session: Session | null };
      error: { status: number } | null;
    }> => {
      current = session("new-access");
      return {
        data: { session: current },
        error: null as { status: number } | null,
      };
    },
  );
  const signOut = vi.fn(async () => {
    current = null;
    return { error: null };
  });
  const client = {
    auth: { getSession, refreshSession, signOut },
  } as unknown as SupabaseClient;
  const requests: {
    token: string | null;
    body: BodyInit | null | undefined;
  }[] = [];
  const fetchMock = vi.fn(async (_input: string, options?: RequestInit) => {
    const token = new Headers(options?.headers).get("Authorization");
    requests.push({ token, body: options?.body });
    return token === "Bearer old-access"
      ? Response.json(
          { error: { code: "TOKEN_EXPIRED", message: "Expired" } },
          { status: 401 },
        )
      : Response.json({ saved: true });
  });
  vi.stubGlobal("fetch", fetchMock);
  return {
    api: new ApiClient(client, expired),
    refreshSession,
    signOut,
    getSession,
    expired,
    fetchMock,
    requests,
    setSession(next: Session | null) {
      current = next;
    },
  };
}

describe("API session refresh", () => {
  it("refreshes an expiry response and replays JSON once with the rotated access token", async () => {
    const data = fixture();
    const body = JSON.stringify({ name: "Synthetic child" });
    expect(
      await data.api.request("/children", { method: "POST", body }, true),
    ).toEqual({ saved: true });
    expect(data.refreshSession).toHaveBeenCalledTimes(1);
    expect(data.requests).toEqual([
      { token: "Bearer old-access", body },
      { token: "Bearer new-access", body },
    ]);
    expect(JSON.stringify(data.requests)).not.toContain("synthetic-refresh");
  });

  it("shares one refresh across simultaneous expired requests", async () => {
    const data = fixture();
    await Promise.all([
      data.api.request("/children", {}, true),
      data.api.request("/auth/me", {}, true),
    ]);
    expect(data.refreshSession).toHaveBeenCalledTimes(1);
    expect(
      data.requests.filter((request) => request.token === "Bearer new-access"),
    ).toHaveLength(2);
  });

  it("reuses a token already rotated by the SDK without another refresh", async () => {
    const data = fixture();
    data.fetchMock.mockImplementationOnce(async () => {
      data.setSession(session("already-rotated"));
      return Response.json(
        { error: { code: "INVALID_TOKEN" } },
        { status: 401 },
      );
    });
    await data.api.request("/children", {}, true);
    expect(data.refreshSession).not.toHaveBeenCalled();
    expect(data.requests.at(-1)?.token).toBe("Bearer already-rotated");
  });

  it.each([
    [401, "SESSION_REVOKED"],
    [401, "REGISTRATION_REQUIRED"],
    [403, "FORBIDDEN"],
  ])("does not refresh backend denial %s / %s", async (status, code) => {
    const data = fixture();
    data.fetchMock.mockImplementation(async () =>
      Response.json({ error: { code } }, { status }),
    );
    await expect(data.api.request("/children", {}, true)).rejects.toMatchObject(
      { status, code },
    );
    expect(data.refreshSession).not.toHaveBeenCalled();
    expect(data.fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not enter a retry loop if the refreshed bearer is also rejected", async () => {
    const data = fixture();
    data.fetchMock.mockImplementation(async () =>
      Response.json({ error: { code: "INVALID_TOKEN" } }, { status: 401 }),
    );
    await expect(data.api.request("/children", {}, true)).rejects.toMatchObject(
      { code: "INVALID_TOKEN" },
    );
    expect(data.refreshSession).toHaveBeenCalledTimes(1);
    expect(data.fetchMock).toHaveBeenCalledTimes(2);
  });

  it("clears an invalid refresh session and reports a safe login-again error", async () => {
    const data = fixture();
    sessionStorage.setItem(AUTH_STORAGE_KEY, "synthetic-session");
    data.refreshSession.mockResolvedValue({
      data: { session: null },
      error: { status: 400 },
    });
    await expect(data.api.request("/children", {}, true)).rejects.toMatchObject(
      { code: "SESSION_EXPIRED" },
    );
    expect(data.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(data.expired).toHaveBeenCalled();
    expect(sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(data.fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retains credentials on a temporary refresh outage", async () => {
    const data = fixture();
    sessionStorage.setItem(AUTH_STORAGE_KEY, "synthetic-session");
    data.refreshSession.mockResolvedValue({
      data: { session: null },
      error: { status: 503 },
    });
    await expect(data.api.request("/children", {}, true)).rejects.toMatchObject(
      { status: 503, code: "AUTH_REFRESH_UNAVAILABLE" },
    );
    expect(data.signOut).not.toHaveBeenCalled();
    expect(data.expired).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(AUTH_STORAGE_KEY)).toBe("synthetic-session");
  });

  it("does not replay an old mutation after an account switch", async () => {
    const data = fixture();
    data.refreshSession.mockImplementation(async () => {
      const next = session("other-account-access", "parent-two");
      data.setSession(next);
      return { data: { session: next }, error: null };
    });
    await expect(
      data.api.request("/children", { method: "POST", body: "{}" }, true),
    ).rejects.toMatchObject({ code: "SESSION_CHANGED" });
    expect(data.fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not replay after logout during refresh", async () => {
    const data = fixture();
    data.refreshSession.mockImplementation(async () => {
      data.setSession(null);
      return { data: { session: session("discarded") }, error: null };
    });
    await expect(data.api.request("/children", {}, true)).rejects.toMatchObject(
      { code: "LOGIN_REQUIRED" },
    );
    expect(data.fetchMock).toHaveBeenCalledTimes(1);
  });

  it("leaves public requests outside the auth/refresh workflow", async () => {
    const data = fixture();
    await data.api.request("/centres");
    expect(data.getSession).not.toHaveBeenCalled();
    expect(data.refreshSession).not.toHaveBeenCalled();
    expect(data.requests[0]?.token).toBeNull();
  });
});
