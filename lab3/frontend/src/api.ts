import type { SupabaseClient } from "@supabase/supabase-js";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Typed HTTP boundary adapter. Authorization remains an Express/database decision. */
export class ApiClient {
  constructor(private readonly auth: SupabaseClient | null) {}

  /** Get the SDK's refreshed session at call time; never cache a bearer in a component. */
  async request<T>(
    path: string,
    options: RequestInit = {},
    protectedRequest = false,
  ): Promise<T> {
    const headers = new Headers(options.headers);
    if (options.body) headers.set("Content-Type", "application/json");
    if (protectedRequest) {
      const { data } = (await this.auth?.auth.getSession()) ?? {
        data: { session: null },
      };
      if (!data.session)
        throw new ApiError(401, "LOGIN_REQUIRED", "Log in to continue");
      headers.set("Authorization", `Bearer ${data.session.access_token}`);
    }
    const response = await fetch(`/api${path}`, { ...options, headers });
    if (response.status === 204) return undefined as T;
    const body = await response.json();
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
      );
    }
    return body as T;
  }
}

export const label = (value: string) =>
  value === "NORTH_EAST"
    ? "North-East"
    : value
        .toLowerCase()
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
