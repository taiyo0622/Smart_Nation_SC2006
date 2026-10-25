import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router-dom";
import type { SupabaseClient } from "@supabase/supabase-js";
import { App } from "../src/App";
import { AuthPreviewContext } from "../src/contexts/AuthContext";
import { AuthNavigationProvider } from "../src/contexts/AuthNavigationContext";
import { DiscoveryProvider } from "../src/contexts/DiscoveryContext";
import { ChildProvider } from "../src/contexts/ChildContext";
import { PreferenceProvider } from "../src/contexts/PreferenceContext";
import { LessonShortlistProvider } from "../src/contexts/LessonShortlistContext";
import { ConversationProvider } from "../src/contexts/ConversationContext";
import { CentreProvider } from "../src/contexts/CentreContext";
import { LessonPreviewApi } from "./lesson-shortlist.fixture";
import { matchingFixture } from "./matching.fixture";
import { ApiError } from "../src/api";
import type { Account } from "../src/types";
import "../src/styles.css";
const params = new URLSearchParams(location.search),
  setup = params.get("state") === "setup";
const fixture = matchingFixture();
class PreviewApi extends LessonPreviewApi {
  children = setup ? [] : [fixture.child];
  preferences: unknown = setup ? null : fixture.preferences;
  override async request<T>(
    path: string,
    options: RequestInit = {},
  ): Promise<T> {
    if (path.startsWith("/centres/map"))
      return {
        centres: [],
        livePlaces: [],
        mapItems: [],
        totalCount: 0,
        visibleCount: 0,
        groupCount: 0,
        providerState: "NOT_REQUESTED",
      } as T;
    if (path === "/maps/boundaries")
      return {
        type: "FeatureCollection",
        features: [],
        source: "Synthetic",
        year: 2019,
      } as T;
    if (path === "/children") {
      if (options.method === "POST") {
        const child = {
          ...fixture.child,
          ...JSON.parse(options.body as string),
        };
        this.children = [child];
        return child as T;
      }
      return this.children as T;
    }
    if (/^\/children\/[^/]+\/preferences$/.test(path)) {
      if (options.method === "PUT") {
        const data = JSON.parse(options.body as string);
        this.preferences = {
          ...fixture.preferences,
          subject: data.subject,
          budget: data.budget,
          budget_unit: data.budgetUnit,
          preferred_regions: data.preferredRegions,
          slots: data.availabilitySlots.map(
            (s: {
              day: string;
              startTime: string;
              endTime: string;
              departureTime?: string;
            }) => ({
              day: s.day,
              start_time: s.startTime,
              end_time: s.endTime,
              departure_time: s.departureTime,
            }),
          ),
        };
      }
      if (!this.preferences)
        throw new ApiError(
          404,
          "PREFERENCES_REQUIRED",
          "Save preferences first",
        );
      return this.preferences as T;
    }
    if (path.includes("/matches"))
      return { ...fixture, preferences: this.preferences } as T;
    if (path.startsWith("/conversations")) return [] as T;
    if (path === "/workspace")
      return { centres: [], drafts: [], registrations: [] } as T;
    if (path.startsWith("/centres/") && path.includes("includeProvider=false"))
      return {
        centre: this.centres[0],
        snapshot: null,
        providerState: "NOT_LINKED",
        regionSource: "PUBLISHED",
        approvalLabel: "Not approved on this platform",
        mapUrl: "https://www.google.com/maps/search/?api=1&query=Singapore",
      } as T;
    return super.request<T>(path, options);
  }
}
function Location() {
  const l = useLocation();
  return <output aria-label="Preview route">{l.pathname}</output>;
}
function Preview() {
  const [account, setAccount] = useState<Account | null>(null),
    [logoutEpoch, setLogoutEpoch] = useState(0);
  const api = useMemo(
    () => new PreviewApi([fixture.matches[0]!.centre], "cart-empty"),
    [],
  );
  const login = async () => {
    setAccount({
      account_id: "synthetic-parent",
      display_name: "Synthetic Parent",
      role: params.get("role") === "centre" ? "TUITION_CENTRE" : "PARENT",
      status: "ACTIVE",
    } as Account);
    return { error: null };
  };
  const client = {
    auth: { signInWithPassword: login, signUp: login },
  } as unknown as SupabaseClient;
  return (
    <MemoryRouter
      initialEntries={[
        params.get("target") ?? (setup ? "/results" : "/shortlist"),
      ]}
    >
      <AuthPreviewContext.Provider
        value={{
          account,
          session: null,
          client,
          api,
          loading: false,
          needsRegistration: false,
          error: "",
          reloadAccount: async () => {},
          logoutEpoch,
          logout: async () => {
            setAccount(null);
            setLogoutEpoch((v) => v + 1);
            if (params.get("state") === "logout-error")
              throw new Error("Synthetic server revocation failure");
          },
        }}
      >
        <AuthNavigationProvider>
          <DiscoveryProvider>
            <ChildProvider>
              <PreferenceProvider>
                <LessonShortlistProvider>
                  <CentreProvider>
                    <ConversationProvider>
                      <p style={{ margin: "16px 28px" }}>
                        Synthetic authentication preview · fictional data · no
                        identity/application API/database requests; public map
                        tiles may load · <Location />
                      </p>
                      <App />
                    </ConversationProvider>
                  </CentreProvider>
                </LessonShortlistProvider>
              </PreferenceProvider>
            </ChildProvider>
          </DiscoveryProvider>
        </AuthNavigationProvider>
      </AuthPreviewContext.Provider>
    </MemoryRouter>
  );
}
createRoot(document.getElementById("root")!).render(<Preview />);
