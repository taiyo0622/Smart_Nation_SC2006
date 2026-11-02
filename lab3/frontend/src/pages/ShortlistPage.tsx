import { timeRange } from "../timeDisplay";
import { ChildLessonFilter, LessonChildTags } from "../components/LessonCart";
import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  useLessonShortlist,
  type LessonEntry,
} from "../contexts/LessonShortlistContext";
import { FoundUsingTags } from "../components/FoundUsingTags";
import { Notice, PageHeading, EmptyState } from "../components/ui";
import { label } from "../api";
import { useOptionalChildren } from "../contexts/ChildContext";
import { useOptionalPreferences } from "../contexts/PreferenceContext";

const MAX_COMPARE = 4;
const lessonOf = (e: LessonEntry) => e.lesson ?? e.savedLesson;
/** Lessons that can still be compared (not centre-only, still offered). */
const comparable = (e: LessonEntry) =>
  e.kind === "LESSON" && !!e.lesson && !e.unavailable;

/**
 * Saved lessons grouped by subject and academic year, the unit comparison works
 * in. Centre-only and no-longer-offered saves without lesson details go last.
 */
function groupBySubjectYear(entries: LessonEntry[]) {
  const groups = new Map<
    string,
    { key: string; title: string; entries: LessonEntry[] }
  >();
  for (const e of entries) {
    const l = lessonOf(e);
    const key = l ? `${l.subject}:${l.level}` : "other";
    const title = l ? `${label(l.subject)} · ${l.level}` : "Centre-only saves";
    if (!groups.has(key)) groups.set(key, { key, title, entries: [] });
    groups.get(key)!.entries.push(e);
  }
  return [...groups.values()].sort((a, b) =>
    a.key === "other"
      ? 1
      : b.key === "other"
        ? -1
        : a.title.localeCompare(b.title),
  );
}

