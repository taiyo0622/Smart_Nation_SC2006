import { AppError, requireCondition } from "../domain/errors.js";
import type { IdentityAssertion } from "../domain/types.js";
import type { PasswordIdentityGateway } from "./ports.js";

/** Supabase verifies the bearer token remotely; local roles never come from user metadata. */
export class SupabaseIdentityGateway implements PasswordIdentityGateway {
  constructor(
    private readonly url: string,
    private readonly publicKey: string,
    private readonly serviceKey: string,
    private readonly emailRedirectUrl = "http://localhost:3000/login",
  ) {}
  private async request(
    path: string,
    token: string,
    method = "GET",
    body?: unknown,
  ): Promise<Record<string, unknown>> {
    requireCondition(
      this.url && this.publicKey,
      503,
      "IDENTITY_NOT_CONFIGURED",
      "Configure Supabase Auth before signing in",
    );
    try {
      const response = await fetch(`${this.url}/auth/v1/${path}`, {
        method,
        headers: {
          apikey: path === "invite" ? this.serviceKey : this.publicKey,
          ...(path.startsWith("token?") || path.startsWith("signup?")
            ? {}
            : { Authorization: `Bearer ${token}` }),
          "Content-Type": "application/json",
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(10000),
      });
      if (
        !response.ok &&
        (path.startsWith("token?") || path.startsWith("signup?"))
      ) {
        throw new AppError(
          response.status === 429 ? 429 : response.status >= 500 ? 503 : 400,
          response.status === 429
            ? "AUTH_RATE_LIMITED"
            : "PASSWORD_AUTH_FAILED",
          response.status === 429
            ? "Too many attempts; retry later"
            : path.startsWith("token?")
              ? "Unable to sign in. Check your email/password and confirm your email first."
              : "Unable to sign up. Check the password requirements and email configuration.",
        );
      }
      if (!response.ok)
        throw new AppError(
          response.status === 401 || response.status === 403 ? 401 : 503,
          "IDENTITY_REQUEST_FAILED",
          "Identity provider rejected the request; retry authentication",
        );
      return response.status === 204
        ? {}
        : ((await response.json()) as Record<string, unknown>);
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        503,
        "IDENTITY_UNAVAILABLE",
        "Identity provider is unavailable; retry",
      );
    }
  }
  async signInWithPassword(email: string, password: string) {
    const result = await this.request(
      "token?grant_type=password",
      this.publicKey,
      "POST",
      { email, password },
    );
    requireCondition(
      typeof result.access_token === "string" &&
        typeof result.expires_in === "number" &&
        result.expires_in > 0,
      503,
      "INVALID_AUTH_RESPONSE",
      "Provider did not return a valid session",
    );
    return { accessToken: result.access_token, expiresIn: result.expires_in };
  }
  async signUp(email: string, password: string): Promise<void> {
    // Do not return user existence information or expose sessions when confirmations are disabled.
    await this.request(
      `signup?redirect_to=${encodeURIComponent(this.emailRedirectUrl)}`,
      this.publicKey,
      "POST",
      { email, password },
    );
  }
  async authenticate(token: string): Promise<IdentityAssertion> {
    const user = await this.request("user", token);
    // Read timing claims only after the provider has validated this exact token.
    let claims: Record<string, unknown>;
    try {
      claims = JSON.parse(
        Buffer.from(token.split(".")[1] ?? "", "base64url").toString(),
      ) as Record<string, unknown>;
    } catch {
      throw new AppError(401, "INVALID_TOKEN", "Invalid access token");
    }
    requireCondition(
      typeof user.id === "string" &&
        typeof user.email === "string" &&
        typeof claims.iat === "number" &&
        typeof claims.exp === "number" &&
        claims.sub === user.id &&
        claims.exp > Date.now() / 1000,
      401,
      "INVALID_TOKEN",
      "Invalid access token",
    );
    return {
      issuer: `${this.url}/auth/v1`,
      subject: user.id,
      email: user.email.toLowerCase(),
      emailVerified: typeof user.email_confirmed_at === "string",
      issuedAt: new Date(claims.iat * 1000),
      expiresAt: new Date(claims.exp * 1000),
    };
  }
  async invite(email: string): Promise<{ subject: string }> {
    requireCondition(
      this.serviceKey,
      503,
      "INVITATIONS_NOT_CONFIGURED",
      "Configure the server-only Supabase service key for invitations",
    );
    const user = await this.request("invite", this.serviceKey, "POST", {
      email,
    });
    requireCondition(
      typeof user.id === "string",
      503,
      "INVITATION_FAILED",
      "Provider invitation did not return an identity",
    );
    return { subject: user.id };
  }
  async terminateSession(token: string): Promise<void> {
    await this.request("logout?scope=global", token, "POST");
  }
}
