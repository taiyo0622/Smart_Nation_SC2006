import { timeRange } from "../timeDisplay";
import { label } from "../api";
import type { TuitionCentre } from "../types";
import {
  CentreLessonProvider,
  useCentreLessons,
} from "../contexts/CentreLessonContext";
import { LessonSaveButton } from "./LessonSaveButton";
import { sessionOffering } from "../../../src/domain/pricing";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";

export function CentreLessonTable({ centre }: { centre: TuitionCentre }) {
  return (
    <CentreLessonProvider key={centre.centre_id} centre={centre}>
      <Timetable />
    </CentreLessonProvider>
  );
}
function Timetable() {
  const s = useCentreLessons(),
    { centre } = s;
  const tableId = useId();
  const table = useRef<HTMLTableElement>(null);
  const [rowHeight, setRowHeight] = useState(88);
  // Measure natural cell content, not the equalized rows, so resizing can shrink
  // as well as grow the shared height without clipping notes or action errors.
  useLayoutEffect(() => {
    const cells = [
      ...(table.current?.querySelectorAll<HTMLElement>(
        ".lesson-cell-content",
      ) ?? []),
    ];
    const measure = () =>
      setRowHeight(
        Math.max(
          88,
          ...cells.map((cell) => {
            const style = getComputedStyle(cell.parentElement!);
            const inset = [
              style.paddingTop,
              style.paddingBottom,
              style.borderTopWidth,
              style.borderBottomWidth,
            ].reduce((sum, value) => sum + (parseFloat(value) || 0), 0);
            return Math.ceil(cell.getBoundingClientRect().height + inset);
          }),
        ),
      );
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    cells.forEach((cell) => observer.observe(cell));
    return () => observer.disconnect();
  }, [s.pageSessions]);
  if (!s.sessions.length) return <p>No published timetable available.</p>;
  return (
    <>
      <div
        className="shortlist-toolbar"
        role="group"
        aria-label="Filter centre lessons"
      >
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
          <select value={s.year} onChange={(e) => s.setYear(e.target.value)}>
            <option value="">All years</option>
            {s.years.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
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
        {(s.subject || s.year || s.day) && (
          <button className="button" onClick={s.clearFilters}>
            Clear filters
          </button>
        )}
      </div>
      {!s.visibleSessions.length ? (
        <p>No lessons match these filters.</p>
      ) : (
        <>
          <div className="table-scroll">
            <table
              id={tableId}
              ref={table}
              className="centre-lesson-table"
              style={
                { "--lesson-row-height": `${rowHeight}px` } as CSSProperties
              }
              aria-label="Published lesson timetable"
            >
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Level</th>
                  <th>Day</th>
                  <th>Time</th>
                  <th>Format / fee</th>
                  <th>Save lesson</th>
                </tr>
              </thead>
              <tbody>
                {s.pageSessions.map((session) => {
                  const offering = sessionOffering(centre, session);
                  return (
                    <tr key={session.session_id}>
                      <td>
                        <div className="lesson-cell-content">
                          {label(session.subject)}
                        </div>
                      </td>
                      <td>
                        <div className="lesson-cell-content">
                          {session.level}
                        </div>
                      </td>
                      <td>
                        <div className="lesson-cell-content">
                          {label(session.day)}
                        </div>
                      </td>
                      <td>
                        <div className="lesson-cell-content">
                          {timeRange(session.start_time, session.end_time)}
                        </div>
                      </td>
                      <td>
                        <div className="lesson-cell-content">
                          {session.tutoring_type
                            ? label(session.tutoring_type)
                            : "Format unavailable"}
                          <br />
                          {offering?.hourlyRate != null
                            ? `S$${offering.hourlyRate}/hour`
                            : !centre.offerings?.length &&
                                centre.fee_per_month != null
                              ? `S$${centre.fee_per_month}/month (legacy)`
                              : "Fee unavailable"}
                          {offering?.feeComments && (
                            <p className="fine-print">
                              Fee notes: {offering.feeComments}
                            </p>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="lesson-cell-content">
                          <LessonSaveButton
                            summary={`${centre.name} · ${label(session.subject)} · ${session.level} · ${label(session.day)} ${timeRange(session.start_time, session.end_time)}`}
                            centreId={centre.centre_id}
                            sessionId={session.session_id}
                            schedule={session}
                            level={session.level}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <nav
            className="lesson-pagination"
            aria-label="Lesson timetable pages"
          >
            <p role="status" aria-live="polite">
              Showing {s.rangeStart}–{s.rangeEnd} of {s.visibleSessions.length}{" "}
              lessons
            </p>
            <div className="lesson-page-controls">
              <button
                className="button"
                aria-label="Previous lesson page"
                aria-controls={tableId}
                disabled={s.page === 1}
                onClick={s.previousPage}
              >
                Previous
              </button>
              <span>
                Page {s.page} of {s.pageCount}
              </span>
              <button
                className="button"
                aria-label="Next lesson page"
                aria-controls={tableId}
                disabled={s.page === s.pageCount}
                onClick={s.nextPage}
              >
                Next
              </button>
            </div>
          </nav>
        </>
      )}
    </>
  );
}