export function ShortlistPage() {
  const s = useLessonShortlist(),
    navigate = useNavigate(),
    filtering = !!(s.childFilter || s.subject || s.year || s.day);
  // The search Results currently shows, so a group can link back to it.
  const searchChild = useOptionalChildren()?.selected ?? null;
  const searchSubject = useOptionalPreferences()?.saved?.subject;
  const inResults = (key: string) =>
    !!searchChild && key === `${searchSubject}:${searchChild.level}`;
  const selectedEntries = s.selected.flatMap((id) => {
    const e = s.entries.find((x) => x.entryId === id);
    return e ? [e] : [];
  });
  const target = selectedEntries[0] && lessonOf(selectedEntries[0]);
  /** Why a lesson cannot be added to the current comparison, or null. */
  const compareBlock = (e: LessonEntry): string | null => {
    if (s.selected.includes(e.entryId) || !target) return null;
    const l = lessonOf(e)!;
    if (l.subject !== target.subject || l.level !== target.level)
      return `Can only be compared with other ${label(target.subject)} ${target.level} lessons`;
    if (s.selected.length >= MAX_COMPARE)
      return `Up to ${MAX_COMPARE} lessons can be compared at once`;
    return null;
  };
  const trayOpen = s.loaded && s.selected.length > 0;
  useEffect(() => {
    document.body.classList.toggle("has-compare-tray", trayOpen);
    return () => document.body.classList.remove("has-compare-tray");
  }, [trayOpen]);
  const compareGroup = (ids: string[]) => {
    s.selectOnly(ids);
    navigate("/shortlist/compare");
  };
  return (
    <>
      <PageHeading
        eyebrow="Keep your lesson options close"
        title="Your saved lessons"
        description="Lessons are grouped by subject and year. Compare up to four lessons from the same group side by side."
        action={
          <div className="button-row">
            {searchChild && (
              <Link className="button" to="/results">
                Back to results
              </Link>
            )}
            <button
              className="button"
              disabled={s.loading || s.busy}
              onClick={() => void s.reload()}
            >
              Refresh saved lessons
            </button>
          </div>
        }
      />
      {s.error && (
        <Notice kind="error">
          {s.error} <button onClick={() => void s.reload()}>Retry</button>
        </Notice>
      )}
      {s.actionError && <Notice kind="error">{s.actionError}</Notice>}
      {s.message && <Notice>{s.message}</Notice>}
      {s.loading && <p role="status">Loading saved lessons…</p>}
      {s.loaded && (
        <>
          <p>{s.entries.length}/20 items saved</p>
          {s.entries.length >= 20 && (
            <Notice>
              Your shortlist is full. Remove an item or choose a lesson for a
              centre-only save.
            </Notice>
          )}
          <div className="panel shortlist-toolbar">
            <ChildLessonFilter />
            <label>
              Subject
              <select
                value={s.subject}
                onChange={(e) => s.setSubject(e.target.value)}
              >
                <option value="">All subjects</option>
                {s.subjects.map((v) => (
                  <option key={v} value={v}>
                    {label(v)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Academic year
              <select
                value={s.year}
                onChange={(e) => s.setYear(e.target.value)}
              >
                <option value="">All years</option>
                {s.years.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Lesson day
              <select value={s.day} onChange={(e) => s.setDay(e.target.value)}>
                <option value="">All days</option>
                {s.lessonDays.map((v) => (
                  <option key={v} value={v}>
                    {label(v)}
                  </option>
                ))}
              </select>
            </label>
            {filtering && (
              <button className="button" onClick={s.clearFilters}>
                Clear filters
              </button>
            )}
          </div>
          {!s.entries.length ? (
            <EmptyState title="No saved lessons yet">
              <Link to="/">Explore centres</Link> and open a centre to choose
              its lessons.
            </EmptyState>
          ) : !s.visibleEntries.length ? (
            <EmptyState title="No lessons match these filters">
              <button className="button" onClick={s.clearFilters}>
                Clear filters
              </button>
            </EmptyState>
          ) : (
            groupBySubjectYear(s.visibleEntries).map((group) => {
              const ready = group.entries.filter(comparable);
              return (
                <section
                  className="shortlist-group"
                  key={group.key}
                  aria-label={group.title}
                >
                  <div className="shortlist-group-heading">
                    <div>
                      <h2>{group.title}</h2>
                      <p>
                        {group.entries.length}{" "}
                        {group.entries.length === 1 ? "lesson" : "lessons"}
                        {group.key !== "other" &&
                          ready.length < 2 &&
                          " · Save another to compare"}
                        {ready.length > MAX_COMPARE &&
                          ` · Tick up to ${MAX_COMPARE} to compare`}
                      </p>
                    </div>
                    <div className="button-row">
                      {inResults(group.key) && ready.length < MAX_COMPARE && (
                        <Link className="button" to="/results">
                          Find more in Results
                        </Link>
                      )}
                      {ready.length >= 2 && ready.length <= MAX_COMPARE && (
                        <button
                          className="button primary"
                          disabled={s.busy || s.loading}
                          onClick={() =>
                            compareGroup(ready.map((e) => e.entryId))
                          }
                        >
                          Compare these {ready.length}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="results-grid shortlist-grid">
                    {group.entries.map((e) => (
                      <SavedLessonCard
                        key={e.entryId}
                        entry={e}
                        block={compareBlock(e)}
                      />
                    ))}
                  </div>
                </section>
              );
            })
          )}
          {!!s.selected.length && (
            <aside className="compare-tray" aria-label="Lessons to compare">
              <div>
                <strong>
                  {target
                    ? `${label(target.subject)} · ${target.level}`
                    : "Comparison"}{" "}
                  · {s.selected.length} of {MAX_COMPARE}
                </strong>
                <span>
                  {s.selected.length < 2
                    ? "Choose at least one more lesson from this group"
                    : selectedEntries
                        .map((e) => e.centre?.name ?? lessonOf(e)?.centreName)
                        .join(" · ")}
                </span>
              </div>
              <div className="compare-tray-actions">
                <button className="button" onClick={s.clearSelection}>
                  Clear selection
                </button>
                {s.selected.length >= 2 && (
                  <Link className="button primary" to="/shortlist/compare">
                    Compare lessons ({s.selected.length})
                  </Link>
                )}
              </div>
            </aside>
          )}
        </>
      )}
    </>
  );
}

function SavedLessonCard({
  entry: e,
  block,
}: {
  entry: LessonEntry;
  block: string | null;
}) {
  const s = useLessonShortlist();
  const l = lessonOf(e);
  const chosen = s.selected.includes(e.entryId);
  return (
    <article
      className={`panel matching-card${chosen ? " compare-chosen" : ""}${block ? " compare-incompatible" : ""}`}
    >
      <span className="badge neutral">
        {e.kind === "CENTRE"
          ? "Centre-only save — choose a lesson"
          : e.unavailable
            ? "Lesson no longer offered"
            : e.changed
              ? "Lesson changed since saving"
              : "Saved lesson"}
      </span>
      <h2>{e.centre?.name ?? l?.centreName ?? "Unavailable centre"}</h2>
      {l && (
        <>
          <h3>
            {label(l.subject)} · {l.level} ·{" "}
            {l.tutoringType ? label(l.tutoringType) : "Format unavailable"}
          </h3>
          <p>
            {label(l.day)} · {timeRange(l.startTime, l.endTime)}
          </p>
          <p>
            {l.fee === null
              ? "Fee unavailable"
              : `S$${l.fee}/${l.feeUnit === "HOURLY" ? "hour" : "month (legacy)"}`}
          </p>
        </>
      )}
      {e.unavailable && (
        <p>
          Saved details are historical. This item still counts toward your
          limit.
        </p>
      )}
      {e.changed && e.savedLesson && (
        <details>
          <summary>Details when saved</summary>
          <p>
            {e.savedLesson.centreName} · {label(e.savedLesson.subject)} ·{" "}
            {e.savedLesson.level} ·{" "}
            {e.savedLesson.tutoringType
              ? label(e.savedLesson.tutoringType)
              : "Format unavailable"}
          </p>
          <p>
            {label(e.savedLesson.day)}{" "}
            {timeRange(e.savedLesson.startTime, e.savedLesson.endTime)} ·{" "}
            {e.savedLesson.fee === null
              ? "Fee unavailable"
              : `S$${e.savedLesson.fee}/${e.savedLesson.feeUnit === "HOURLY" ? "hour" : "month"}`}
          </p>
        </details>
      )}
      {comparable(e) && (
        <div className="compare-toggle">
          <label>
            <input
              type="checkbox"
              aria-label={`Compare ${e.centre?.name ?? l!.centreName}, ${label(l!.day)} ${timeRange(l!.startTime, l!.endTime)}`}
              checked={chosen}
              disabled={s.busy || s.loading || !!block}
              onChange={() => s.select(e.entryId)}
            />{" "}
            {chosen ? "In comparison" : "Add to comparison"}
          </label>
          {block && <small>{block}</small>}
        </div>
      )}
      <LessonChildTags entryId={e.entryId} />
      <FoundUsingTags contexts={e.foundContexts} />
      <div className="shortlist-actions">
        <button
          className="button"
          disabled={s.busy || s.loading}
          onClick={() => void s.remove(e.entryId)}
        >
          Remove saved item
        </button>
        {e.centre && (
          <Link
            className="button"
            to={`/centres/${e.centreId}`}
            onClick={() => {
              if (e.kind === "CENTRE") s.beginConversion(e.entryId);
            }}
          >
            {e.kind === "CENTRE" ? "Choose a lesson" : "View centre lessons"}
          </Link>
        )}
      </div>
    </article>
  );
}
