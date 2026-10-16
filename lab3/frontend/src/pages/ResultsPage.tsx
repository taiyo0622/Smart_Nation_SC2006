import { matchingFoundUsing } from "../shortlistProvenance";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useChildren } from "../contexts/ChildContext";
import { usePreferences } from "../contexts/PreferenceContext";
import { EmptyState, Notice, PageHeading } from "../components/ui";
import { label } from "../api";
import { ShortlistStatus } from "../components/ShortlistToggle";
import { ResultCard, slot, unit } from "../components/ResultCard";

/** Screen 06 explains the backend's saved result snapshot without recreating matching rules. */
export function ResultsPage() {
  const { selected } = useChildren();
  const {
    result,
    matchError: error,
    preferenceAction,
    stale,
    rankingPending,
    matchBusy,
    ensureMatches,
    retryRanking,
    loaded,
    error: preferenceError,
    retryLoad,
    dirty,
  } = usePreferences();
  useEffect(() => {
    void ensureMatches();
  }, [ensureMatches]);
  const current = result && !stale && !rankingPending ? result : null;
  return (
    <>
      <ShortlistStatus />
      <PageHeading
        eyebrow={
          current
            ? `For ${current.child.name} · ${current.child.level}`
            : selected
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
      {dirty && (
        <Notice>
          You have unsaved preference changes. These results use your last saved
          preferences. <Link to="/preferences">Review and save changes</Link>.
        </Notice>
      )}
      {selected && loaded && !preferenceAction && !dirty && !matchBusy && (
        <button onClick={() => void ensureMatches(true)}>
          Refresh saved-preference results
        </button>
      )}
      {!loaded && preferenceError && (
        <Notice kind="error">
          {preferenceError}{" "}
          <button className="inline-button" onClick={retryLoad}>
            Retry loading preferences
          </button>
        </Notice>
      )}
      {error && !preferenceAction && (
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
      ) : preferenceAction ? (
        <EmptyState
          title={
            preferenceAction === "required"
              ? "Save preferences first"
              : "Update this child's preferences"
          }
        >
          <Link to="/preferences">
            {preferenceAction === "required"
              ? "Set up preferences"
              : "Review preferences"}
          </Link>{" "}
          before finding matches.
        </EmptyState>
      ) : matchBusy || (!loaded && !preferenceError) ? (
        <p role="status">
          {rankingPending ? "Updating result order…" : "Finding matches…"}
        </p>
      ) : (
        current && (
          <>
            <section
              className="panel matching-summary"
              aria-labelledby="constraints-heading"
            >
              <h2 id="constraints-heading">Saved constraints used</h2>
              <p>
                Search scope: all published centres across Singapore. Origin
                affects travel only.
              </p>
              <dl className="matching-facts">
                <div>
                  <dt>Child</dt>
                  <dd>
                    {current.child.name} · {current.child.level}
                  </dd>
                </div>
                <div>
                  <dt>Subject</dt>
                  <dd>{label(current.preferences.subject)}</dd>
                </div>
                <div>
                  <dt>Budget</dt>
                  <dd>
                    S${current.preferences.budget}/
                    {unit(current.preferences.budget_unit)}
                  </dd>
                </div>
                <div>
                  <dt>Preferred regions</dt>
                  <dd>
                    {current.preferences.preferred_regions
                      .map(label)
                      .join(", ")}
                  </dd>
                </div>
                <div>
                  <dt>Availability</dt>
                  <dd>{current.preferences.slots.map(slot).join("; ")}</dd>
                </div>
                <div>
                  <dt>Origin</dt>
                  <dd>
                    {current.preferences.origin_address
                      ? `${current.preferences.origin_address} (${current.preferences.origin_latitude}, ${current.preferences.origin_longitude})`
                      : "No origin saved; travel feasibility is not applied"}
                  </dd>
                </div>
                {current.preferences.origin_address && (
                  <>
                    <div>
                      <dt>Primary mode</dt>
                      <dd>
                        {label(current.preferences.primary_transport_mode)}
                      </dd>
                    </div>
                    <div>
                      <dt>Saved buffer</dt>
                      <dd>
                        {current.preferences.buffer_minutes == null
                          ? "Unavailable"
                          : `${current.preferences.buffer_minutes} min`}
                      </dd>
                    </div>
                    <div>
                      <dt>Maximum effective journey</dt>
                      <dd>
                        {current.preferences.max_travel_minutes == null
                          ? "Unavailable"
                          : `${current.preferences.max_travel_minutes} min`}
                      </dd>
                    </div>
                  </>
                )}
                <div>
                  <dt>Applied ranking priorities</dt>
                  <dd>{current.rankingPriorities.map(label).join(" → ")}</dd>
                </div>
              </dl>
            </section>
            {current.providerState !== "AVAILABLE" && (
              <Notice>
                Live Places information is unavailable. Ratings and
                provider-only listings may be missing.
              </Notice>
            )}
            {current.suggestion && (
              <Notice>
                {current.suggestion}.{" "}
                <Link to="/preferences">Change preferences</Link>.
              </Notice>
            )}
            {!current.counts.matches && !current.counts.nonMatches && (
              <EmptyState title="No candidates nearby">
                No published centres are available. Try again later or browse
                the public catalogue.
              </EmptyState>
            )}
            {(["matches", "nonMatches"] as const).map((group) => (
              <section key={group} aria-labelledby={`${group}-heading`}>
                <div className="results-heading">
                  <h2 id={`${group}-heading`}>
                    {group === "matches" ? "Matches" : "Non-matches"} (
                    {current.counts[group]})
                  </h2>
                </div>
                {current[group].length ? (
                  <div className="results-grid">
                    {current[group].map((entry) => (
                      <ResultCard
                        key={entry.centre.centre_id}
                        entry={entry}
                        preferences={current.preferences}
                        context={matchingFoundUsing(current, entry)}
                      />
                    ))}
                  </div>
                ) : (
                  <p>
                    {group === "matches"
                      ? "No matching candidates."
                      : "No non-matching candidates."}
                  </p>
                )}
              </section>
            ))}
          </>
        )
      )}
    </>
  );
}
