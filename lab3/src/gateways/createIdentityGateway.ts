import { SupabaseIdentityGateway } from "./SupabaseIdentityGateway.js";
import { OidcIdentityGateway } from "./OidcIdentityGateway.js";

/** Chooses the configured identity boundary without modifying encrypted environment files. */
export function createIdentityGateway() {
  const supabase = new SupabaseIdentityGateway(
    (process.env.SUPABASE_URL ?? "").replace(/\/$/, ""),
    process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY ?? "",
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    process.env.AUTH_INVITE_REDIRECT_URL ??
      (process.env.NODE_ENV === "production"
        ? ""
        : "http://127.0.0.1:5173/app/invitation"),
  );
  return process.env.OIDC_DISCOVERY
    ? new OidcIdentityGateway(
        {
          discoveryUrl: process.env.OIDC_DISCOVERY,
          clientId: process.env.CLIENT_ID ?? "",
          clientSecret: process.env.CLIENT_SECRET ?? "",
          redirectUri: process.env.REDIRECT_URI ?? "",
          authEndpoint: process.env.AUTH_ENDPOINT ?? "",
          tokenEndpoint: process.env.TOKEN_ENDPOINT ?? "",
          jwksEndpoint: process.env.JWKS_ENDPOINT ?? "",
          audience: process.env.OIDC_AUDIENCE ?? "authenticated",
        },
        supabase,
      )
    : supabase;
}
