import { z } from "zod";
import { AppError } from "../domain/errors.js";

export interface OneMapCredentials {
  email?: string | undefined;
  password?: string | undefined;
}

const tokenResponse = z.object({
  access_token: z.string().min(1).max(16000).regex(/^\S+$/),
  expiry_timestamp: z.coerce.number().finite().positive(),
});

/** Server-only authentication lifecycle; tokens and account credentials never leave this adapter. */
export class OneMapTokenProvider {
  private cached: { token: string; expires: number } | null = null;
  private renewal: Promise<string> | null = null;
  private retryAfter = 0;
  private failure: AppError | null = null;

  /**
   * Retain credentials, a legacy token and injectable transport/clock without logging in.
   * Credential mode obtains its own expiry from OneMap instead of trusting JWT claims.
   * Without credentials, the existing manually managed token remains supported.
   */
  constructor(
    private readonly staticToken: string,
    private readonly credentials: OneMapCredentials,
    private readonly request: typeof fetch = fetch,
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * Reuse a token until five minutes before expiry, or renew after a rejected request.
   * Concurrent callers share one login. A delayed rejection of an old token reuses a
   * newer cached token rather than triggering another login. A failed renewal applies
   * a short cooldown to prevent user traffic repeatedly submitting account credentials.
   */
  async getToken(rejectedToken?: string): Promise<string> {
    const email = this.credentials.email?.trim();
    const password = this.credentials.password;
    if (!email && !password) {
      const token = this.staticToken.replace(/^Bearer\s+/i, "").trim();
      if (!token)
        throw new AppError(
          503,
          "ONEMAP_NOT_CONFIGURED",
          "Configure OneMap account credentials on the server",
        );
      if (rejectedToken)
        throw new AppError(
          503,
          "ONEMAP_TOKEN_REJECTED",
          "OneMap rejected the server token; configure automatic renewal or replace the token",
        );
      return token;
    }
    if (!email || !password)
      throw new AppError(
        503,
        "ONEMAP_NOT_CONFIGURED",
        "Configure both ONE_MAP_ACC_EMAIL and ONE_MAP_ACC_PASSWORD on the server",
      );
    if (
      this.cached &&
      this.cached.token !== rejectedToken &&
      this.cached.expires > this.now() + 300000
    )
      return this.cached.token;
    if (rejectedToken === this.cached?.token) this.cached = null;
    if (this.renewal) return this.renewal;
    if (this.failure && this.now() < this.retryAfter) throw this.failure;
    const job = this.login(email, password);
    this.renewal = job;
    try {
      return await job;
    } catch (error) {
      this.failure =
        error instanceof AppError
          ? error
          : new AppError(
              503,
              "ONEMAP_AUTH_UNAVAILABLE",
              "OneMap token renewal is unavailable; retry shortly",
            );
      this.retryAfter = this.now() + 10000;
      throw this.failure;
    } finally {
      if (this.renewal === job) this.renewal = null;
    }
  }

  /**
   * Authenticate only against OneMap's fixed HTTPS endpoint with a bounded timeout.
   * Reject redirects, provider errors and unusable expiry values. Cache only validated
   * successful tokens in memory; never write credentials/tokens back into environment
   * files or expose the provider response in errors or logs.
   */
  private async login(email: string, password: string): Promise<string> {
    try {
      const response = await this.request(
        "https://www.onemap.gov.sg/api/auth/post/getToken",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
          signal: AbortSignal.timeout(8000),
          redirect: "error",
        },
      );
      if (!response.ok)
        throw new AppError(
          503,
          response.status === 401 ||
            response.status === 403 ||
            response.status === 404
            ? "ONEMAP_AUTH_REJECTED"
            : "ONEMAP_AUTH_UNAVAILABLE",
          "OneMap token renewal failed; check server account credentials or retry shortly",
        );
      const parsed = tokenResponse.safeParse(await response.json());
      if (
        !parsed.success ||
        parsed.data.expiry_timestamp * 1000 <= this.now() + 300000
      )
        throw new AppError(
          503,
          "ONEMAP_AUTH_INVALID_RESPONSE",
          "OneMap returned an unusable token response",
        );
      this.cached = {
        token: parsed.data.access_token,
        expires: parsed.data.expiry_timestamp * 1000,
      };
      this.failure = null;
      this.retryAfter = 0;
      return this.cached.token;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        503,
        "ONEMAP_AUTH_UNAVAILABLE",
        "OneMap token renewal is unavailable; retry shortly",
      );
    }
  }
}
