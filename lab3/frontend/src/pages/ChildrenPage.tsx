import "../styles.child-editor.css";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Check,
  CircleCheck,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useChildren } from "../contexts/ChildContext";
import { isPrimaryLevel, levels, subjects, subjectsForLevel } from "../types";
import { label } from "../api";
import { EmptyState, Notice, PageHeading } from "../components/ui";

/** Hallmark · component: child validation · modern-minimal · existing blue/Inter
 * macrostructure: skipped · pre-emit critique: P4 H4 E4 S5 R5 V4 */
export function ChildrenPage() {
  const {
    children,
    selected,
    select,
    error: loadError,
    loaded,
    editor,
  } = useChildren();
  const { id: editingId, draft, fields, error, message, busy } = editor;
  const { name, level, subjects: chosenSubjects } = draft;
  const [deleteId, setDeleteId] = useState<string | null>(null);
  // The form only opens when asked for (Add child / Edit), except for a
  // first-time parent with no children, who has nothing else to do here.
  const [formOpen, setFormOpen] = useState(false);
  // Set after a successful save; the editor then holds the saved child's id.
  const [justSaved, setJustSaved] = useState(false);
  const formRef = useRef<HTMLElement>(null);
  const prefix = useId();
  const firstChild = loaded !== false && !loadError && !children.length;
  const showForm = formOpen || firstChild;
  const nextStepRef = useRef<HTMLElement>(null);
  const saved = justSaved
    ? children.find((child) => child.child_id === editingId)
    : undefined;
  // "＋ Add a child" in the child bar links here with ?add=1.
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (params.get("add") !== "1" || !loaded) return;
    edit();
    setParams({}, { replace: true });
  }, [params, loaded]);
  // After adding a child, bring the "next: preferences" card into view.
  useEffect(() => {
    if (saved)
      nextStepRef.current?.scrollIntoView?.({
        block: "nearest",
        behavior: "smooth",
      });
  }, [saved?.child_id]);
  useEffect(() => {
    if (formOpen)
      formRef.current?.scrollIntoView?.({
        block: "nearest",
        behavior: "smooth",
      });
  }, [formOpen, editingId]);
  function edit(child?: (typeof children)[number]) {
    editor.begin(child);
    setDeleteId(null);
    setJustSaved(false);
    setFormOpen(true);
  }
  function close() {
    editor.cancel();
    setDeleteId(null);
    setFormOpen(false);
  }
  // Subjects for this level, plus any already ticked so they can be unticked.
  const subjectChoices = subjects.filter(
    (subject) =>
      subjectsForLevel(level).includes(subject) ||
      chosenSubjects.includes(subject),
  );
  const fieldError = (key: string) =>
    Object.entries(fields)
      .filter(([path]) => path === key || path.startsWith(key + "."))
      .map(([, message]) => message)
      .join(" ");
  const errorProps = (key: string) => ({
    "aria-invalid": !!fieldError(key),
    "aria-describedby": fieldError(key) ? `${prefix}-${key}` : undefined,
  });
  const showError = (key: string) =>
    fieldError(key) ? (
      <p className="field-error" id={`${prefix}-${key}`}>
        {fieldError(key)}
      </p>
    ) : null;
  return (
    <>
      <PageHeading
        eyebrow="A search with someone in mind"
        title="Child profiles"
        description="Keep their learning needs at the heart of every search."
        action={
          <button
            className="primary"
            onClick={() => edit()}
            disabled={busy || (showForm && !editingId)}
          >
            <Plus size={17} />
            Add child
          </button>
        }
      />
      {(error || loadError) && (
        <Notice kind="error">{error || loadError}</Notice>
      )}
      {message && !saved && <Notice>{message}</Notice>}
      {saved && !showForm && (
        <section
          className="panel child-next-step"
          aria-live="polite"
          ref={nextStepRef}
        >
          <CircleCheck size={22} aria-hidden="true" />
          <div>
            <h2>{saved.name} is saved</h2>
            <p>
              Next, tell us what {saved.name} needs: subject, area, budget and
              when they are free. We use it to find matching lessons.
            </p>
          </div>
          <Link
            className="button primary"
            to="/preferences"
            onClick={() => select(saved.child_id)}
          >
            Set {saved.name}'s preferences
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
      )}
      <div className={showForm ? "two-column" : "children-layout"}>
        <section>
          <div className="profile-list">
            {children.map((child) => (
              <article
                key={child.child_id}
                className={`panel profile-card ${selected?.child_id === child.child_id ? "selected" : ""}`}
              >
                <div className="card-heading">
                  <h2>{child.name}</h2>
                  <span className="badge neutral">{child.level}</span>
                </div>
                <p>{child.subjects.map(label).join(" · ")}</p>
                <div className="button-row">
                  <Link
                    className="button"
                    to="/preferences"
                    onClick={() => select(child.child_id)}
                  >
                    <SlidersHorizontal size={15} aria-hidden="true" />
                    Search preferences
                  </Link>
                  <button onClick={() => select(child.child_id)}>
                    {selected?.child_id === child.child_id && (
                      <Check size={16} />
                    )}{" "}
                    {selected?.child_id === child.child_id
                      ? "Selected"
                      : "Select child"}
                  </button>
                  <button
                    className="text-button"
                    onClick={() => edit(child)}
                    disabled={busy}
                  >
                    <Pencil size={15} />
                    Edit
                  </button>
                </div>
              </article>
            ))}
          </div>
          {!children.length && (
            <EmptyState title="Let's start with your child">
              Add their name, level and subjects. Next you'll set what they
              need, and we'll find matching lessons.
            </EmptyState>
          )}
        </section>
        {showForm && (
          <section className="panel child-editor" ref={formRef}>
            <div className="child-editor-heading">
              <h2>{editingId ? "Edit child profile" : "Add a child"}</h2>
              {!firstChild && (
                <button
                  type="button"
                  className="text-button"
                  aria-label="Close"
                  disabled={busy}
                  onClick={close}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              )}
            </div>
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                const adding = !editingId;
                void editor.save().then((ok) => {
                  if (!ok) return;
                  setFormOpen(false);
                  // A new child's next step is their preferences; an edit just
                  // shows the usual saved message.
                  setJustSaved(adding);
                });
              }}
            >
              <fieldset disabled={busy} className="child-editor-fields">
                <label>
                  Child's name
                  <input
                    required
                    maxLength={64}
                    value={name}
                    {...errorProps("name")}
                    onChange={(event) =>
                      editor.change({ ...draft, name: event.target.value })
                    }
                  />
                </label>
                {showError("name")}
                <label>
                  Academic level
                  <select
                    value={level}
                    {...errorProps("level")}
                    onChange={(event) => {
                      const next = event.target.value as typeof level;
                      // Moving to a primary level drops secondary-only subjects.
                      const kept = chosenSubjects.filter((subject) =>
                        (subjectsForLevel(next) as readonly string[]).includes(
                          subject,
                        ),
                      );
                      editor.change({
                        ...draft,
                        level: next,
                        subjects: kept,
                      });
                    }}
                  >
                    {levels.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
                {showError("level")}
                <fieldset {...errorProps("subjects")}>
                  <legend>Subjects · choose at least one</legend>
                  {isPrimaryLevel(level) && (
                    <p className="field-hint">
                      Primary levels take English, Mathematics, Science and
                      mother tongue languages.
                    </p>
                  )}
                  <div className="checkbox-grid">
                    {subjectChoices.map((subject) => (
                      <label className="choice" key={subject}>
                        <input
                          type="checkbox"
                          checked={chosenSubjects.includes(subject)}
                          onChange={(event) =>
                            editor.change({
                              ...draft,
                              subjects: event.target.checked
                                ? [...chosenSubjects, subject]
                                : chosenSubjects.filter(
                                    (value) => value !== subject,
                                  ),
                            })
                          }
                        />
                        {label(subject)}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {showError("subjects")}
                <div className="button-row">
                  <button className="primary" disabled={busy}>
                    {busy ? "Saving…" : "Save profile"}
                  </button>
                  {!firstChild && (
                    <button type="button" disabled={busy} onClick={close}>
                      Cancel
                    </button>
                  )}
                </div>
                {editingId && (
                  <button
                    type="button"
                    className="text-button danger"
                    onClick={() => setDeleteId(editingId)}
                    disabled={busy}
                  >
                    <Trash2 size={15} />
                    Delete profile
                  </button>
                )}
              </fieldset>
            </form>
            {deleteId && deleteId === editingId && (
              <div className="notice error">
                <div>
                  <h3>Delete this child profile?</h3>
                  <p>
                    Saved preferences and availability for this child will also
                    be removed. This cannot be undone.
                  </p>
                  <div className="button-row">
                    <button onClick={() => setDeleteId(null)} disabled={busy}>
                      Keep profile
                    </button>
                    <button
                      className="danger"
                      onClick={() =>
                        void editor.remove(deleteId).then((removed) => {
                          if (!removed) return;
                          setDeleteId(null);
                          setFormOpen(false);
                        })
                      }
                      disabled={busy}
                    >
                      Confirm deletion
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </>
  );
}
