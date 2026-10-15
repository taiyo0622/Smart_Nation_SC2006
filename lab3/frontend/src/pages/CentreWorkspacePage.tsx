import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { useEffect, useRef } from "react";
import { useCentres } from "../contexts/CentreContext";
import { useAuth } from "../contexts/AuthContext";
import { CentreProfileForm } from "../components/CentreProfileForm";
import {
  CentreOfferingProvider,
  useCentreOfferingFlow,
} from "../components/CentreOfferingsEditor";
import { Notice } from "../components/ui";
import { RegistrationStatusPage } from "./RegistrationStatusPage";
import { CentreManagement } from "./CentreManagement";
import "../styles.centres.css";
import "../styles.centre-form.css";
import "../styles.workspace-review.css";

/** Registration, decisions and approved-owner lessons share context, not a wizard. */
export function CentreWorkspacePage() {
  return (
    <CentreOfferingProvider>
      <CentreWorkspaceView />
    </CentreOfferingProvider>
  );
}

function CentreWorkspaceView() {
  const state = useCentres();
  const { account } = useAuth();
  const { editor, open, remember } = useCentreOfferingFlow();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const status = pathname.endsWith("/status");
  const centres = pathname === "/workspace/centres";
  const lessons =
    pathname === "/workspace/lessons" ||
    pathname.startsWith("/workspace/centres/");
  const requestedId = params.get("centre") ?? state.centreId;
  const requestedCentre = state.workspace.centres.find(
    (c) => c.centre_id === requestedId,
  );
  const permitted =
    account?.status === "ACTIVE" &&
    account.role === "TUITION_CENTRE" &&
    requestedCentre?.approved === true &&
    requestedCentre.owner_account_id === account.account_id;
  const ready =
    permitted &&
    state.canManageLessons &&
    state.lessonMode &&
    state.centreId === requestedId;
  const blocked = state.busy || Boolean(editor);

  /** Success feedback belongs to the destination details page, not later tabs. */
  useEffect(() => {
    if (
      pathname !== "/workspace/centres/details" &&
      pathname !== "/workspace/lessons"
    )
      state.dismissNotification();
  }, [pathname]);

  /** Recheck server-loaded ownership on direct links, refresh and revocation.
   * A details-completed flag or historical APPROVED row never grants editor access. */
  useEffect(() => {
    if (pathname === "/workspace/register/lessons") {
      navigate("/workspace/status", { replace: true });
      return;
    }
    if (!lessons) {
      if (!status && !centres && state.lessonMode) state.begin();
      return;
    }
    if (state.loading) return;
    if (!permitted) navigate("/workspace/status", { replace: true });
    else if (!ready) {
      open(null);
      remember(null);
      state.begin(requestedId, true);
    }
  }, [pathname, lessons, requestedId, permitted, ready, state.loading]);

  return (
    <div className="centre-workspace">
      <header className="workspace-heading">
        <h1>Centre workspace</h1>
        <p>
          Register your centre first. Once approved, add lessons at your own
          pace.
        </p>
      </header>
      <nav
        className="workspace-tabs"
        role="tablist"
        aria-label="Centre workspace"
        onKeyDown={(e) => {
          if (
            blocked ||
            !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
          )
            return;
          e.preventDefault();
          const tabs = [
            ...e.currentTarget.querySelectorAll<HTMLAnchorElement>(
              '[role="tab"]',
            ),
          ];
          const index = tabs.indexOf(
            document.activeElement as HTMLAnchorElement,
          );
          const next =
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? tabs.length - 1
                : (index + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) %
                  tabs.length;
          tabs[next]?.focus();
          tabs[next]?.click();
        }}
      >
        <Link
          role="tab"
          aria-selected={!status && !lessons && !centres}
          tabIndex={!status && !lessons && !centres ? 0 : -1}
          aria-disabled={blocked}
          to="/workspace/register/details"
          onClick={(e) => {
            if (blocked) e.preventDefault();
            else if (state.lessonMode) state.begin();
          }}
        >
          Register centre
        </Link>
        <Link
          role="tab"
          aria-selected={status}
          tabIndex={status ? 0 : -1}
          aria-disabled={blocked}
          to="/workspace/status"
          onClick={(e) => {
            if (blocked) e.preventDefault();
          }}
        >
          Registration status
        </Link>
        <Link
          role="tab"
          aria-selected={centres || lessons}
          tabIndex={centres || lessons ? 0 : -1}
          aria-disabled={blocked}
          to="/workspace/centres"
          onClick={(e) => {
            if (blocked) e.preventDefault();
          }}
        >
          My centres
        </Link>
      </nav>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      {state.message && <p role="status">{state.message}</p>}
      {state.notification && (
        <aside className="panel publication-notice" role="status">
          <p>{state.notification}</p>
          <button onClick={state.dismissNotification}>
            Dismiss notification
          </button>
        </aside>
      )}
      {state.loading && <p role="status">Loading your centre workspace…</p>}
      {centres ? (
        <CentreManagement />
      ) : status ? (
        <RegistrationStatusPage />
      ) : lessons ? (
        ready ? (
          <CentreManagement />
        ) : (
          <Notice>Checking approved centre ownership…</Notice>
        )
      ) : (
        <>
          {params.get("claim") && (
            <section className="panel">
              <h2>Claim an existing local listing</h2>
              <p>
                Prepare its details for administrator review. Lessons are
                managed after approval.
              </p>
              <button
                disabled={blocked}
                onClick={() => void state.claim(params.get("claim")!)}
              >
                Prepare claim
              </button>
            </section>
          )}
          <CentreRegistrationDetails />
        </>
      )}
    </div>
  );
}

