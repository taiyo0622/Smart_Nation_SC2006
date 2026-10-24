import { AppError, requireCondition } from "../domain/errors.js";
import type { IdentityAssertion } from "../domain/types.js";
import type { IdentityGateway, IdentityRemovalTarget } from "./ports.js";

/** Supabase verifies the bearer token remotely; local roles never come from user metadata. */
export class SupabaseIdentityGateway implements IdentityGateway {
  /**
   * Construct SupabaseIdentityGateway with url, publicKey and serviceKey.
   *
   * Retain provider configuration or delegated adapters. Credentials remain server-side
   * and external calls are made only by the operations below.
   */
  constructor(
    private readonly url: string,
    private readonly publicKey: string,
    private readonly serviceKey: string,
    private readonly invitationRedirect = "",
  ) {}

  /**
   * Call Supabase Auth with a bounded timeout and safe error translation.
   *
   * Use the publishable key for user operations and the server-only key for
   * invitations. Authenticated operations carry the real access token. Password
   * login/signup is handled by the React SDK, not this server gateway. Never return
   * raw provider error bodies.
   */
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
          apikey:
            path.startsWith("invite") || path.startsWith("admin/users/")
              ? this.serviceKey
              : this.publicKey,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(10000),
      });
      if (path.startsWith("admin/users/") && !response.ok) {
        // Only a specific missing-user response confirms an idempotent deletion.
        if (response.status === 404) {
          const failure = (await response.json().catch(() => ({}))) as Record<
            string,
            unknown
          >;
          if (
            failure.code === "user_not_found" ||
            failure.error_code === "user_not_found"
          )
            return {};
        }
        throw new AppError(
          503,
          "AUTH_REMOVAL_FAILED",
          "Supabase sign-in deletion could not be confirmed. Retry after checking provider configuration or Storage ownership.",
        );
      }
      if (!response.ok && path.startsWith("invite"))
        throw new AppError(
          response.status === 422 || response.status === 409 ? 409 : 503,
          "INVITATION_PROVIDER_FAILED",
          "The provider could not confirm this invitation. Reconcile its status before sending again.",
        );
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

  /**
   * Validate the bearer with Supabase before interpreting its claims.
   *
   * Read subject and timing only after the provider user endpoint accepts this exact
   * token. Cross-check subject, email and expiry; return identity facts only, never
   * metadata-derived application permissions.
   */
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

  /**
   * Request a provider invitation using server-only administrative credentials.
   *
   * Require the service key and a returned provider subject so local invitation
   * acceptance can bind the intended identity. Never expose that key to browser
   * responses.
   */
  invitationConfigured(): boolean {
    try {
      const url = new URL(this.invitationRedirect);
      return (
        !!this.serviceKey &&
        !!this.url &&
        !!this.publicKey &&
        (url.protocol === "https:" ||
          (url.protocol === "http:" &&
            process.env.NODE_ENV !== "production" &&
            ["127.0.0.1", "localhost"].includes(url.hostname))) &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash &&
        url.pathname === "/app/invitation"
      );
    } catch {
      return false;
    }
  }
  async invite(email: string): Promise<{ subject: string }> {
    requireCondition(
      this.serviceKey,
      503,
      "INVITATIONS_NOT_CONFIGURED",
      "Configure the server-only Supabase service key for invitations",
    );
    let redirect: URL;
    try {
      redirect = new URL(this.invitationRedirect);
    } catch {
      throw new AppError(
        503,
        "INVITATIONS_NOT_CONFIGURED",
        "Configure the invitation redirect URL before sending invitations",
      );
    }
    requireCondition(
      (redirect.protocol === "https:" ||
        (redirect.protocol === "http:" &&
          process.env.NODE_ENV !== "production" &&
          ["127.0.0.1", "localhost"].includes(redirect.hostname))) &&
        !redirect.username &&
        !redirect.password &&
        !redirect.search &&
        !redirect.hash &&
        redirect.pathname === "/app/invitation",
      503,
      "INVITATIONS_NOT_CONFIGURED",
      "Use a safe /app/invitation redirect URL",
    );
    const user = await this.request(
      `invite?redirect_to=${encodeURIComponent(redirect.href)}`,
      this.serviceKey,
      "POST",
      { email },
    );
    requireCondition(
      typeof user.id === "string",
      503,
      "INVITATION_FAILED",
      "Provider invitation did not return an identity",
    );
    return { subject: user.id };
  }

  private removalSubject(target: IdentityRemovalTarget): string {
    requireCondition(
      this.url && this.publicKey && this.serviceKey,
      503,
      "AUTH_REMOVAL_NOT_CONFIGURED",
      "Configure the server-only Supabase service key before removing accounts.",
    );
    const bound = target.issuer !== null || target.subject !== null;
    requireCondition(
      !bound ||
        (target.issuer === `${this.url.replace(/\/$/, "")}/auth/v1` &&
          !!target.subject),
      409,
      "AUTH_REMOVAL_UNSUPPORTED",
      "This account is not bound to the configured Supabase Auth project.",
    );
    const subject = bound ? target.subject : target.invitedSubject;
    requireCondition(
      subject &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          subject,
        ),
      409,
      "ACCOUNT_IDENTITY_MISSING",
      "A verified Supabase user binding is required; contact email cannot identify a deletion target.",
    );
    return subject;
  }

  assertIdentityRemoval(target: IdentityRemovalTarget): void {
    this.removalSubject(target);
  }

  async removeIdentity(target: IdentityRemovalTarget): Promise<void> {
    const subject = this.removalSubject(target);
    await this.request(
      `admin/users/${encodeURIComponent(subject)}`,
      this.serviceKey,
      "DELETE",
      { should_soft_delete: false },
    );
  }

  /**
   * Request global provider logout for the current bearer.
   *
   * Provider failure is surfaced to the control, which still preserves local
   * revocation. Already-issued provider JWTs may remain usable until expiry outside
   * this application.
   */
  async terminateSession(token: string): Promise<void> {
    await this.request("logout?scope=global", token, "POST");
  }
}
