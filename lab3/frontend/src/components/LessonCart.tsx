/* Hallmark · component: lesson cart · genre: modern-minimal · theme: existing TuitionFinder
 * states: default · hover · focus · active · disabled · loading · error · success
 * Hallmark · pre-emit critique: P4 H4 E4 S5 R5 V4
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  useLessonShortlist,
  type CartLesson,
} from "../contexts/LessonShortlistContext";
import { clockTime } from "../timeDisplay";

/** One line saying what travel will be recorded with this save. */
function travelPreview(t: CartLesson["travelContext"]) {
  if (!t?.origin) return "No starting address set, so no travel is recorded.";
  const from = `From ${t.origin.address}`;
  if (!t.estimate)
    return `${from}. Journey not worked out yet; save from Results to include it.`;
  return `${from} · about ${Math.ceil(t.estimate.providerMinutes)} min${t.leaveBy ? ` · leave by ${clockTime(t.leaveBy)}` : ""}`;
}

export function ChildLessonFilter() {
  const s = useLessonShortlist();
  const choices = [
    ...new Map(
      s.entries.flatMap((e) => e.children ?? []).map((c) => [c.childId, c]),
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <label>
      For child
      <select
        value={s.childFilter}
        onChange={(e) => s.setChildFilter(e.target.value)}
      >
        <option value="">All children</option>
        <option value="unassigned">Unassigned</option>
        {choices.map((c) => (
          <option key={c.childId} value={c.childId}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}
export function LessonChildTags({ entryId }: { entryId: string }) {
  const s = useLessonShortlist();
  const entry = s.entries.find((e) => e.entryId === entryId);
  return (
    <div className="lesson-child-tags">
      <p>
        For: {entry?.children?.map((c) => c.name).join(", ") || "Unassigned"}
      </p>
      <button
        className="button"
        disabled={s.busy || s.loading}
        onClick={() => s.editChildren(entryId)}
      >
        Edit children
      </button>
    </div>
  );
}
export function LessonCart() {
  const s = useLessonShortlist(),
    dialog = useRef<HTMLDialogElement>(null);
  const assigning = !!s.assignmentEntryId,
    open = s.cartOpen || assigning;
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      if (d.showModal) {
        d.showModal();
        d.scrollTop = 0;
        d.querySelector<HTMLInputElement>("input:not(:disabled)")?.focus({
          preventScroll: true,
        });
      } else d.setAttribute("open", "");
    } else if (!open && d.open) {
      if (d.close) d.close();
      else d.removeAttribute("open");
    }
  }, [open]);
  // The page-level status line is often scrolled out of view after saving
  // from a card, so a short-lived toast confirms the save where the user is.
  const [savedToast, setSavedToast] = useState("");
  useEffect(() => {
    if (!/^(Saved to your shortlist|Journey from )/.test(s.message)) return;
    setSavedToast(s.message.replace("Saved to your shortlist", "Saved"));
    const timer = setTimeout(() => setSavedToast(""), 6000);
    return () => clearTimeout(timer);
  }, [s.message]);
  useEffect(() => {
    document.body.classList.toggle("has-lesson-cart", s.cart.length > 0);
    return () => document.body.classList.remove("has-lesson-cart");
  }, [s.cart.length]);
  const close = () => {
    if (s.busy) return;
    if (assigning) s.cancelAssignment();
    else s.setCartOpen(false);
  };
  const ids = assigning ? s.assignmentChildIds : s.cartChildIds;
  const eligibleChildren = s.availableChildren.filter(
    (child) => !s.childBlock(child.childId),
  );
  const change = (id: string) => {
    const next = ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id];
    if (assigning) s.setAssignmentChildIds(next);
    else s.setCartChildIds(next);
  };
  return (
    <>
      {savedToast && !s.cart.length && (
        <aside className="lesson-cart-toast" aria-label="Saved">
          <span>✓ {savedToast}</span>
          <Link to="/shortlist" onClick={() => setSavedToast("")}>
            View shortlist
          </Link>
          <button
            className="button"
            aria-label="Dismiss"
            onClick={() => setSavedToast("")}
          >
            ×
          </button>
        </aside>
      )}
      {!!s.cart.length && (
        <aside className="lesson-cart-bar" aria-label="Lesson selection">
          <div>
            <strong>
              {s.cart.length} {s.cart.length === 1 ? "lesson" : "lessons"}{" "}
              selected
            </strong>
            <span>Not saved yet</span>
          </div>
          <div className="lesson-cart-bar-actions">
            <button className="button" disabled={s.busy} onClick={s.clearCart}>
              Clear
            </button>
            <button
              className="button primary"
              disabled={s.busy || s.loading}
              onClick={() => {
                s.setCartOpen(true);
                void s.reloadChildren();
              }}
            >
              Review and save
            </button>
          </div>
        </aside>
      )}
      <dialog
        ref={dialog}
        className="lesson-cart-dialog"
        aria-labelledby="lesson-cart-title"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        <div className="lesson-cart-heading">
          <div>
            <h2 id="lesson-cart-title">
              {assigning
                ? "Choose children"
                : s.cart.length === 1
                  ? "Save this lesson?"
                  : `Save these ${s.cart.length} lessons?`}
            </h2>
            <p>
              {assigning
                ? "Tags help organise this saved item."
                : "Check who it's for, then save it to your shortlist."}
            </p>
          </div>
          <button
            className="button"
            disabled={s.busy}
            aria-label="Close lesson review"
            onClick={close}
          >
            Close
          </button>
        </div>
        {!assigning && (
          <ul className="lesson-cart-items">
            {s.cart.map((i) => (
              <li key={i.sessionId}>
                <div className="lesson-cart-item-heading">
                  <div>
                    <strong>{i.summary}</strong>
                    <p className="lesson-cart-travel">
                      {travelPreview(i.travelContext)}
                    </p>
                  </div>
                  <button
                    className="button"
                    disabled={s.busy}
                    onClick={() => {
                      s.removeFromCart(i.sessionId);
                      if (s.cart.length === 1) s.setCartOpen(false);
                    }}
                  >
                    Remove
                  </button>
                </div>
                <label>
                  Note · optional
                  <input
                    maxLength={200}
                    value={s.notes[i.sessionId] ?? ""}
                    disabled={s.busy}
                    onChange={(e) => s.setNote(i.sessionId, e.target.value)}
                  />
                </label>
              </li>
            ))}
          </ul>
        )}
        <fieldset disabled={s.busy} className="lesson-cart-children">
          <legend>
            {assigning || s.cart.length > 1
              ? "Who are these lessons for?"
              : "Who is this lesson for?"}
          </legend>
          <p>
            Only children at the lesson's level can be chosen. You can also
            leave it unassigned.
          </p>
          {eligibleChildren.map((c) => (
            <label key={c.childId}>
              <input
                type="checkbox"
                checked={ids.includes(c.childId)}
                onChange={() => change(c.childId)}
              />
              <span>{c.name}</span>
            </label>
          ))}
          {!!s.availableChildren.length &&
            !eligibleChildren.length &&
            !s.childrenError && (
              <p>
                No children match the selected lessons&apos; level. You can save
                unassigned.
              </p>
            )}
          {!s.availableChildren.length && !s.childrenError && (
            <p>
              No child profiles yet. You can save unassigned and tag later from
              your shortlist.{" "}
              <Link to="/children" onClick={close}>
                Manage children
              </Link>
            </p>
          )}
          {s.childrenError && (
            <p role="alert">
              {s.childrenError}{" "}
              <button
                className="button"
                onClick={() => void s.reloadChildren()}
              >
                Retry children
              </button>
            </p>
          )}
        </fieldset>
        {s.actionError && (
          <p role="alert" className="lesson-cart-error">
            {s.actionError}
          </p>
        )}
        <div className="lesson-cart-confirm">
          <p>
            {(() => {
              const chosen = ids.filter((id) => !s.childBlock(id));
              const names = s.availableChildren
                .filter((c) => chosen.includes(c.childId))
                .map((c) => c.name);
              return names.length
                ? `For ${names.join(", ")}`
                : "Saving as unassigned";
            })()}
          </p>
          <div className="lesson-cart-confirm-actions">
            {!assigning && (
              <button
                className="button"
                disabled={s.busy}
                onClick={() => s.setCartOpen(false)}
              >
                Add another lesson first
              </button>
            )}
            <button
              className="button primary"
              disabled={s.busy || s.loading || (!assigning && !s.cart.length)}
              onClick={() =>
                void (assigning ? s.confirmAssignment() : s.confirmCart())
              }
            >
              {s.busy
                ? "Saving…"
                : assigning
                  ? "Save child tags"
                  : "Save to shortlist"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
