import { useId } from "react";
import {
  foundUsingKey,
  type FoundUsingSnapshot,
} from "../../../src/domain/shortlistContext";
import { SHORTLIST_LIMIT } from "../../../src/domain/shortlist";
import { LoginLink } from "./AuthContinuation";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useShortlist } from "../contexts/ShortlistContext";
import { Notice } from "./ui";

/** Leaf identity props only; shared workflow state stays in the provider. */
export function ShortlistToggle({
  centreId,
  placeId,
  context,
}: {
  centreId?: string;
  placeId?: string;
  context?: FoundUsingSnapshot;
}) {
  const { account, loading } = useAuth();
  if (loading) return null;
  if (!account)
    return (
      <p>
        <LoginLink role="PARENT">Log in or register</LoginLink> to save this
        centre.
      </p>
    );
  if (account.role !== "PARENT" || account.status !== "ACTIVE") return null;
  return (
    <ParentToggle
      {...(centreId ? { centreId } : {})}
      {...(placeId ? { placeId } : {})}
      {...(context ? { context } : {})}
    />
  );
}
function ParentToggle({
  centreId,
  placeId,
  context,
}: {
  centreId?: string;
  placeId?: string;
  context?: FoundUsingSnapshot;
}) {
  const {
    savedId,
    toggle,
    addContext,
    notes,
    setNote,
    loaded,
    loading,
    busy,
    entries,
    reload,
  } = useShortlist();
  const noteId = useId();
  const noteKey = centreId ? `centre:${centreId}` : `place:${placeId}`;
  const note =
    notes[noteKey] ??
    (context?.source === "DETAILS" ? (context.note ?? "") : "");
  const snapshot =
    context?.source === "DETAILS"
      ? {
          source: "DETAILS" as const,
          ...(note.trim() ? { note: note.trim() } : {}),
        }
      : context;
  const saved = savedId(centreId, placeId);
  const recorded =
    !!snapshot &&
    entries
      .find((entry) => entry.centreId === saved)
      ?.foundContexts?.some(
        (item) => foundUsingKey(item.snapshot) === foundUsingKey(snapshot),
      );
  return (
    <div className="shortlist-actions">
      {context?.source === "DETAILS" && (
        <label className="shortlist-note" htmlFor={noteId}>
          Why save this centre? · optional
          <input
            id={noteId}
            maxLength={200}
            value={note}
            disabled={busy || loading}
            onChange={(event) => setNote(noteKey, event.target.value)}
            placeholder="For example: weekend English for Emma"
          />
        </label>
      )}
      {!loaded && !loading ? (
        <button className="button" onClick={() => void reload()}>
          Retry saved list
        </button>
      ) : (
        <button
          className="button"
          disabled={
            !loaded ||
            loading ||
            busy ||
            (!saved && entries.length >= SHORTLIST_LIMIT)
          }
          onClick={() => void toggle(centreId, placeId, snapshot)}
        >
          {!loaded
            ? "Checking saved centres…"
            : busy
              ? "Updating shortlist…"
              : saved
                ? "Remove from shortlist"
                : "Save to shortlist"}
        </button>
      )}
      {loaded && saved && snapshot && !recorded && (
        <button
          className="button"
          disabled={loading || busy}
          onClick={() => void addContext(centreId, placeId, snapshot)}
        >
          {snapshot.source === "DETAILS"
            ? "Save note / context"
            : "Add search context"}
        </button>
      )}
      {loaded && !saved && entries.length >= SHORTLIST_LIMIT && (
        <span className="fine-print">
          Shortlist full ({SHORTLIST_LIMIT}/{SHORTLIST_LIMIT}).{" "}
          <Link to="/shortlist">Remove a saved centre</Link> first.
        </span>
      )}
    </div>
  );
}
export function ShortlistStatus() {
  const { account } = useAuth();
  return account?.role === "PARENT" && account.status === "ACTIVE" ? (
    <ParentStatus />
  ) : null;
}
function ParentStatus() {
  const { error, actionError, message, reload, busy, loading } = useShortlist();
  return (
    <>
      {error && (
        <Notice kind="error">
          {error}{" "}
          <button
            className="inline-button"
            disabled={busy || loading}
            onClick={() => void reload()}
          >
            Retry saved list
          </button>
        </Notice>
      )}
      {actionError && (
        <Notice kind="error">
          {actionError} <Link to="/shortlist">Manage saved centres</Link> or
          retry the action.
        </Notice>
      )}
      {message && <Notice>{message}</Notice>}
    </>
  );
}
