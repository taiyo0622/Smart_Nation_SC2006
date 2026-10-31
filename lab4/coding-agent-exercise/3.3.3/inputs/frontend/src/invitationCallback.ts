import type { SupabaseClient } from "@supabase/supabase-js";
export interface InvitationCallback {
  tokens?: { access_token: string; refresh_token: string };
  invalid: boolean;
}
/** Strip callback credentials synchronously before config/network work; never store/log them separately. */
export function takeInvitationCallback(): InvitationCallback {
  if (window.location.pathname !== "/app/invitation") return { invalid: false };
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  const access = fragment.get("access_token"),
    refresh = fragment.get("refresh_token");
  const callback =
    fragment.has("access_token") ||
    fragment.has("refresh_token") ||
    fragment.has("error") ||
    fragment.has("error_code") ||
    new URLSearchParams(window.location.search).has("code");
  if (!callback) return { invalid: false };
  const valid = fragment.get("type") === "invite" && !!access && !!refresh;
  window.history.replaceState(
    window.history.state,
    "",
    `/app/invitation${valid ? "" : "?error=invalid"}`,
  );
  return valid
    ? {
        tokens: { access_token: access!, refresh_token: refresh! },
        invalid: false,
      }
    : { invalid: true };
}
export async function initialiseInvitationSession(
  client: SupabaseClient | null,
  callback: InvitationCallback,
) {
  if (!callback.tokens) return;
  try {
    if (!client) throw new Error("Auth unavailable");
    const result = await client.auth.setSession(callback.tokens);
    if (result.error) throw result.error;
  } catch {
    window.history.replaceState(
      window.history.state,
      "",
      "/app/invitation?error=invalid",
    );
  }
}
