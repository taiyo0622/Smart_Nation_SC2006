import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useChildren } from "../contexts/ChildContext";
import { usePreferences } from "../contexts/PreferenceContext";
import { EmptyState, Notice, PageHeading } from "../components/ui";
import { label } from "../api";
import { LessonShortlistStatus } from "../components/LessonSaveButton";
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
    originLabel,
  } = usePreferences();
  useEffect(() => {
    void ensureMatches();
  }, [ensureMatches]);
  const current = result && !stale && !rankingPending ? result : null;
  return (
    <>
      <LessonShortlistStatus />
      <PageHeading
        eyebrow={
          current
            ? `For ${current.child.name} · ${current.child.level}`
            : selected
              ? `For ${selected.name} · ${selected.level}`
              : "Your personalised search"
        }
        title="Matching results"
        description="Lessons that fit your saved search."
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
              className="matching-search-context"
              aria-label="Saved search"
            >
              <p>
                <strong>
                  {label(current.preferences.subject)} · {current.child.level}
                </strong>{" "}
                for {current.child.name}
              </p>
              <details>
                <summary>Saved search settings</summary>
                <dl className="matching-facts">
                  <div>
                    <dt>Budget</dt>
                    <dd>
                      {current.preferences.budget === null
                        ? "Any fee"
                        : `S$${current.preferences.budget}/${unit(current.preferences.budget_unit)}`}
                    </dd>
                  </div>
                  <div>
                    <dt>Regions</dt>
                    <dd>
                      {current.preferences.preferred_regions.length === 5
                        ? "All Singapore"
                        : current.preferences.preferred_regions
                            .map(label)
                            .join(", ")}
                    </dd>
                  </div>
                  <div>
                    <dt>Weekly times</dt>
                    <dd>
                      {current.preferences.slots.map(slot).join("; ") ||
                        "Any weekly time"}
                    </dd>
                  </div>
                  <div>
                    <dt>From</dt>
                    <dd>
                      {current.preferences.origin_address
                        ? originLabel(
                            current.preferences.origin_address,
                            current.preferences.origin_latitude,
                            current.preferences.origin_longitude,
                          )
                        : "No travel filter"}
                    </dd>
                  </div>
                  <div>
                    <dt>Order</dt>
                    <dd>{current.rankingPriorities.map(label).join(" → ")}</dd>
                  </div>
                </dl>
              </details>
            </section>
            <p className="matching-travel-note">
              Travel times are approximate planning estimates for normal
              conditions, not live bus/train arrivals or traffic. Check Google
              Maps for an updated journey estimate.
            </p>
            <section aria-labelledby="matches-heading">
              <div className="results-heading">
                <h2 id="matches-heading">Matches ({current.counts.matches})</h2>
              </div>
              {current.matches.length ? (
                <div className="results-grid">
                  {current.matches.map((entry) => (
                    <ResultCard
                      key={entry.centre.centre_id}
                      entry={entry}
                      preferences={current.preferences}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState title="No matching lessons">
                  <p>
                    Try changing your subject, weekly times or departure time,
                    or browse the public catalogue.
                  </p>
                  <Link className="button" to="/preferences">
                    Change preferences
                  </Link>
                  <Link className="button" to="/">
                    Browse centres
                  </Link>
                </EmptyState>
              )}
            </section>
          </>
        )
      )}
    </>
  );
}
