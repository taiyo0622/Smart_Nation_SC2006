import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { App } from "../src/App";
import { AuthPreviewContext } from "../src/contexts/AuthContext";
import { ChildProvider } from "../src/contexts/ChildContext";
import { PreferenceProvider } from "../src/contexts/PreferenceContext";
import { LessonShortlistProvider } from "../src/contexts/LessonShortlistContext";
import { ConversationProvider } from "../src/contexts/ConversationContext";
import { LessonPreviewApi } from "./lesson-shortlist.fixture";
import { matchingFixture } from "./matching.fixture";
import "../src/styles.css";
const params = new URLSearchParams(location.search),
  state = params.get("state") ?? "default",
  role = params.get("role") ?? "PARENT";
const centre = matchingFixture().matches[0]!.centre;
Object.assign(centre, {
  name: "Synthetic Learning Studio",
  address: "Fictional centre address · Singapore",
  place_id: null,
  phone_number: state === "missing" ? null : "6123 4567",
  opening_hours:
    state === "missing"
      ? null
      : { notes: "Mon–Fri: 2–9 pm\nSat: 9 am–6 pm\nSun: Closed" },
  updated_at: "2026-10-25T01:00:00Z",
  published_at: "2026-10-20T01:00:00Z",
  offering_source: "SYNTHETIC",
  approved: state !== "unapproved",
});
centre.subjects_offered = ["MATHEMATICS", "ENGLISH"];
centre.offerings = [
  {
    subject: "MATHEMATICS",
    level: "P4",
    tutoringType: "GROUP",
    hourlyRate: 35,
  },
  {
    subject: "ENGLISH",
    level: "P4",
    tutoringType: "GROUP",
    hourlyRate: 40,
    feeComments: "Synthetic materials fee note.",
  },
];
const first = centre.sessions[0]!;
const lessonDays = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
];
centre.sessions = Array.from({ length: 12 }, (_, index) => ({
  ...first,
  session_id: `synthetic-lesson-${index}`,
  subject: index % 2 ? "ENGLISH" : "MATHEMATICS",
  day: lessonDays[index % lessonDays.length]!,
  start_time: `${14 + Math.floor(index / lessonDays.length)}:00:00`,
  end_time: `${15 + Math.floor(index / lessonDays.length)}:00:00`,
}));

class DetailsPreviewApi extends LessonPreviewApi {
  private localReads = 0;
  override async request<T>(
    path: string,
    options: RequestInit = {},
  ): Promise<T> {
    if (path.startsWith("/centres/")) {
      if (state === "initial-error" && this.localReads++ < 1)
        throw new Error("Synthetic offline response");
      return {
        centre,
        regionSource: "PUBLISHED",
        approvalLabel: centre.approved
          ? "Approved centre - registration reviewed"
          : "Not approved on this platform",
        mapUrl: "https://www.google.com/maps/search/?api=1&query=Singapore",
      } as T;
    }
    if (path.startsWith("/conversations?")) return [] as T;
    if (path === "/conversations")
      throw new Error("Synthetic preview does not open real conversations");
    return super.request<T>(path, options);
  }
}
const api = new DetailsPreviewApi([centre], "cart-empty");
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthPreviewContext.Provider
      value={{
        api,
        client: null,
        session: null,
        account:
          role === "guest"
            ? null
            : {
                account_id: "synthetic-parent",
                identity_issuer: null,
                identity_subject: null,
                display_name: "Synthetic user",
                contact_email: "synthetic@example.invalid",
                role: role === "TUITION_CENTRE" ? "TUITION_CENTRE" : "PARENT",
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
        initialEntries={[`/centres/${centre.centre_id}`]}
      >
        <ChildProvider>
          <PreferenceProvider>
            <LessonShortlistProvider>
              <ConversationProvider>
                <p style={{ margin: "16px 28px" }}>
                  Synthetic UI preview · fictional data · no identity, provider
                  or database access
                </p>
                <App />
              </ConversationProvider>
            </LessonShortlistProvider>
          </PreferenceProvider>
        </ChildProvider>
      </MemoryRouter>
    </AuthPreviewContext.Provider>
  </StrictMode>,
);
