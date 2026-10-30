import { timeRange, singaporeTime } from "../timeDisplay";
import {
  journeysByOrigin,
  type SavedTravelContext,
} from "../../../src/domain/shortlistContext";
import { JourneyCell } from "../components/SavedTravelSnapshot";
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
  const starts = journeyStarts(c?.columns ?? []);
  const gaps = starts.some((start) => start.journeys.some((j) => !j));
  return (
    <>
      <div className="compare-back-links">
        <Link className="back-link" to="/shortlist">
          ← Back to saved lessons
        </Link>
        {s.selected.length < 4 && (
          <Link className="back-link" to="/results">
            Find more lessons in Results →
          </Link>
        )}
      </div>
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
          <ComparisonSummary comparison={c} starts={starts} />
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
                      <span className="compare-column-actions">
                        <Link to={`/centres/${e.centreId}`}>View centre</Link>
                        <button
                          type="button"
                          className="link-button"
                          aria-label={`Remove ${e.centre.name} from comparison`}
                          disabled={s.busy || s.loading || s.comparing}
                          onClick={() => s.select(e.entryId)}
                        >
                          Remove
                        </button>
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Fee</th>
                  {c.columns.map((e) => (
                    <td key={e.entryId}>
                      {e.lesson.fee === null ? (
                        "Unavailable"
                      ) : (
                        <>
                          <strong>
                            S${e.lesson.fee}/
                            {e.lesson.feeUnit === "HOURLY"
                              ? "hour"
                              : "month (legacy)"}
                          </strong>
                          {cheapest(c).includes(e.entryId) && (
                            <span className="compare-best">Lowest fee</span>
                          )}
                        </>
                      )}
                    </td>
                  ))}
                </tr>
                <tr className="compare-section">
                  <th scope="rowgroup" colSpan={c.columns.length + 1}>
                    Journey, as saved
                  </th>
                </tr>
                {starts.length ? (
                  starts.map((start) => (
                    <tr key={start.key}>
                      <th scope="row">From {start.address}</th>
                      {start.journeys.map((journey, i) => (
                        <td key={c.columns[i]!.entryId}>
                          <JourneyCell
                            journey={journey}
                            best={start.quickest.includes(i)}
                          />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <th scope="row">Journey</th>
                    {c.columns.map((e) => (
                      <td key={e.entryId}>
                        <span className="journey-missing">
                          No journey saved
                        </span>
                      </td>
                    ))}
                  </tr>
                )}
                <tr className="compare-section">
                  <th scope="rowgroup" colSpan={c.columns.length + 1}>
                    About the lesson and centre
                  </th>
                </tr>
                {details(c).map(([name, value]) => (
                  <tr key={name}>
                    <th scope="row">{name}</th>
                    {c.columns.map((e) => (
                      <td key={e.entryId}>{value(e)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!starts.length && (
            <p className="fine-print">
              No starting address was set when these lessons were saved. Add one
              in Preferences, then save from Results to record the journey.
            </p>
          )}
          {gaps && (
            <p className="fine-print">
              “Not checked from here” means the lesson was saved while a
              different starting address was set. To fill it in, search from
              that address and choose “Save this journey too” on the result.
            </p>
          )}
          <p className="fine-print">
            Published lesson slots do not guarantee available places. Journeys
            are as worked out when each lesson was saved and are not re-checked
            here.
          </p>
        </>
      )}
    </>
  );
}

type Column = LessonComparison["columns"][number];
/**
 * One row per starting place across the compared lessons, so journeys are only
 * compared from the same start. Places saved for the most lessons come first.
 */
function journeyStarts(columns: Column[]) {
  const perColumn = columns.map((e) => journeysByOrigin(e.foundContexts));
  const starts = new Map<string, { address: string; newest: number }>();
  for (const journeys of perColumn)
    for (const { key, journey } of journeys) {
      const at = Date.parse(journey.capturedAt);
      const known = starts.get(key);
      // Label the row with the most recent name used for this place.
      if (!known || at > known.newest)
        starts.set(key, { address: journey.origin!.address, newest: at });
    }
  return [...starts]
    .map(([key, { address, newest }]) => {
      const journeys: (SavedTravelContext | null)[] = perColumn.map(
        (list) => list.find((j) => j.key === key)?.journey ?? null,
      );
      const mins = journeys.map((j) =>
        j?.estimate ? Math.ceil(j.estimate.providerMinutes) : null,
      );
      const known = mins.filter((m): m is number => m !== null);
      const fastest = Math.min(...known);
      return {
        key,
        address,
        newest,
        journeys,
        // Only worth flagging when the journeys actually differ.
        quickest: known.some((m) => m !== fastest)
          ? mins.flatMap((m, i) => (m === fastest ? [i] : []))
          : [],
        count: journeys.filter(Boolean).length,
      };
    })
    .sort((a, b) => b.count - a.count || b.newest - a.newest);
}

/** Lowest-fee columns, only when fees actually differ (all-equal is not a highlight). */
function cheapest(c: LessonComparison): string[] {
  const priced = c.columns.filter((e) => e.lesson.fee !== null);
  return c.highlights.lowestFee.length < priced.length
    ? c.highlights.lowestFee
    : [];
}
/** Supporting rows, after the fee and journeys. Ratings only when any exist. */
function details(c: LessonComparison): [string, (e: Column) => string][] {
  const rows: [string, (e: Column) => string][] = [
    [
      "Format",
      (e) =>
        e.lesson.tutoringType ? label(e.lesson.tutoringType) : "Unavailable",
    ],
    [
      "Region",
      (e) => (e.centre.region ? label(e.centre.region) : "Unavailable"),
    ],
    [
      "For children",
      (e) => e.children?.map((child) => child.name).join(", ") || "Unassigned",
    ],
    ["Address", (e) => e.centre.address ?? "Unavailable"],
    [
      "Approval",
      (e) => (e.centre.approved ? "Approved centre" : "Not platform-approved"),
    ],
  ];
  if (c.columns.some((e) => e.rating !== null))
    rows.push([
      "Provider rating",
      (e) =>
        e.rating === null
          ? "Unavailable"
          : `${e.rating}/5${c.highlights.highestRating.includes(e.entryId) ? " · Highest rating" : ""} · ${e.ratingSource ?? "Provider"}`,
    ]);
  return rows;
}
/** "480 LORONG 6 TOA PAYOH HDB HUB" from a full address ending in the postcode. */
const shortPlace = (address: string) =>
  address.replace(/,?\s*SINGAPORE\s*\d{6}\s*$/i, "").trim() || address;
const names = (c: LessonComparison, ids: string[]) =>
  c.columns
    .filter((e) => ids.includes(e.entryId))
    .map((e) => e.centre.name)
    .join(" and ");

/** The headline answers: which is cheapest, and which is quickest from each start. */
function ComparisonSummary({
  comparison: c,
  starts,
}: {
  comparison: LessonComparison;
  starts: ReturnType<typeof journeyStarts>;
}) {
  const priced = c.columns.filter((e) => e.lesson.fee !== null);
  const lowest = cheapest(c);
  const unit = (e: Column) =>
    e.lesson.feeUnit === "HOURLY" ? "hour" : "month";
  const first = priced[0];
  const fee =
    lowest.length && first
      ? {
          title: "Lowest fee",
          body: `${names(c, lowest)} · S$${
            c.columns.find((e) => e.entryId === lowest[0])!.lesson.fee
          }/${unit(first)}`,
        }
      : first &&
          priced.length === c.columns.length &&
          c.highlights.lowestFee.length === priced.length
        ? {
            title: "Same fee",
            body: `S$${first.lesson.fee}/${unit(first)} at every centre`,
          }
        : {
            title: "Fees",
            body:
              priced.length < c.columns.length
                ? "Some centres have no published fee"
                : "Not directly comparable",
          };
  const journeys = starts.flatMap((start) => {
    const known = start.journeys.filter(
      (j): j is SavedTravelContext => !!j?.estimate,
    );
    if (known.length < 2) return [];
    const place = shortPlace(start.address);
    if (!start.quickest.length)
      return [
        {
          key: start.key,
          title: `From ${place}`,
          body: `About ${Math.ceil(known[0]!.estimate!.providerMinutes)} min to each centre`,
        },
      ];
    const minutes = Math.ceil(
      start.journeys[start.quickest[0]!]!.estimate!.providerMinutes,
    );
    return [
      {
        key: start.key,
        title: `Quickest from ${place}`,
        body: `${names(
          c,
          start.quickest.map((i) => c.columns[i]!.entryId),
        )} · about ${minutes} min`,
      },
    ];
  });
  return (
    <div className="compare-summary" aria-label="Comparison summary">
      <div>
        <span>{fee.title}</span>
        <strong>{fee.body}</strong>
      </div>
      {journeys.map((j) => (
        <div key={j.key}>
          <span>{j.title}</span>
          <strong>{j.body}</strong>
        </div>
      ))}
      {!starts.length && (
        <div>
          <span>Journey</span>
          <strong>No journeys saved</strong>
        </div>
      )}
    </div>
  );
}
