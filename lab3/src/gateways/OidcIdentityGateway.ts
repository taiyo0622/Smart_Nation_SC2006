import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { AppError, requireCondition } from "../domain/errors.js";
import type { IdentityAssertion } from "../domain/types.js";
import type { IdentityGateway } from "./ports.js";

export interface OidcConfiguration {
  discoveryUrl: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  authEndpoint: string;
  tokenEndpoint: string;
  jwksEndpoint: string;
  audience: string;
}
interface Discovery {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  userinfo_endpoint?: string;
  revocation_endpoint?: string;
}
interface PendingLogin {
  verifier: string;
  nonce: string;
  expires: number;
}
/** Existing OIDC configuration: verified JWTs and Authorization Code + PKCE, with CSRF state. */
export class OidcIdentityGateway implements IdentityGateway {
  private discoveryCache: { data: Discovery; expires: number } | undefined;
  private jwks: ReturnType<typeof createRemoteJWKSet> | undefined;
  private readonly pending = new Map<string, PendingLogin>();
  constructor(
    private readonly config: OidcConfiguration,
    private readonly invitations: IdentityGateway,
  ) {}
  private async discovery(): Promise<Discovery> {
    if (this.discoveryCache && this.discoveryCache.expires > Date.now())
      return this.discoveryCache.data;
    requireCondition(
      this.config.discoveryUrl && this.config.clientId,
      503,
      "OIDC_NOT_CONFIGURED",
      "Configure OIDC discovery and client ID",
    );
    try {
      const response = await fetch(this.config.discoveryUrl, {
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error("Discovery rejected");
      const data = (await response.json()) as Discovery;
      requireCondition(
        data.issuer && data.jwks_uri,
        503,
        "OIDC_INVALID_DISCOVERY",
        "OIDC discovery is incomplete",
      );
      this.discoveryCache = { data, expires: Date.now() + 3600000 };
      this.jwks = createRemoteJWKSet(
        new URL(this.config.jwksEndpoint || data.jwks_uri),
        { timeoutDuration: 10000 },
      );
      return data;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        503,
        "IDENTITY_UNAVAILABLE",
        "OIDC discovery is unavailable; retry",
      );
    }
  }
  async authenticate(token: string): Promise<IdentityAssertion> {
    const discovery = await this.discovery();
    try {
      const { payload } = await jwtVerify(token, this.jwks!, {
        issuer: discovery.issuer,
        audience: this.config.audience,
        algorithms: ["RS256", "ES256", "EdDSA"],
        requiredClaims: ["sub", "iat", "exp"],
      });
      requireCondition(
        payload.client_id === this.config.clientId,
        401,
        "WRONG_OAUTH_CLIENT",
        "Token was not issued for this OAuth client",
      );
      requireCondition(
        typeof payload.sub === "string" &&
          typeof payload.iat === "number" &&
          typeof payload.exp === "number",
        401,
        "INVALID_TOKEN",
        "Invalid token claims",
      );
      let user: Record<string, unknown> = payload;
      if (discovery.userinfo_endpoint) {
        const response = await fetch(discovery.userinfo_endpoint, {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(10000),
        });
        requireCondition(
          response.ok,
          response.status === 401 ? 401 : 503,
          "USERINFO_UNAVAILABLE",
          "Provider identity information is unavailable",
        );
        user = (await response.json()) as Record<string, unknown>;
        requireCondition(
          user.sub === payload.sub,
          401,
          "IDENTITY_MISMATCH",
          "Provider identity mismatch",
        );
      }
      requireCondition(
        typeof user.email === "string",
        403,
        "EMAIL_SCOPE_REQUIRED",
        "Grant the provider email scope",
      );
      return {
        issuer: discovery.issuer,
        subject: payload.sub,
        email: user.email.toLowerCase(),
        emailVerified: user.email_verified === true,
        issuedAt: new Date(payload.iat * 1000),
        expiresAt: new Date(payload.exp * 1000),
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        401,
        "INVALID_TOKEN",
        "Token signature, expiry, issuer or audience is invalid",
      );
    }
  }
  async beginLogin(): Promise<{ url: string; state: string }> {
    const discovery = await this.discovery();
    requireCondition(
      this.config.redirectUri,
      503,
      "REDIRECT_NOT_CONFIGURED",
      "Configure the backend callback redirect URI",
    );
    for (const [key, entry] of this.pending)
      if (entry.expires < Date.now()) this.pending.delete(key);
    requireCondition(
      this.pending.size < 1000,
      503,
      "AUTH_BUSY",
      "Retry login shortly",
    );
    const state = randomBytes(32).toString("base64url"),
      verifier = randomBytes(32).toString("base64url"),
      nonce = randomBytes(32).toString("base64url");
    this.pending.set(state, {
      verifier,
      nonce,
      expires: Date.now() + 10 * 60000,
    });
    const url = new URL(
      this.config.authEndpoint || discovery.authorization_endpoint,
    );
    url.search = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: this.config.redirectUri,
      response_type: "code",
      scope: "openid email profile",
      state,
      nonce,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
    }).toString();
    return { url: url.toString(), state };
  }
  cancelLogin(state: string): void {
    this.pending.delete(state);
  }
  async completeLogin(
    code: string,
    state: string,
  ): Promise<{ accessToken: string; expiresIn: number }> {
    const pending = this.pending.get(state);
    this.pending.delete(state);
    requireCondition(
      pending && pending.expires > Date.now(),
      401,
      "INVALID_AUTH_STATE",
      "The login state expired or was already used",
    );
    const discovery = await this.discovery();
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: this.config.clientId,
      redirect_uri: this.config.redirectUri,
      code_verifier: pending.verifier,
    });
    const headers: Record<string, string> = {
      "Content-Type": "application/x-www-form-urlencoded",
    };
    if (this.config.clientSecret)
      headers.Authorization = `Basic ${Buffer.from(`${this.config.clientId}:${this.config.clientSecret}`).toString("base64")}`;
    try {
      const response = await fetch(
        this.config.tokenEndpoint || discovery.token_endpoint,
        { method: "POST", headers, body, signal: AbortSignal.timeout(10000) },
      );
      requireCondition(
        response.ok,
        401,
        "TOKEN_EXCHANGE_FAILED",
        "The identity provider rejected this login; retry",
      );
      const tokens = (await response.json()) as {
        access_token?: string;
        id_token?: string;
        expires_in?: number;
      };
      requireCondition(
        tokens.access_token && tokens.id_token,
        401,
        "TOKEN_EXCHANGE_FAILED",
        "Provider must return an access token and an OIDC ID token",
      );
      const { payload } = await jwtVerify(tokens.id_token, this.jwks!, {
        issuer: discovery.issuer,
        audience: this.config.clientId,
        algorithms: ["RS256", "ES256", "EdDSA"],
      });
      requireCondition(
        payload.nonce === pending.nonce,
        401,
        "INVALID_NONCE",
        "Provider login nonce mismatch",
      );
      const assertion = await this.authenticate(tokens.access_token);
      requireCondition(
        payload.sub === assertion.subject,
        401,
        "IDENTITY_MISMATCH",
        "Access and ID tokens have different identities",
      );
      // Refresh tokens stay out of URLs and are not needed for the lab bearer workflow.
      return {
        accessToken: tokens.access_token,
        expiresIn: tokens.expires_in ?? 3600,
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        503,
        "IDENTITY_UNAVAILABLE",
        "Provider login is unavailable; retry",
      );
    }
  }
  async invite(email: string) {
    return this.invitations.invite(email);
  }
  async terminateSession(token: string): Promise<void> {
    return this.invitations.terminateSession(token);
  }
}
