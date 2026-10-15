import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useChildren } from "../contexts/ChildContext";
import { usePreferences } from "../contexts/PreferenceContext";
import { EmptyState, Notice, PageHeading } from "../components/ui";
import { label } from "../api";
/** Screen 06 displays the backend's verdict/reason, never reimplements matching rules. */
export function ResultsPage() {
  const { selected } = useChildren();
  const {
    result,
    matchError: error,
    stale,
    rankingPending,
    matchBusy,
    ensureMatches,
    retryRanking,
    loaded,
    error: preferenceError,
    retryLoad,
  } = usePreferences();
  useEffect(() => {
    void ensureMatches();
  }, [ensureMatches]);
  return (
    <>
      <PageHeading
        eyebrow={
          selected
            ? `For ${selected.name} · ${selected.level}`
            : "Your personalised search"
        }
        title="Matching results"
        description="Clear reasons. Thoughtful choices. Based on your saved preferences."
        action={
          <Link className="button" to="/preferences">
            Edit preferences
          </Link>
        }
      />
      {!loaded && preferenceError && (
        <Notice kind="error">
          {preferenceError}{" "}
          <button className="inline-button" onClick={retryLoad}>
            Retry loading preferences
          </button>
        </Notice>
      )}
      {error && (
        <Notice kind="error">
          {error}{" "}
          <button
            className="inline-button"
            disabled={matchBusy}
            onClick={() =>
              void (rankingPending && !stale
                ? retryRanking()
                : ensureMatches(true))
            }
          >
            {stale
              ? "Find matches again"
              : rankingPending
                ? "Retry ranking"
                : "Retry"}
          </button>
        </Notice>
      )}
      {!selected ? (
        <EmptyState title="Choose a child first">
          <Link to="/children">Add or select a child</Link> to find matches.
        </EmptyState>
      ) : matchBusy || (!loaded && !preferenceError) ? (
        <p role="status">
          {rankingPending ? "Updating result order…" : "Finding matches…"}
        </p>
      ) : (
        result &&
        !stale &&
        !rankingPending && (
          <>
            <div className="results-heading">
              <h2>
                {result.counts.matches} matches · {result.counts.nonMatches}{" "}
                non-matches
              </h2>
              <span>{result.rankingPriorities.map(label).join(" → ")}</span>
            </div>
            {result.providerState !== "AVAILABLE" && (
              <Notice>
                Live Places information is unavailable. Ratings and
                provider-only listings may be missing.
              </Notice>
            )}
            <div className="results-grid">
              {[...result.matches, ...result.nonMatches].map((entry) => (
                <article className="panel" key={entry.centre.centre_id}>
                  <span
                    className={`badge ${entry.matches ? "approved" : "neutral"}`}
                  >
                    {entry.matches ? "✓ Match" : "✕ Not a match"}
                  </span>
                  <h2>{entry.centre.name}</h2>
                  <p>
                    {entry.failure?.message ??
                      "Fits your saved academic, budget, region and availability rules."}
                  </p>
                  <div className="card-meta">
                    <span>
                      {(entry.fee ?? entry.monthlyFee) === null
                        ? "Fee unavailable"
                        : `S$${entry.fee ?? entry.monthlyFee}/${entry.feeUnit === "HOURLY" ? "hour" : "month"}`}
                    </span>
                    <span>
                      {entry.effectiveMinutes === null
                        ? "Travel unavailable / not selected"
                        : `${entry.effectiveMinutes} min including buffer`}
                    </span>
                  </div>
                  {entry.session?.tutoring_type && (
                    <p>{label(entry.session.tutoring_type)} tuition</p>
                  )}
                  {entry.feeComments && <p>Fee notes: {entry.feeComments}</p>}
                  <Link
                    className="inline-button"
                    to={`/centres/${entry.centre.centre_id}`}
                  >
                    View centre →
                  </Link>
                </article>
              ))}
            </div>
            {!result.counts.matches && !result.counts.nonMatches && (
              <EmptyState title="No candidates nearby">
                Change your map search area or saved preferences, then retry.
              </EmptyState>
            )}
          </>
        )
      )}
    </>
  );
}