/** UC-10 requires only centre details and authority; submission leads directly to status. */
function CentreRegistrationDetails() {
  const state = useCentres();
  const navigate = useNavigate();
  const form = useRef<HTMLFormElement>(null);
  const pending = state.workspace.registrations.some(
    (r) => r.centre_id === state.centreId && r.status === "PENDING",
  );
  const correctionAllowed =
    !state.correction ||
    state.rejectedRegistrations.some(
      (r) => r.registration_id === state.correction?.registration_id,
    );
  useEffect(() => {
    if (state.error)
      form.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
  }, [state.fields, state.error]);
  return (
    <section className="panel centre-editor-panel">
      {(state.rejectedRegistrations.length > 0 || state.correction) &&
        (!state.centreId || state.correction) && (
          <section className="registration-correction">
            <label className="status-filter">
              Registration to submit
              <select
                disabled={state.busy || state.loading}
                value={state.correction?.registration_id ?? "NEW"}
                onChange={(e) => {
                  if (e.target.value === "NEW") state.begin();
                  else state.startCorrection(e.target.value);
                }}
              >
                <option value="NEW">New registration</option>
                <optgroup label="Correct a rejected registration">
                  {state.rejectedRegistrations.map((r) => (
                    <option key={r.registration_id} value={r.registration_id}>
                      {r.submitted_profile.name ?? "Unnamed centre"} · Version{" "}
                      {r.version}
                    </option>
                  ))}
                  {state.correction && !correctionAllowed && (
                    <option value={state.correction.registration_id} disabled>
                      Selected application — no longer eligible
                    </option>
                  )}
                </optgroup>
              </select>
            </label>
            {state.correction && (
              <aside
                className="correction-reason"
                role="note"
                aria-label="Previous decision"
              >
                <h3>Correcting version {state.correction.version}</h3>
                <p>
                  <strong>Rejection reason: </strong>
                  {state.correction.decision_reason?.trim() ||
                    "No reason provided"}
                </p>
                <p>
                  Your correction will be submitted as a new version for review.
                  The previous decision remains in Registration status.
                </p>
                {!correctionAllowed && (
                  <Notice>
                    This application’s status or ownership changed. Refresh
                    registration status before continuing.
                  </Notice>
                )}
              </aside>
            )}
          </section>
        )}
      <h2>Centre details</h2>
      <p>
        Tell us about your centre and your authority to manage it. No lessons or
        fees are needed for registration.
      </p>
      <form
        ref={form}
        className="centre-details-form"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          if (!pending && state.validateDetails() && (await state.save(true)))
            navigate("/workspace/status");
        }}
      >
        <CentreProfileForm />
        {pending && (
          <Notice>
            An application is awaiting review. You cannot submit another version
            until a decision has been made.
          </Notice>
        )}
        <div className="button-row">
          <button
            type="submit"
            className="primary"
            disabled={
              state.busy || state.loading || pending || !correctionAllowed
            }
          >
            {state.correction ? "Resubmit registration" : "Submit registration"}
          </button>
          <button
            type="button"
            disabled={state.busy}
            onClick={() => {
              state.cancel();
              navigate("/workspace/status");
            }}
          >
            Cancel editing
          </button>
        </div>
      </form>
    </section>
  );
}
