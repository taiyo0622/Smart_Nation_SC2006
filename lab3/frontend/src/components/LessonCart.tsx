/* Hallmark · component: lesson cart · genre: modern-minimal · theme: existing TuitionFinder
 * states: default · hover · focus · active · disabled · loading · error · success
 * Hallmark · pre-emit critique: P4 H4 E4 S5 R5 V4
 */
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useLessonShortlist } from "../contexts/LessonShortlistContext";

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
  const change = (id: string) => {
    const next = ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id];
    if (assigning) s.setAssignmentChildIds(next);
    else s.setCartChildIds(next);
  };
  return (
    <>
      {!!s.cart.length && (
        <aside className="lesson-cart-bar" aria-label="Lesson selection">
          <div>
            <strong>
              {s.cart.length} {s.cart.length === 1 ? "lesson" : "lessons"}{" "}
              selected
            </strong>
            <span>Choose children before saving</span>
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
              Review selection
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
              {assigning ? "Choose children" : "Review selected lessons"}
            </h2>
            <p>
              {assigning
                ? "Tags help organise this saved item."
                : "Review your lessons, then choose who they are for."}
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
                  <strong>{i.summary}</strong>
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
          <legend>Who are these lessons for?</legend>
          <p>
            Select any children, or leave unassigned. Tags do not check lesson
            suitability.
          </p>
          {s.availableChildren.map((c) => (
            <label key={c.childId}>
              <input
                type="checkbox"
                checked={ids.includes(c.childId)}
                onChange={() => change(c.childId)}
              />
              <span>{c.name}</span>
            </label>
          ))}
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
            {ids.length
              ? `${ids.length} ${ids.length === 1 ? "child" : "children"} selected`
              : "Saving as unassigned"}
          </p>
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
                : "Confirm save"}
          </button>
        </div>
      </dialog>
    </>
  );
}
