import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Plus, Pencil, Check, Trash2 } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useChildren } from "../contexts/ChildContext";
import { levels, subjects, type ChildProfile } from "../types";
import { label } from "../api";
import { EmptyState, Notice, PageHeading } from "../components/ui";

/** Screen 04: local edit form; profiles and selected child live in ChildContext. */
export function ChildrenPage() {
  const { api } = useAuth(),
    { children, selected, select, reload, error: loadError } = useChildren();
  const [editingId, setEditingId] = useState<string | null>(null),
    [name, setName] = useState("");
  const [level, setLevel] = useState("P4"),
    [chosenSubjects, setChosenSubjects] = useState<string[]>(["MATHEMATICS"]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  function edit(child?: ChildProfile) {
    setEditingId(child?.child_id ?? null);
    setName(child?.name ?? "");
    setLevel(child?.level ?? "P4");
    setChosenSubjects(child?.subjects ?? ["MATHEMATICS"]);
    setError("");
    setMessage("");
    setDeleteId(null);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const child = await api.request<ChildProfile>(
        `/children${editingId ? `/${editingId}` : ""}`,
        {
          method: editingId ? "PUT" : "POST",
          body: JSON.stringify({ name, level, subjects: chosenSubjects }),
        },
        true,
      );
      await reload();
      select(child.child_id);
      setEditingId(child.child_id);
      setMessage("Child profile saved.");
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Unable to save profile",
      );
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!deleteId) return;
    setBusy(true);
    setError("");
    try {
      await api.request(
        `/children/${deleteId}`,
        { method: "DELETE", body: JSON.stringify({ confirmed: true }) },
        true,
      );
      await reload();
      edit();
      setMessage("Child profile and its preferences removed.");
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Unable to remove profile",
      );
    } finally {
      setBusy(false);
    }
  }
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
          <form onSubmit={(event) => void submit(event)}>
            <label>
              Child's name
              <input
                required
                maxLength={64}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label>
              Academic level
              <select
                value={level}
                onChange={(event) => setLevel(event.target.value)}
              >
                {levels.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <fieldset>
              <legend>Subjects · choose at least one</legend>
              <div className="checkbox-grid">
                {subjects.map((subject) => (
                  <label className="choice" key={subject}>
                    <input
                      type="checkbox"
                      checked={chosenSubjects.includes(subject)}
                      onChange={(event) =>
                        setChosenSubjects(
                          event.target.checked
                            ? [...chosenSubjects, subject]
                            : chosenSubjects.filter(
                                (value) => value !== subject,
                              ),
                        )
                      }
                    />
                    {label(subject)}
                  </label>
                ))}
              </div>
            </fieldset>
            <button
              className="primary"
              disabled={busy || !chosenSubjects.length}
            >
              Save profile
            </button>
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
          </form>
          {deleteId && (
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
                    onClick={() => void remove()}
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
