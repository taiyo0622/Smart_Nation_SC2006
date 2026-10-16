import type {
  FoundUsingContext,
  FoundUsingSnapshot,
} from "../../../src/domain/shortlistContext";
import { label } from "../api";

const budget = (amount: number, unit: string) =>
  `≤ S$${amount}/${unit === "HOURLY" ? "hour" : "month"}`;
export function foundUsingSummary(snapshot: FoundUsingSnapshot): string {
  if (snapshot.source === "DETAILS")
    return `Saved from centre details${snapshot.note ? ` · ${snapshot.note}` : ""}`;
  if (snapshot.source === "DISCOVERY")
    return [
      "Map search",
      snapshot.level,
      snapshot.subject ? label(snapshot.subject) : null,
      snapshot.region ? label(snapshot.region) : null,
      snapshot.maxHourlyFee !== null
        ? budget(snapshot.maxHourlyFee, "HOURLY")
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
  return [
    snapshot.child.name,
    snapshot.child.level,
    label(snapshot.subject),
    [...new Set(snapshot.availability.map((value) => label(value.day)))].join(
      ", ",
    ),
    budget(snapshot.budget.amount, snapshot.budget.unit),
  ].join(" · ");
}
/** Historical annotations are rendered as text, without interpreting them as live eligibility. */
export function FoundUsingTags({
  contexts,
}: {
  contexts: FoundUsingContext[];
}) {
  if (!contexts.length)
    return <p className="fine-print">Original search context not recorded.</p>;
  return (
    <section className="found-using" aria-label="Found using">
      <h4>Found using</h4>
      <p className="fine-print">
        Saved context, not a current match assessment. Expand a tag for details.
      </p>
      {contexts.map((context) => (
        <details key={context.id}>
          <summary>{foundUsingSummary(context.snapshot)}</summary>
          <p className="fine-print">
            Saved{" "}
            {new Date(context.capturedAt).toLocaleString("en-SG", {
              timeZone: "Asia/Singapore",
              dateStyle: "medium",
              timeStyle: "short",
              hour12: true,
            })}{" "}
            · Singapore time
          </p>
          {context.snapshot.source === "MATCHING" && (
            <>
              <p>
                {context.snapshot.wasMatch
                  ? "Was a match when saved."
                  : `Was a non-match when saved${context.snapshot.reason ? `: ${context.snapshot.reason}` : "."}`}
              </p>
              <p>
                Preferred regions:{" "}
                {context.snapshot.regions.map(label).join(", ")}
              </p>
              <p>
                Availability:{" "}
                {context.snapshot.availability
                  .map(
                    (value) =>
                      `${label(value.day)} ${value.startTime}–${value.endTime}`,
                  )
                  .join("; ")}
              </p>
              {context.snapshot.travel ? (
                <>
                  <p>
                    Origin: {context.snapshot.travel.address} (
                    {context.snapshot.travel.latitude},{" "}
                    {context.snapshot.travel.longitude})
                  </p>
                  <p>
                    Travel: {label(context.snapshot.travel.mode)} · buffer{" "}
                    {context.snapshot.travel.bufferMinutes} min · maximum{" "}
                    {context.snapshot.travel.maxMinutes} min
                  </p>
                </>
              ) : (
                <p>No travel origin was applied.</p>
              )}
              <p>Ranking: {context.snapshot.ranking.map(label).join(" → ")}</p>
            </>
          )}
          {context.snapshot.source === "DISCOVERY" && (
            <>
              {context.snapshot.scope.kind === "REGION" ? (
                <p>
                  Search area: all of {label(context.snapshot.scope.region)}
                </p>
              ) : (
                <p>
                  Search area: {context.snapshot.scope.radiusKm} km around{" "}
                  {context.snapshot.locationLabel ?? "map search point"} (
                  {context.snapshot.scope.latitude},{" "}
                  {context.snapshot.scope.longitude})
                </p>
              )}
              <p>
                Only the map-search filters in this tag were applied; no child
                preferences were used.
              </p>
            </>
          )}
        </details>
      ))}
    </section>
  );
}
