import { createRoot } from "react-dom/client";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { ApiClient, ApiError } from "../src/api";
import { AuthPreviewContext } from "../src/contexts/AuthContext";
import { ChildProvider } from "../src/contexts/ChildContext";
import { DiscoveryProvider } from "../src/contexts/DiscoveryContext";
import { PreferenceProvider } from "../src/contexts/PreferenceContext";
import { PreferencesPage } from "../src/pages/PreferencesPage";
import { ResultsPage } from "../src/pages/ResultsPage";
import { matchingFixture } from "./matching.fixture";
import "../src/styles.css";

const scenario = new URLSearchParams(location.search).get("state") ?? "results";
const response = matchingFixture();
if (scenario === "empty") {
  response.matches = [];
  response.nonMatches = [];
  response.counts = { matches: 0, nonMatches: 0 };
  response.suggestion = "Try changing time slots, preferred regions or budget";
  response.providerState = "UNAVAILABLE";
}
if (scenario === "no-origin") {
  response.preferences.origin_address = null;
  for (const entry of [...response.matches, ...response.nonMatches]) {
    entry.travel = null;
    entry.effectiveMinutes = null;
  }
}
/** Dev-only transport: every request terminates here, without authentication or writes. */
class SyntheticApi extends ApiClient {
  override async request<T>(path: string): Promise<T> {
    if (path === "/children") return [response.child] as T;
    if (path.endsWith("/preferences")) {
      if (scenario === "setup")
        throw new ApiError(
          409,
          "PREFERENCES_REQUIRED",
          "Save preferences first",
        );
      return response.preferences as T;
    }
    if (path.endsWith("/matches")) return response as T;
    if (path === "/maps/boundaries")
      return { type: "FeatureCollection", features: [] } as T;
    if (path.startsWith("/centres?"))
      return { centres: [], livePlaces: [], providerState: "UNAVAILABLE" } as T;
    throw new Error(`Synthetic preview does not support ${path}`);
  }
}
const api = new SyntheticApi(null);
createRoot(document.getElementById("root")!).render(
  <AuthPreviewContext.Provider
    value={{
      api,
      client: null,
      session: null,
      account: {
        account_id: "synthetic-parent",
        identity_issuer: null,
        identity_subject: null,
        display_name: "Synthetic parent",
        contact_email: "synthetic@example.invalid",
        role: "PARENT",
        status: "ACTIVE",
        access_revoked_before: null,
      },
      loading: false,
      needsRegistration: false,
      error: "",
      reloadAccount: async () => {},
      logout: async () => {},
    }}
  >
    <MemoryRouter
      basename="/app"
      initialEntries={[
        "/app/results",
        scenario === "preferences" ? "/app/preferences" : "/app/results",
      ]}
    >
      <DiscoveryProvider>
        <ChildProvider>
          <PreferenceProvider>
            <main className="main-container">
              <p>
                Synthetic UI preview · no account, provider or database access
              </p>
              <Routes>
                <Route path="/results" element={<ResultsPage />} />
                <Route path="/preferences" element={<PreferencesPage />} />
              </Routes>
            </main>
          </PreferenceProvider>
        </ChildProvider>
      </DiscoveryProvider>
    </MemoryRouter>
  </AuthPreviewContext.Provider>,
);
