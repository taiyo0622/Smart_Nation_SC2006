/** Publish only the intentionally public Auth settings, never a service-role key. */
export function publicAuthConfig() {
  const url = process.env.SUPABASE_URL ?? "";
  const key =
    process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "";
  let isPublic = key.startsWith("sb_publishable_");
  if (!isPublic) {
    try {
      isPublic =
        JSON.parse(Buffer.from(key.split(".")[1] ?? "", "base64url").toString())
          .role === "anon";
    } catch {
      /* Reject malformed or private keys. */
    }
  }
  let isHttps = false;
  try {
    isHttps = new URL(url).protocol === "https:";
  } catch {
    /* Missing config disables frontend auth. */
  }
  return isPublic && isHttps
    ? { supabaseUrl: url, supabasePublishableKey: key }
    : { supabaseUrl: "", supabasePublishableKey: "" };
}
