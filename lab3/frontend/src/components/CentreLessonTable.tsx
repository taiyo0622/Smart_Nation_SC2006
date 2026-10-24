import { label } from "../api";
import type { TuitionCentre } from "../types";
import {
  CentreLessonProvider,
  useCentreLessons,
} from "../contexts/CentreLessonContext";
import { LessonSaveButton } from "./LessonSaveButton";
import { sessionOffering } from "../../../src/domain/pricing";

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
        <div className="table-scroll">
          <table aria-label="Published lesson timetable">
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
              {s.visibleSessions.map((session) => {
                const offering = sessionOffering(centre, session);
                return (
                  <tr key={session.session_id}>
                    <td>{label(session.subject)}</td>
                    <td>{session.level}</td>
                    <td>{label(session.day)}</td>
                    <td>
                      {session.start_time}–{session.end_time}
                    </td>
                    <td>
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
                    </td>
                    <td>
                      <LessonSaveButton
                        summary={`${centre.name} · ${label(session.subject)} · ${session.level} · ${label(session.day)} ${session.start_time.slice(0, 5)}–${session.end_time.slice(0, 5)}`}
                        centreId={centre.centre_id}
                        sessionId={session.session_id}
                        schedule={session}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
