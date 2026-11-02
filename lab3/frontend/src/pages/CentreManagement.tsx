import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useCentres } from "../contexts/CentreContext";
import { useAuth } from "../contexts/AuthContext";
import {
  CentreOfferingsOverview,
  CentreOfferingsEditor,
  useCentreOfferingFlow,
} from "../components/CentreOfferingsEditor";
import { CentreProfileForm } from "../components/CentreProfileForm";
import { label } from "../api";
import { ArrowLeft, Plus, Pencil, Copy, ArrowUpRight } from "lucide-react";

/** Import selection belongs to the destination workflow, not to individual cards. */
const ImportContext = createContext<{
  source: string;
  select(value: string): void;
} | null>(null);
function ImportProvider({ children }: { children: ReactNode }) {
  const [source, select] = useState("");
  return (
    <ImportContext.Provider value={{ source, select }}>
      {children}
    </ImportContext.Provider>
  );
}

/** Owned approved centres are separate from immutable registration-history rows.
 * Approval permits management; actual public visibility is shown independently. */
export function CentreManagement() {
  const state = useCentres();
  const { account } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { editor, open, remember, announce } = useCentreOfferingFlow();
  const centres = state.workspace.centres.filter(
    (c) => c.approved && c.owner_account_id === account?.account_id,
  );
  const centre = centres.find((c) => c.centre_id === state.centreId);
  const list = pathname === "/workspace/centres";
  const entry = pathname.endsWith("/lesson-entry");
  const importing = pathname.endsWith("/import");
  const editingDetails = pathname.endsWith("/edit");
  const detailsUrl = `/workspace/centres/details?centre=${encodeURIComponent(state.centreId)}`;
  const target = (id: string) =>
    `/workspace/centres/details?centre=${encodeURIComponent(id)}`;
  const editorSeen = useRef(false);

  /** Card editing uses the same context buffer on a dedicated page, not a second form. */
  useEffect(() => {
    if (entry) {
      if (editor) editorSeen.current = true;
      else if (editorSeen.current) {
        editorSeen.current = false;
        navigate(detailsUrl);
      } else open({ subject: "", level: "P1" });
    } else editorSeen.current = false;
    if (!list && !entry && !importing && !editingDetails && editor)
      navigate(
        `/workspace/centres/lesson-entry?centre=${encodeURIComponent(state.centreId)}`,
      );
  }, [editor, list, entry, importing, editingDetails, state.centreId]);

  if (list)
    return (
      <section className="panel workspace-table-panel">
        <div className="status-heading">
          <div>
            <h2>My centres</h2>
            <p>
              Your approved centres, including those not yet visible to parents.
            </p>
          </div>
          <button
            disabled={state.busy || state.loading}
            onClick={() => void state.reload()}
          >
            Refresh centres
          </button>
        </div>
        <div className="workspace-table-frame">
          <table className="registration-table centres-table">
            <caption>Approved centres you manage</caption>
            <thead>
              <tr>
                <th scope="col">Centre</th>
                <th scope="col">Visibility</th>
                <th scope="col">Manage</th>
              </tr>
            </thead>
            <tbody>
              {centres.map((c) => (
                <tr key={c.centre_id}>
                  <td data-label="Centre">
                    <strong>{c.name}</strong>
                    <small>{c.address}</small>
                  </td>
                  <td data-label="Visibility">
                    <span
                      className="visibility-badge"
                      data-visible={c.is_public}
                    >
                      {c.is_public ? "Visible" : "Not visible"}
                    </span>
                    {!c.is_public && <small>No published lessons</small>}
                  </td>
                  <td data-label="Manage">
                    <Link
                      className="table-row-action"
                      aria-disabled={state.busy}
                      to={target(c.centre_id)}
                      onClick={(e) => {
                        if (state.busy) {
                          e.preventDefault();
                          return;
                        }
                        open(null);
                        remember(null);
                        announce("");
                        state.begin(c.centre_id, true);
                      }}
                    >
                      View centre
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              ))}
              {!centres.length && (
                <tr>
                  <td colSpan={3}>
                    {state.loading
                      ? "Loading centres…"
                      : "No approved centres yet. Your application decisions appear in Registration status."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    );
  if (!centre || !state.canManageLessons)
    return <p role="status">Checking approved centre ownership…</p>;
  const back = () => {
    open(null);
    navigate(detailsUrl);
  };
  if (entry)
    return (
      <section className="panel centre-editor-panel">
        <h2>
          {editor?.offering ? "Edit offered lesson" : "Add offered lessons"} ·{" "}
          {centre.name}
        </h2>
        <p>
          Changes stay private and unsaved until you publish from centre
          details.
        </p>
        <div className="centre-form">
          <CentreOfferingsEditor standalone />
        </div>
        <button disabled={state.busy} onClick={back}>
          {editor ? "Cancel and return to centre" : "Return to centre details"}
        </button>
      </section>
    );
  if (editingDetails)
    return (
      <section className="panel centre-editor-panel centre-details-editor-panel">
        <h2>Edit centre details · {centre.name}</h2>
        <p>
          Centre name and address are shown for reference. Changes to the
          contact details below take effect as soon as you save.
        </p>
        {state.error && <p role="alert">{state.error}</p>}
        <form
          className="centre-form"
          noValidate
          onSubmit={async (event) => {
            event.preventDefault();
            if (await state.saveCentreDetails()) navigate(detailsUrl);
          }}
        >
          <CentreProfileForm editMode />
          <div className="button-row">
            <button
              type="submit"
              className="primary"
              disabled={state.busy}
            >
              Save changes
            </button>
            <button
              type="button"
              disabled={state.busy}
              onClick={() => {
                state.begin(centre.centre_id, true);
                navigate(detailsUrl);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      </section>
    );
  if (importing)
    return (
      <ImportProvider key={centre.centre_id}>
        <ImportLessons />
      </ImportProvider>
    );
  return (
    <section className="panel centre-editor-panel centre-management-details">
      <header className="centre-management-header">
        <Link
          className="centre-back-link"
          to="/workspace/centres"
          onClick={(e) => {
            if (state.busy) e.preventDefault();
          }}
          aria-disabled={state.busy}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Back to My centres
        </Link>
        <div className="centre-title-row">
          <h2>{centre.name}</h2>
          <p className="centre-visibility" data-visible={centre.is_public}>
            <span aria-hidden="true" className="visibility-dot" />
            {centre.is_public
              ? "Visible to parents"
              : "Not visible — no published lessons"}
          </p>
        </div>
        <nav className="centre-management-actions" aria-label="Centre actions">
          <button
            disabled={state.busy}
            onClick={() => {
              state.begin(centre.centre_id, true);
              navigate(
                `/workspace/centres/edit?centre=${encodeURIComponent(centre.centre_id)}`,
              );
            }}
          >
            <Pencil size={16} aria-hidden="true" />
            Edit centre details
          </button>
          <button
            className="centre-action-primary"
            disabled={state.busy}
            onClick={() => {
              open({ subject: "", level: "P1" });
              navigate(
                `/workspace/centres/lesson-entry?centre=${encodeURIComponent(centre.centre_id)}`,
              );
            }}
          >
            <Plus size={16} aria-hidden="true" />
            Add offered lessons
          </button>
          <Link
            to={`/workspace/centres/import?centre=${encodeURIComponent(centre.centre_id)}`}
            aria-disabled={state.busy}
            onClick={(e) => {
              if (state.busy) e.preventDefault();
            }}
          >
            <Copy size={16} aria-hidden="true" />
            Import lessons
          </Link>
          {centre.is_public && (
            <Link
              to={`/centres/${centre.centre_id}`}
              aria-disabled={state.busy}
              onClick={(e) => {
                if (state.busy) e.preventDefault();
              }}
            >
              View public listing
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          )}
        </nav>
      </header>
      <section className="review-section" aria-label="Centre details">
        <h3>Centre details</h3>
        <dl className="review-facts">
          {[
            ["Address", state.draft.address],
            ["Postal code", state.draft.postalCode],
            ["Contact email", state.draft.contactEmail],
            ["Telephone", state.draft.phoneNumber],
            ["Business identifier", state.draft.businessIdentifier],
            [
              "Region",
              state.draft.region ? label(state.draft.region) : undefined,
            ],
          ].map(([title, value]) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{value || "Not supplied"}</dd>
            </div>
          ))}
        </dl>
        {state.draft.description && <p>{state.draft.description}</p>}
      </section>
      <CentreOfferingsOverview />
      <div className="button-row">
        <button
          className="primary"
          disabled={state.busy || state.loading || Boolean(editor)}
          onClick={async () => {
            if (await state.save(false, true))
              navigate(detailsUrl, { replace: true });
          }}
        >
          Publish offered lessons
        </button>
      </div>
    </section>
  );
}

/** Confirmation replaces the destination buffer as a whole, never merges lessons.
 * A warning is also shown for published data even when its draft is empty. The
 * selected pair is named at the action; changing source updates the warning. */
function ImportLessons() {
  const state = useCentres();
  const { account } = useAuth();
  const { source, select } = useContext(ImportContext)!;
  const { open, remember, announce } = useCentreOfferingFlow();
  const navigate = useNavigate();
  const destination = state.workspace.centres.find(
    (c) => c.centre_id === state.centreId,
  )!;
  const sources = state.workspace.centres.filter(
    (c) =>
      c.centre_id !== state.centreId &&
      c.approved &&
      c.owner_account_id === account?.account_id &&
      c.offerings?.length,
  );
  const selected = sources.find((c) => c.centre_id === source);
  const nonempty = Boolean(
    state.draft.offerings?.length ||
    state.draft.sessions?.length ||
    destination.profile_data?.offerings?.length ||
    destination.profile_data?.sessions?.length ||
    destination.offerings?.length ||
    destination.sessions.length,
  );
  const detailsUrl = `/workspace/centres/details?centre=${encodeURIComponent(state.centreId)}`;
  return (
    <section
      className="panel centre-editor-panel lesson-import-page"
      aria-busy={state.busy}
    >
      <h2>Import lessons · {destination.name}</h2>
      <p>
        Copy published lessons, hourly fees, comments and recurring times from
        another approved centre you manage. The source stays unchanged.
      </p>
      {!sources.length ? (
        <p className="import-empty">
          No other approved centre has published lessons to import.
        </p>
      ) : (
        <label className="import-source-field">
          Import from centre
          <select
            disabled={state.busy}
            value={selected ? source : ""}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Choose a centre</option>
            {sources.map((c) => (
              <option key={c.centre_id} value={c.centre_id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {selected && (
        <section
          className="import-warning"
          role="note"
          aria-label="Import confirmation"
        >
          <h3>
            {nonempty
              ? "Import will overwrite this centre’s lessons"
              : "Import lessons into this centre"}
          </h3>
          <p>
            Copy from <strong>{selected.name}</strong> to{" "}
            <strong>{destination.name}</strong>.
          </p>
          <p>
            {nonempty
              ? "This centre already has a lesson draft or published listings. Importing replaces its editable lessons and schedule. "
              : "The copied lessons will become editable, unsaved changes. "}
            Your published listings stay unchanged until you publish. The source
            centre will not change.
          </p>
          <button
            className="primary"
            disabled={state.busy}
            onClick={async () => {
              if (await state.importLessons(selected.centre_id, nonempty)) {
                open(null);
                remember(null);
                announce("");
                navigate(detailsUrl);
              }
            }}
          >
            {state.busy
              ? "Importing…"
              : nonempty
                ? "Overwrite and import"
                : "Import lessons"}
          </button>
        </section>
      )}
      <button
        className="import-cancel"
        disabled={state.busy}
        onClick={() => navigate(detailsUrl)}
      >
        Cancel import
      </button>
    </section>
  );
}
