import "../styles.child-editor.css";
import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Pencil, Check, Trash2 } from "lucide-react";
import { useChildren } from "../contexts/ChildContext";
import { levels, subjects } from "../types";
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
    editor,
  } = useChildren();
  const { id: editingId, draft, fields, error, message, busy } = editor;
  const { name, level, subjects: chosenSubjects } = draft;
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const prefix = useId();
  function edit(child?: (typeof children)[number]) {
    editor.begin(child);
    setDeleteId(null);
  }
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
          <button onClick={() => edit()} disabled={busy}>
            <Plus size={17} />
            Add child
          </button>
        }
      />
      {(error || loadError) && (
        <Notice kind="error">{error || loadError}</Notice>
      )}
      {message && <Notice>{message}</Notice>}
      <div className="two-column">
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
              Add a profile to set preferences and find matching centres.
            </EmptyState>
          )}
          {selected && (
            <Link className="button primary" to="/preferences">
              Set preferences for {selected.name} →
            </Link>
          )}
        </section>
        <section className="panel">
          <h2>{editingId ? "Edit child profile" : "Add a child"}</h2>
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void editor.save();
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
                  onChange={(event) =>
                    editor.change({
                      ...draft,
                      level: event.target.value as typeof level,
                    })
                  }
                >
                  {levels.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              {showError("level")}
              <fieldset {...errorProps("subjects")}>
                <legend>Subjects · choose at least one</legend>
                <div className="checkbox-grid">
                  {subjects.map((subject) => (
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
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    editor.cancel();
                    setDeleteId(null);
                  }}
                >
                  Cancel edits
                </button>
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
                  Saved preferences and availability for this child will also be
                  removed. This cannot be undone.
                </p>
                <div className="button-row">
                  <button onClick={() => setDeleteId(null)} disabled={busy}>
                    Cancel
                  </button>
                  <button
                    className="danger"
                    onClick={() =>
                      void editor.remove(deleteId).then((removed) => {
                        if (removed) setDeleteId(null);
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
      </div>
    </>
  );
}
