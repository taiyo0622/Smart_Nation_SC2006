import { LessonCart } from "./components/LessonCart";
import { lazy, Suspense, useState } from "react";
import {
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { Compass, GraduationCap, LogOut } from "lucide-react";
import { useAuth } from "./contexts/AuthContext";
import { useChildren } from "./contexts/ChildContext";
import { RoleGate } from "./components/RoleGate";
import { AuthContinuation } from "./components/AuthContinuation";
import { useAuthNavigation } from "./contexts/AuthNavigationContext";
import { Notice } from "./components/ui";
import { label } from "./api";

// Route-level loading keeps Leaflet and each form out of screens that do not use them.
const BrowsePage = lazy(() =>
  import("./pages/BrowsePage").then((module) => ({
    default: module.BrowsePage,
  })),
);
const AdminAccountPage = lazy(() =>
  import("./pages/AdminAccountsPage").then((module) => ({
    default: module.AdminAccountPage,
  })),
);
const AdminAccountsPage = lazy(() =>
  import("./pages/AdminAccountsPage").then((module) => ({
    default: module.AdminAccountsPage,
  })),
);
const InvitationPage = lazy(() =>
  import("./pages/InvitationPage").then((module) => ({
    default: module.InvitationPage,
  })),
);
const AuthPage = lazy(() =>
  import("./pages/AuthPage").then((module) => ({ default: module.AuthPage })),
);
const DetailsPage = lazy(() =>
  import("./pages/DetailsPage").then((module) => ({
    default: module.DetailsPage,
  })),
);
const ChildrenPage = lazy(() =>
  import("./pages/ChildrenPage").then((module) => ({
    default: module.ChildrenPage,
  })),
);
const PreferencesPage = lazy(() =>
  import("./pages/PreferencesPage").then((module) => ({
    default: module.PreferencesPage,
  })),
);
const ResultsPage = lazy(() =>
  import("./pages/ResultsPage").then((module) => ({
    default: module.ResultsPage,
  })),
);

const ShortlistPage = lazy(() =>
  import("./pages/ShortlistPage").then((module) => ({
    default: module.ShortlistPage,
  })),
);

const LessonComparisonPage = lazy(() =>
  import("./pages/LessonComparisonPage").then((m) => ({
    default: m.LessonComparisonPage,
  })),
);

/** Shared shell/navigation reads providers directly; no actor/child prop drilling. */
const CentreWorkspacePage = lazy(() =>
  import("./pages/CentreWorkspacePage").then((module) => ({
    default: module.CentreWorkspacePage,
  })),
);
const RegistrationReviewPage = lazy(() =>
  import("./pages/RegistrationReviewPage").then((module) => ({
    default: module.RegistrationReviewPage,
  })),
);
const MessagesPage = lazy(() =>
  import("./pages/MessagesPage").then((m) => ({ default: m.MessagesPage })),
);
export function App() {
  const { pathname } = useLocation();
  const { account, logout } = useAuth(),
    { children, selected, select } = useChildren();
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = useNavigate();
  const authNavigation = useAuthNavigation();
  async function leaveAccount() {
    if (authNavigation) return authNavigation.logoutToBrowse();
    setLoggingOut(true);
    setLogoutError("");
    try {
      await logout();
    } catch (failure) {
      setLogoutError(
        failure instanceof Error
          ? failure.message
          : "Logout could not reach the server. Your local session has been cleared.",
      );
    } finally {
      navigate("/", { replace: true });
      setLoggingOut(false);
    }
  }
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="site-header">
        <div className="header-inner">
          <Link className="brand" to="/">
            <span className="brand-icon">
              <GraduationCap size={24} />
            </span>
            <span>
              TuitionFinder<span className="brand-sg"> SG</span>
            </span>
          </Link>
          <nav aria-label="Main navigation">
            <NavLink to="/" end>
              <Compass size={17} />
              Find centres
            </NavLink>
            {account?.role === "PARENT" && (
              <>
                <NavLink to="/children">Children</NavLink>
                <NavLink to="/preferences">Preferences</NavLink>
                <NavLink to="/results">Results</NavLink>
                <NavLink to="/shortlist">Shortlist</NavLink>
              </>
            )}
            {account && account.role !== "PARENT" && (
              <NavLink to="/workspace">
                {account.role === "SYSTEM_ADMIN"
                  ? "Registration reviews"
                  : "My centres"}
              </NavLink>
            )}
            {account && ["PARENT", "TUITION_CENTRE"].includes(account.role) && (
              <NavLink to="/messages">Messages</NavLink>
            )}
            {account?.role === "SYSTEM_ADMIN" && (
              <NavLink to="/admin/accounts">Accounts</NavLink>
            )}
          </nav>
          <div className="account-nav">
            {account ? (
              <>
                <span>{account.display_name}</span>
                <button
                  className="icon-button"
                  title="Log out"
                  aria-label="Log out"
                  disabled={authNavigation?.signingOut ?? loggingOut}
                  onClick={() => void leaveAccount()}
                >
                  <LogOut size={18} />
                </button>
              </>
            ) : (
              <Link className="button" to="/auth">
                Log in / Register <span aria-hidden="true">↗</span>
              </Link>
            )}
          </div>
        </div>
      </header>
      {account?.role === "PARENT" &&
        selected &&
        !/^\/(?:shortlist(?:\/compare)?|messages(?:\/.*)?)\/?$/.test(
          pathname,
        ) && (
          <div className="child-strip">
            <div>
              <span>Searching for</span>
              <select
                aria-label="Selected child"
                value={selected.child_id}
                onChange={(event) => select(event.target.value)}
              >
                {children.map((child) => (
                  <option key={child.child_id} value={child.child_id}>
                    {child.name} · {child.level}
                  </option>
                ))}
              </select>
              <span>{selected.subjects.map(label).join(" · ")}</span>
              <Link to="/preferences">Change preferences →</Link>
            </div>
          </div>
        )}
      <main
        id="main-content"
        className={`main-container${pathname === "/" ? " explorer-container" : ""}`}
      >
        {(authNavigation?.logoutError || logoutError) && (
          <Notice kind="error">
            {authNavigation?.logoutError || logoutError} Local sign-out is
            complete. Some sign-out steps could not be confirmed.
          </Notice>
        )}
        <AuthContinuation />
        <Suspense fallback={<p role="status">Loading screen…</p>}>
          <Routes>
            <Route path="/" element={<BrowsePage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/invitation" element={<InvitationPage />} />
            <Route
              path="/admin/accounts"
              element={
                <RoleGate roles={["SYSTEM_ADMIN"]}>
                  <AdminAccountsPage />
                </RoleGate>
              }
            />
            <Route
              path="/admin/accounts/:id"
              element={
                <RoleGate roles={["SYSTEM_ADMIN"]}>
                  <AdminAccountPage />
                </RoleGate>
              }
            />
            <Route path="/centres/:id" element={<DetailsPage />} />
            <Route path="/places/:placeId" element={<DetailsPage />} />
            <Route
              path="/messages"
              element={
                <RoleGate roles={["PARENT", "TUITION_CENTRE"]}>
                  <MessagesPage />
                </RoleGate>
              }
            />
            <Route
              path="/messages/:id"
              element={
                <RoleGate roles={["PARENT", "TUITION_CENTRE"]}>
                  <MessagesPage />
                </RoleGate>
              }
            />
            <Route
              path="/children"
              element={
                <RoleGate roles={["PARENT"]}>
                  <ChildrenPage />
                </RoleGate>
              }
            />
            <Route
              path="/preferences"
              element={
                <RoleGate roles={["PARENT"]}>
                  <PreferencesPage />
                </RoleGate>
              }
            />
            <Route
              path="/results"
              element={
                <RoleGate roles={["PARENT"]}>
                  <ResultsPage />
                </RoleGate>
              }
            />
            <Route
              path="/shortlist/compare"
              element={
                <RoleGate roles={["PARENT"]}>
                  <LessonComparisonPage />
                </RoleGate>
              }
            />
            <Route
              path="/shortlist"
              element={
                <RoleGate roles={["PARENT"]}>
                  <ShortlistPage />
                </RoleGate>
              }
            />
            <Route
              path="/workspace/*"
              element={
                <RoleGate roles={["TUITION_CENTRE", "SYSTEM_ADMIN"]}>
                  {account?.role === "SYSTEM_ADMIN" ? (
                    <RegistrationReviewPage />
                  ) : (
                    <CentreWorkspacePage />
                  )}
                </RoleGate>
              }
            />
            <Route
              path="*"
              element={
                <Notice>
                  Page not found. <Link to="/">Return to the map</Link>.
                </Notice>
              }
            />
          </Routes>
        </Suspense>
      </main>
      <LessonCart />
      <footer className="site-footer">
        <span>TuitionFinder SG</span>
        <span>Helping every child find their next step.</span>
        <span>Singapore · SC2006</span>
      </footer>
    </>
  );
}
