import { clockTime } from "../timeDisplay";
import type { SavedTravelContext } from "../../../src/domain/shortlistContext";
import { journeyTime } from "../travelTime";

const byMode: Record<string, string> = {
  PUBLIC_TRANSPORT: "by public transport",
  BUS: "by bus",
  CAR: "by car",
  WALKING: "on foot",
};
const minutes = (t: SavedTravelContext) =>
  t.estimate ? Math.ceil(t.estimate.providerMinutes) : null;

/** "About 12 min by public transport", or null when no journey was worked out. */
export function journeyLength(t: SavedTravelContext): string | null {
  const m = minutes(t);
  return m === null ? null : `About ${m} min ${byMode[t.mode] ?? ""}`.trim();
}
/** When to set off: the recommended leave-by time, or the older entered departure time. */
export function journeyStart(t: SavedTravelContext): string | null {
  if (t.leaveBy) return `Leave by ${clockTime(t.leaveBy)}`;
  // Older saves recorded the departure time the parent entered.
  if (t.departureTime) return `Ready to leave ${clockTime(t.departureTime)}`;
  return null;
}
/** One-line label for a saved journey, e.g. in the shortlist's tag list. */
export function journeySummary(t: SavedTravelContext): string {
  if (!t.origin) return "Saved without a starting address";
  const m = minutes(t);
  return `From ${t.origin.address}${m === null ? "" : ` · ${m} min`}`;
}

/** The saved journey's details, shown when a shortlist tag is expanded. */
export function SavedTravel({
  context: t,
}: {
  context: SavedTravelContext | null;
}) {
  if (!t) return <p>No journey saved.</p>;
  if (!t.origin)
    return (
      <p>No starting address was set when this was saved, so no journey.</p>
    );
  const length = journeyLength(t),
    start = journeyStart(t);
  // The tag heading already names the starting address.
  return (
    <>
      {length ? (
        <p>
          {length}
          {start ? ` · ${start}` : ""}
        </p>
      ) : (
        <p>Journey not worked out when saved.</p>
      )}
      <p className="fine-print">
        Checked {journeyTime(t.estimate?.requestedAt ?? t.capturedAt)}{" "}
        (Singapore time)
      </p>
    </>
  );
}

/** A compact cell for the comparison table; `best` marks the quickest from this start. */
export function JourneyCell({
  journey: t,
  best = false,
}: {
  journey: SavedTravelContext | null;
  best?: boolean;
}) {
  if (!t) return <span className="journey-missing">Not checked from here</span>;
  const length = journeyLength(t),
    start = journeyStart(t);
  if (!length)
    return <span className="journey-missing">Journey not worked out</span>;
  return (
    <>
      <strong>{length}</strong>
      {best && <span className="compare-best">Quickest</span>}
      {start && <span className="journey-start">{start}</span>}
    </>
  );
}
