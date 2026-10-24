import { ConversationProvider } from "../src/contexts/ConversationContext";
import { ChildProvider } from "../src/contexts/ChildContext";
import { PreferenceProvider } from "../src/contexts/PreferenceContext";
import { LessonCart } from "../src/components/LessonCart";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthPreviewContext } from "../src/contexts/AuthContext";
import { LessonShortlistProvider } from "../src/contexts/LessonShortlistContext";
import { ShortlistPage } from "../src/pages/ShortlistPage";
import { DetailsPage } from "../src/pages/DetailsPage";
import { LessonComparisonPage } from "../src/pages/LessonComparisonPage";
import { LessonPreviewApi } from "./lesson-shortlist.fixture";
import { matchingFixture } from "./matching.fixture";
import "../src/styles.css";
const centre = matchingFixture().matches[0]!.centre;
centre.name = "Synthetic Learning Studio";
centre.subjects_offered = ["MATHEMATICS", "ENGLISH"];
centre.offerings = [
  {
    subject: "MATHEMATICS",
    level: "P4",
    tutoringType: "GROUP",
    hourlyRate: 35,
  },
  { subject: "ENGLISH", level: "P4", tutoringType: "GROUP", hourlyRate: 40 },
];
const first = centre.sessions[0]!;
centre.sessions = [
  { ...first, session_id: "synthetic-monday", day: "MONDAY" },
  { ...first, session_id: "synthetic-tuesday", day: "TUESDAY" },
  {
    ...first,
    session_id: "synthetic-english",
    subject: "ENGLISH",
    day: "WEDNESDAY",
  },
];
const api = new LessonPreviewApi(
  [centre],
  new URLSearchParams(location.search).get("state") ?? "default",
);
createRoot(document.getElementById("root")!).render(
  <StrictMode>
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
      <MemoryRouter initialEntries={["/shortlist"]}>
        <ChildProvider>
          <PreferenceProvider>
            <LessonShortlistProvider>
              <ConversationProvider>
                <main className="main-container">
                  <p className="fine-print">
                    Synthetic UI preview · no account, provider or database
                    access
                  </p>
                  <nav>
                    <Link to="/shortlist">Saved lessons</Link> ·{" "}
                    <Link to={`/centres/${centre.centre_id}`}>
                      Centre lessons
                    </Link>
                  </nav>
                  <Routes>
                    <Route path="/shortlist" element={<ShortlistPage />} />
                    <Route
                      path="/shortlist/compare"
                      element={<LessonComparisonPage />}
                    />
                    <Route path="/centres/:id" element={<DetailsPage />} />
                  </Routes>
                </main>
                <LessonCart />
              </ConversationProvider>
            </LessonShortlistProvider>
          </PreferenceProvider>
        </ChildProvider>
      </MemoryRouter>
    </AuthPreviewContext.Provider>
  </StrictMode>,
);
