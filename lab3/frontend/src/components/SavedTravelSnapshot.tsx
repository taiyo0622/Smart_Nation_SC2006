import { clockTime } from "../timeDisplay";
import type { SavedTravelContext } from "../../../src/domain/shortlistContext";
import { journeyTime } from "../travelTime";
import { label } from "../api";

export function SavedTravel({
  context: t,
}: {
  context: SavedTravelContext | null;
}) {
  if (!t) return <p>Travel context not recorded.</p>;
  const e = t.estimate;
  const minutes = (n: number) => Math.ceil(n);
  return (
    <>
      <p>Origin: {t.origin?.address ?? "No origin declared"}</p>
      <p>Captured: {journeyTime(t.capturedAt)} (Singapore time)</p>
      {t.leaveBy ? (
        <p>Leave by: {clockTime(t.leaveBy)} (Singapore time)</p>
      ) : t.departureTime ? (
        // Older saves recorded the departure time the parent entered.
        <p>
          Available to depart: {clockTime(t.departureTime)} (Singapore time)
        </p>
      ) : null}
      <p>Mode: {label(t.mode)}</p>
      {e ? (
        <>
          <p>Travel: approximately {minutes(e.providerMinutes)} min</p>
          <p>
            {e.timingBasis === "DEPARTURE_TIMETABLE"
              ? "Planned transit itinerary"
              : e.timingBasis === "GENERIC_ESTIMATE"
                ? "Approximate duration estimate"
                : "Provider estimate"}
          </p>
          <p>Estimated: {journeyTime(e.requestedAt)} (Singapore time)</p>
        </>
      ) : (
        <p>Travel duration not recorded for this lesson.</p>
      )}
    </>
  );
}
