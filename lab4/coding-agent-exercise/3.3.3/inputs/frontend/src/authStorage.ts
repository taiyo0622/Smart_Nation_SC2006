/** A dedicated tab-scoped SDK key makes logout cleanup precise, even during outages. */
export const AUTH_STORAGE_KEY = "tuitionfinder.auth";

/** Refresh credentials are SDK-managed and cleared only for this app's tab. */
export function clearAuthStorage() {
  window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
  window.sessionStorage.removeItem(`${AUTH_STORAGE_KEY}-code-verifier`);
}
