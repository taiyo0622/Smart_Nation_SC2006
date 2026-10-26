import { timeRange, singaporeTime } from "../timeDisplay";
import {
  latestTravelContext,
  travelOriginKey,
} from "../../../src/domain/shortlistContext";
import { SavedTravel } from "../components/SavedTravelSnapshot";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import {
  useLessonShortlist,
  type LessonComparison,
} from "../contexts/LessonShortlistContext";
import { Notice, PageHeading } from "../components/ui";
import { label } from "../api";
export function LessonComparisonPage() {
  const s = useLessonShortlist();
  useEffect(() => {
    void s.compare();
  }, [s.compare]);
  const c = s.comparison;
  const travelContexts =
    c?.columns.map((e) => latestTravelContext(e.foundContexts)) ?? [];
  const origins = new Set(
    travelContexts.flatMap((t) =>
      t && travelOriginKey(t) ? [travelOriginKey(t)] : [],
    ),
  );
  return (
    <>
      <Link className="back-link" to="/shortlist">
        ← Back to saved lessons
      </Link>
      <PageHeading
        eyebrow="Your lesson options"
        title="Compare saved lessons"
        description="Compare specific lesson slots of the same subject and year. Prices retain their published units."
        action={
          <button
            className="button"
            disabled={
              s.comparing || s.loading || s.busy || s.selected.length < 2
            }
            onClick={() => void s.compare()}
          >
            Refresh comparison
          </button>
        }
      />
      {s.selected.length < 2 && (
        <Notice>Select two to four active lessons from your shortlist.</Notice>
      )}
      {s.comparisonError && (
        <Notice kind="error">
          {s.comparisonError}{" "}
          <button onClick={() => void s.compare()}>Retry comparison</button>
          <button onClick={() => void s.reload()}>Refresh saved lessons</button>
        </Notice>
      )}
      {s.comparing && <p role="status">Refreshing current lesson details…</p>}
      {s.loading && <p role="status">Refreshing saved lesson availability…</p>}
      {s.message && <Notice>{s.message}</Notice>}
      {s.error && (
        <Notice kind="error">
          {s.error}{" "}
          <button onClick={() => void s.reload()}>Retry saved lessons</button>
        </Notice>
      )}
      {!c &&
        !s.comparing &&
        !s.loading &&
        !s.comparisonError &&
        s.selected.length >= 2 && (
          <Notice>
            Refresh comparison to review your current lesson selection.
          </Notice>
        )}
      {c && c.columns.length >= 2 && !s.comparing && (
        <>
          <p>
            {label(c.subject)} · {c.level} · Refreshed{" "}
            {singaporeTime(c.capturedAt)} (Singapore time)
          </p>
          {origins.size > 1 && (
            <Notice>
              These lessons were selected with different origin locations. Their
              saved travel times are not directly comparable.
            </Notice>
          )}
          {travelContexts.some((t) => !t?.origin) && (
            <Notice>
              Origin history is missing for one or more lessons. A common travel
              origin cannot be confirmed.
            </Notice>
          )}
          <div
            className="table-scroll lesson-comparison"
            role="region"
            aria-label="Lesson comparison table"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">Compare</th>
                  {c.columns.map((e) => (
                    <th key={e.entryId} scope="col">
                      {e.centre.name}
                      <br />
                      {label(e.lesson.day)}{" "}
                      {timeRange(e.lesson.startTime, e.lesson.endTime)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  [
                    "Subject / year",
                    (e: LessonComparison["columns"][number]) =>
                      `${label(e.lesson.subject)} · ${e.lesson.level}`,
                  ],
                  [
                    "For children",
                    (e: LessonComparison["columns"][number]) =>
                      e.children?.map((c) => c.name).join(", ") || "Unassigned",
                  ],
                  [
                    "Format",
                    (e: LessonComparison["columns"][number]) =>
                      e.lesson.tutoringType
                        ? label(e.lesson.tutoringType)
                        : "Unavailable",
                  ],
                  [
                    "Fee",
                    (e: LessonComparison["columns"][number]) =>
                      e.lesson.fee === null
                        ? "Unavailable"
                        : `S$${e.lesson.fee}/${e.lesson.feeUnit === "HOURLY" ? "hour" : "month (legacy)"}${c.highlights.lowestFee.includes(e.entryId) ? " · Lowest comparable fee" : ""}`,
                  ],
                  [
                    "Region",
                    (e: LessonComparison["columns"][number]) =>
                      e.centre.region ? label(e.centre.region) : "Unavailable",
                  ],
                  [
                    "Approval",
                    (e: LessonComparison["columns"][number]) =>
                      e.centre.approved
                        ? "Approved centre"
                        : "Not platform-approved",
                  ],
                  [
                    "Provider rating",
                    (e: LessonComparison["columns"][number]) =>
                      e.rating === null
                        ? "Unavailable"
                        : `${e.rating}/5${c.highlights.highestRating.includes(e.entryId) ? " · Highest rating" : ""} · ${e.ratingSource ?? "Provider"}`,
                  ],
                  [
                    "Address",
                    (e: LessonComparison["columns"][number]) =>
                      e.centre.address ?? "Unavailable",
                  ],
                ].map(([name, value]) => (
                  <tr key={name as string}>
                    <th scope="row">{name as string}</th>
                    {c.columns.map((e) => (
                      <td key={e.entryId}>
                        {(
                          value as (
                            e: LessonComparison["columns"][number],
                          ) => string
                        )(e)}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <th scope="row">Travel when selected</th>
                  {c.columns.map((e) => (
                    <td key={e.entryId}>
                      <SavedTravel
                        context={latestTravelContext(e.foundContexts)}
                      />
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Centre details</th>
                  {c.columns.map((e) => (
                    <td key={e.entryId}>
                      <Link to={`/centres/${e.centreId}`}>View lessons</Link>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <p className="fine-print">
            Published lesson slots do not guarantee available places. Travel
            details are historical snapshots from saved Search Preferences, not
            a current route assessment. No routing is run here.
          </p>
        </>
      )}
    </>
  );
}
