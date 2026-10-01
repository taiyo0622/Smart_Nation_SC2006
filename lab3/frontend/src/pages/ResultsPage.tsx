import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useChildren } from "../contexts/ChildContext";
import { useDiscovery } from "../contexts/DiscoveryContext";
import { EmptyState, Notice, PageHeading } from "../components/ui";
import { label } from "../api";
import type { MatchResult } from "../../../src/domain/types";

interface MatchingResponse {
  matches: MatchResult[];
  nonMatches: MatchResult[];
  counts: { matches: number; nonMatches: number };
  rankingPriorities: string[];
  providerState: string;
}
/** Screen 06 displays the backend's verdict/reason, never reimplements matching rules. */
export function ResultsPage() {
  const { api } = useAuth(),
    { selected } = useChildren(),
    { point } = useDiscovery();
  const [result, setResult] = useState<MatchingResponse | null>(null),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setResult(null);
    setError("");
    if (!selected) return;
    void api
      .request<MatchingResponse>(
        `/children/${selected.child_id}/matches?latitude=${point.latitude}&longitude=${point.longitude}`,
        {},
        true,
      )
      .then((value) => {
        if (alive) setResult(value);
      })
      .catch((failure) => {
        if (alive)
          setError(
            failure instanceof Error ? failure.message : "Matching failed",
          );
      });
    return () => {
      alive = false;
    };
  }, [api, selected?.child_id, point, retry]);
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
      {error && (
        <Notice kind="error">
          {error}{" "}
          <button className="inline-button" onClick={() => setRetry(retry + 1)}>
            Retry
          </button>
        </Notice>
      )}
      {!selected ? (
        <EmptyState title="Choose a child first">
          <Link to="/children">Add or select a child</Link> to find matches.
        </EmptyState>
      ) : !result && !error ? (
        <p role="status">Finding matches…</p>
      ) : (
        result && (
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
                      {entry.monthlyFee === null
                        ? "Fee unavailable"
                        : `S$${entry.monthlyFee}/month`}
                    </span>
                    <span>
                      {entry.effectiveMinutes === null
                        ? "Travel unavailable / not selected"
                        : `${entry.effectiveMinutes} min including buffer`}
                    </span>
                  </div>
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
