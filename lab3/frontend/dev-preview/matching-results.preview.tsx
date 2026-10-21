import { LessonCart } from "../src/components/LessonCart";
import { LessonPreviewApi } from "./lesson-shortlist.fixture";
import { LessonShortlistProvider } from "../src/contexts/LessonShortlistContext";
import {
  foundUsingKey,
  type FoundUsingSnapshot,
} from "../../src/domain/shortlistContext";
import { DetailsPage } from "../src/pages/DetailsPage";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { ApiError } from "../src/api";
import { AuthPreviewContext } from "../src/contexts/AuthContext";
import { ChildProvider } from "../src/contexts/ChildContext";
import { DiscoveryProvider } from "../src/contexts/DiscoveryContext";
import { PreferenceProvider } from "../src/contexts/PreferenceContext";
import {
  type ShortlistEntry,
  type ShortlistResponse,
} from "../src/contexts/ShortlistContext";
import { ShortlistPage } from "../src/pages/ShortlistPage";
import { Link } from "react-router-dom";
import { PreferencesPage } from "../src/pages/PreferencesPage";
import { ResultsPage } from "../src/pages/ResultsPage";
import { matchingFixture } from "./matching.fixture";
import "../src/styles.css";

const scenario = new URLSearchParams(location.search).get("state") ?? "results";
const response = matchingFixture();
if (scenario === "preferences" || scenario === "results") {
  response.preferences.primary_transport_mode = "PUBLIC_TRANSPORT";
  response.preferences.comparison_modes = [
    "PUBLIC_TRANSPORT",
    "CAR",
    "WALKING",
  ];
  response.preferences.slots[0]!.departure_time = "14:00:00";
  response.matches[0]!.travel!.mode = "PUBLIC_TRANSPORT";
}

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
const saved: ShortlistEntry[] =
  scenario.startsWith("shortlist") && scenario !== "shortlist-empty"
    ? [
        ...[...response.matches, ...response.nonMatches].map((value) => ({
          centreId: value.centre.centre_id,
          centre: value.centre,
          addedAt: "2026-10-16T01:00:00Z",
          matching: value,
        })),
        {
          centreId: "synthetic-hidden",
          centre: null,
          matching: null,
          addedAt: "2026-10-16T01:00:00Z",
        },
      ]
    : [];
if (scenario.startsWith("shortlist")) {
  const first = saved[0]?.centre;
  const second = saved[1]?.centre;
  if (first) {
    first.subjects_offered = ["MATHEMATICS", "ENGLISH"];
    first.offerings = [
      {
        subject: "MATHEMATICS",
        level: "P4",
        tutoringType: "GROUP",
        hourlyRate: 40,
      },
      {
        subject: "ENGLISH",
        level: "P4",
        tutoringType: "GROUP",
        hourlyRate: 45,
      },
    ];
    first.sessions = [
      { ...response.matches[0]!.session!, day: "MONDAY" },
      {
        ...response.matches[0]!.session!,
        session_id: "synthetic-english",
        subject: "ENGLISH",
        day: "TUESDAY",
      },
    ];
  }
  if (second) {
    second.name = "Synthetic Tuesday maths studio";
    second.offerings = [
      {
        subject: "MATHEMATICS",
        level: "P4",
        tutoringType: "GROUP",
        hourlyRate: 35,
      },
    ];
  }
  for (const entry of saved) entry.matching = null;
  if (saved[0])
    saved[0].foundContexts = [
      {
        id: "synthetic-detail-context",
        capturedAt: "2026-10-16T01:00:00Z",
        snapshot: { source: "DETAILS", note: "English for Emma" },
      },
    ];
}
let failedLoad = scenario === "shortlist-error";
/** Dev-only transport: every request terminates here, without authentication or writes. */
class SyntheticApi extends LessonPreviewApi {
  override async request<T>(path: string, options?: RequestInit): Promise<T> {
    if (
      path.startsWith("/shortlist/lessons") ||
      path.startsWith("/shortlist/entries/") ||
      path === "/shortlist/compare-lessons"
    )
      return super.request<T>(path, options);
    if (path.startsWith("/shortlist")) {
      if (failedLoad) {
        failedLoad = false;
        throw new Error(
          "Synthetic connection interrupted. Retry your saved list.",
        );
      }
      if (options?.method === "DELETE") {
        const index = saved.findIndex(
          (entry) => entry.centreId === path.split("/").at(-1),
        );
        if (index >= 0) saved.splice(index, 1);
        return undefined as T;
      }
      if (options?.method === "PUT") {
        const id = path.split("/").at(-1)!;
        const value = [...response.matches, ...response.nonMatches].find(
          (entry) => entry.centre.centre_id === id,
        )!;
        if (!saved.some((entry) => entry.centreId === id))
          saved.push({
            centreId: id,
            centre: value.centre,
            matching: value,
            addedAt: new Date().toISOString(),
          });
        const entry = saved.find((entry) => entry.centreId === id)!;
        const snapshot = options.body
          ? (JSON.parse(options.body as string)
              .foundUsing as FoundUsingSnapshot)
          : undefined;
        const contextAdded =
          !!snapshot &&
          !(entry.foundContexts ?? []).some(
            (context) =>
              foundUsingKey(context.snapshot) === foundUsingKey(snapshot),
          );
        if (contextAdded)
          entry.foundContexts = [
            ...(entry.foundContexts ?? []),
            {
              id: `synthetic-${entry.foundContexts?.length ?? 0}`,
              capturedAt: new Date().toISOString(),
              snapshot: snapshot!,
            },
          ];
        return {
          added: true,
          foundContexts: entry.foundContexts ?? [],
          contextAdded,
        } as T;
      }
      const withChild = path.includes("childId");
      return {
        entries: saved,
        context: withChild
          ? { child: response.child, preferences: response.preferences }
          : null,
        matchingContextState: withChild ? "AVAILABLE" : "NO_CHILD",
        needsMatchingContext: !withChild,
        matchingError: null,
      } satisfies ShortlistResponse as T;
    }
    if (path.startsWith("/centres/") && !path.startsWith("/centres?")) {
      const centre = [...response.matches, ...response.nonMatches].find(
        (entry) => entry.centre.centre_id === path.split("/").at(-1),
      )?.centre;
      return {
        centre,
        snapshot: null,
        approvalLabel: centre?.approved
          ? "Approved centre"
          : "Not platform-approved",
        providerState: "UNAVAILABLE",
      } as T;
    }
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
const api = new SyntheticApi(
  [...response.matches, ...response.nonMatches].map((e) => e.centre),
  scenario,
);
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
        scenario === "preferences"
          ? "/app/preferences"
          : scenario.startsWith("shortlist")
            ? "/app/shortlist"
            : "/app/results",
      ]}
    >
      <DiscoveryProvider>
        <ChildProvider>
          <PreferenceProvider>
            <LessonShortlistProvider>
              <main className="main-container">
                <p>
                  Synthetic UI preview · no account, provider or database access
                </p>
                <nav>
                  <Link to="/results">Results</Link> ·{" "}
                  <Link to="/shortlist">Shortlist</Link>
                </nav>
                <Routes>
                  <Route path="/centres/:id" element={<DetailsPage />} />
                  <Route path="/shortlist" element={<ShortlistPage />} />
                  <Route path="/results" element={<ResultsPage />} />
                  <Route path="/preferences" element={<PreferencesPage />} />
                </Routes>
              </main>
              <LessonCart />
            </LessonShortlistProvider>
          </PreferenceProvider>
        </ChildProvider>
      </DiscoveryProvider>
    </MemoryRouter>
  </AuthPreviewContext.Provider>,
);
