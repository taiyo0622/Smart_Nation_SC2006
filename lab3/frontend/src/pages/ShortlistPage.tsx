import { timeRange, clockTime } from "../timeDisplay";
import { ChildLessonFilter, LessonChildTags } from "../components/LessonCart";
import { Link } from "react-router-dom";
import { useLessonShortlist } from "../contexts/LessonShortlistContext";
import { FoundUsingTags } from "../components/FoundUsingTags";
import { Notice, PageHeading, EmptyState } from "../components/ui";
import { label } from "../api";
export function ShortlistPage() {
  const s = useLessonShortlist(),
    filtering = !!(s.childFilter || s.subject || s.year || s.day);
  return (
    <>
      <PageHeading
        eyebrow="Keep your lesson options close"
        title="Your saved lessons"
        description="Up to 20 items shared across your Parent account. Discover a centre, then save its specific lesson slots."
        action={
          <button
            className="button"
            disabled={s.loading || s.busy}
            onClick={() => void s.reload()}
          >
            Refresh saved lessons
          </button>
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
          <div className="lesson-comparison-actions">
            <p>
              {s.selected.length}/4 selected · Select 2–4 lessons of the same
              subject and year.
            </p>
            <div>
              {s.selected.length >= 2 && (
                <Link className="button primary" to="/shortlist/compare">
                  Compare lessons ({s.selected.length})
                </Link>
              )}
              {!!s.selected.length && (
                <button className="button" onClick={s.clearSelection}>
                  Clear selection
                </button>
              )}
            </div>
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
            <div className="results-grid shortlist-grid">
              {s.visibleEntries.map((e) => {
                const l = e.lesson ?? e.savedLesson;
                return (
                  <article className="panel matching-card" key={e.entryId}>
                    <span className="badge neutral">
                      {e.kind === "CENTRE"
                        ? "Centre-only save — choose a lesson"
                        : e.unavailable
                          ? "Lesson no longer offered"
                          : e.changed
                            ? "Lesson changed since saving"
                            : "Saved lesson"}
                    </span>
                    <h2>
                      {e.centre?.name ?? l?.centreName ?? "Unavailable centre"}
                    </h2>
                    {l && (
                      <>
                        <h3>
                          {label(l.subject)} · {l.level} ·{" "}
                          {l.tutoringType
                            ? label(l.tutoringType)
                            : "Format unavailable"}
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
                        Saved details are historical. This item still counts
                        toward your limit.
                      </p>
                    )}
                    {e.changed && e.savedLesson && (
                      <details>
                        <summary>Details when saved</summary>
                        <p>
                          {e.savedLesson.centreName} ·{" "}
                          {label(e.savedLesson.subject)} · {e.savedLesson.level}{" "}
                          ·{" "}
                          {e.savedLesson.tutoringType
                            ? label(e.savedLesson.tutoringType)
                            : "Format unavailable"}
                        </p>
                        <p>
                          {label(e.savedLesson.day)}{" "}
                          {timeRange(
                            e.savedLesson.startTime,
                            e.savedLesson.endTime,
                          )}{" "}
                          ·{" "}
                          {e.savedLesson.fee === null
                            ? "Fee unavailable"
                            : `S$${e.savedLesson.fee}/${e.savedLesson.feeUnit === "HOURLY" ? "hour" : "month"}`}
                        </p>
                      </details>
                    )}
                    {e.kind === "LESSON" && !e.unavailable && (
                      <label className="lesson-selection">
                        <input
                          type="checkbox"
                          checked={s.selected.includes(e.entryId)}
                          disabled={s.busy || s.loading}
                          onChange={() => s.select(e.entryId)}
                        />{" "}
                        Select {label(l!.subject)} {l!.level}, {label(l!.day)}{" "}
                        {clockTime(l!.startTime)} for comparison
                      </label>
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
                            if (e.kind === "CENTRE")
                              s.beginConversion(e.entryId);
                          }}
                        >
                          {e.kind === "CENTRE"
                            ? "Choose a lesson"
                            : "View centre lessons"}
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}
