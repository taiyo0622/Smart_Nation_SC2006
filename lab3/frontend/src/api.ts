import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { clearAuthStorage } from "./authStorage";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields: { path: string; message: string }[] = [],
  ) {
    super(message);
  }
}

/** Typed HTTP boundary adapter. Authorization remains an Express/database decision. */
export class ApiClient {
  private refresh: { subject: string; promise: Promise<Session> } | null = null;

  constructor(
    private readonly auth: SupabaseClient | null,
    private readonly onSessionEnded: () => void = () => {},
  ) {}

  /**
   * Read the SDK session immediately before an authenticated call. getSession also
   * refreshes near-expiry sessions, including after a background tab becomes active.
   * Temporary provider/network failures remain recoverable; do not discard drafts.
   */
  private async currentSession(): Promise<Session> {
    if (!this.auth)
      throw new ApiError(401, "LOGIN_REQUIRED", "Log in to continue");
    const { data, error } = await this.auth.auth.getSession();
    if (error) await this.refreshFailure(error);
    if (!data.session) {
      this.onSessionEnded();
      throw new ApiError(401, "LOGIN_REQUIRED", "Log in to continue");
    }
    return data.session;
  }

  /**
   * Share one refresh between concurrent failed requests. Let Supabase rotate/store
   * its refresh token; never send it to Express or cache a separate copy here. If
   * another request already rotated the access token, reuse that session instead.
   */
  private async refreshedSession(previous: Session): Promise<Session> {
    if (this.refresh?.subject === previous.user.id) return this.refresh.promise;
    const promise = (async () => {
      const current = await this.currentSession();
      if (current.user.id !== previous.user.id)
        throw new ApiError(401, "SESSION_CHANGED", "Account changed; retry");
      if (current.access_token !== previous.access_token) return current;
      const { data, error } = await this.auth!.auth.refreshSession();
      if (error) await this.refreshFailure(error);
      if (!data.session) await this.endSession();
      // A logout/account switch during refresh must never replay an old mutation
      // using the new user's identity. The SDK also guards stale refresh commits.
      const latest = await this.currentSession();
      if (latest.user.id !== previous.user.id)
        throw new ApiError(401, "SESSION_CHANGED", "Account changed; retry");
      return latest;
    })();
    const flight = { subject: previous.user.id, promise };
    this.refresh = flight;
    try {
      return await promise;
    } finally {
      if (this.refresh === flight) this.refresh = null;
    }
  }

  /** Only a rejected/missing refresh credential ends the session; outages do not. */
  private async refreshFailure(error: {
    status?: number | undefined;
  }): Promise<never> {
    if ([400, 401, 403].includes(error.status ?? 0)) await this.endSession();
    throw new ApiError(
      503,
      "AUTH_REFRESH_UNAVAILABLE",
      "Unable to refresh your session right now. Check your connection and retry.",
    );
  }

  /** Clear tab credentials and private context state even if provider logout fails. */
  private async endSession(): Promise<never> {
    try {
      await this.auth?.auth.signOut({ scope: "local" });
    } catch {
      // Still discard local credentials; never replace the safe expiry message.
    } finally {
      clearAuthStorage();
      this.onSessionEnded();
    }
    throw new ApiError(
      401,
      "SESSION_EXPIRED",
      "Your session expired. Log in again.",
    );
  }

  /** Get the SDK's refreshed session at call time; never cache a bearer in a component. */
  async request<T>(
    path: string,
    options: RequestInit = {},
    protectedRequest = false,
  ): Promise<T> {
    const headers = new Headers(options.headers);
    if (options.body) headers.set("Content-Type", "application/json");
    const session = protectedRequest ? await this.currentSession() : null;
    if (session) headers.set("Authorization", `Bearer ${session.access_token}`);
    let response = await fetch(`/api${path}`, { ...options, headers });
    if (response.status === 204) return undefined as T;
    let body = await response.json();
    // Authentication runs before backend mutations, so these specific 401s are
    // safe to retry once. Never retry revocation, onboarding, 403s, network failures
    // or arbitrary request bodies that might have been consumed as a stream.
    if (
      session &&
      response.status === 401 &&
      ["TOKEN_EXPIRED", "INVALID_TOKEN", "IDENTITY_REQUEST_FAILED"].includes(
        body.error?.code,
      ) &&
      (options.body == null || typeof options.body === "string") &&
      !options.signal?.aborted
    ) {
      const refreshed = await this.refreshedSession(session);
      headers.set("Authorization", `Bearer ${refreshed.access_token}`);
      response = await fetch(`/api${path}`, { ...options, headers });
      if (response.status === 204) return undefined as T;
      body = await response.json();
    }
    if (!response.ok) {
      const fields = body.error?.fields as
        { path: string; message: string }[] | undefined;
      const message = fields?.length
        ? fields.map((field) => `${field.path}: ${field.message}`).join("; ")
        : (body.error?.message ?? "Request failed; retry");
      throw new ApiError(
        response.status,
        body.error?.code ?? "REQUEST_FAILED",
        message,
        fields ?? [],
      );
    }
    return body as T;
  }
}

export const label = (value: string) =>
  value === "MONTHLY_FEE"
    ? "Fee"
    : value === "NORTH_EAST"
      ? "North-East"
      : value
          .toLowerCase()
          .replaceAll("_", " ")
          .replace(/\b\w/g, (letter) => letter.toUpperCase());
