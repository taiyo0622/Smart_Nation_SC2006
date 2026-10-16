import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useChildren } from "../contexts/ChildContext";
import { usePreferences } from "../contexts/PreferenceContext";
import { EmptyState, Notice, PageHeading } from "../components/ui";
import { label } from "../api";
import type {
  AvailabilitySlot,
  MatchResult,
  Preferences,
} from "../../../src/domain/types";

function time(value: string) {
  const [hour, minute] = value.split(":");
  const hours = Number(hour);
  return `${hours % 12 || 12}:${minute} ${hours >= 12 ? "PM" : "AM"}`;
}
function slot(value: AvailabilitySlot) {
  return `${label(value.day)} ${time(value.start_time)}–${time(value.end_time)}`;
}
const unit = (value: "HOURLY" | "MONTHLY" | undefined) =>
  value === "HOURLY" ? "hour" : "month";

/** A presentation leaf: all selection, classification and ranking remain server-owned. */
function ResultCard({
  entry,
  preferences,
}: {
  entry: MatchResult;
  preferences: Preferences;
}) {
  const fee = entry.fee ?? entry.monthlyFee;
  const travel = entry.travel;
  const hasOrigin = !!preferences.origin_address;
  return (
    <article className="panel matching-card">
      <span className={`badge ${entry.matches ? "approved" : "neutral"}`}>
        {entry.matches ? "✓ Match" : "✕ Not a match"}
      </span>
      <h3>{entry.centre.name}</h3>
      <p>
        {entry.failure?.message ??
          (entry.matches
            ? "Fits your saved academic, budget, region and availability rules."
            : "Explanation unavailable.")}
      </p>
      <dl className="matching-facts">
        <div>
          <dt>Selected lesson</dt>
          <dd>
            {entry.session
              ? `${entry.session.level} · ${label(entry.session.subject)}${entry.session.tutoring_type ? ` · ${label(entry.session.tutoring_type)} tuition` : ""} · ${slot(entry.session)}`
              : "No selected lesson supplied"}
          </dd>
        </div>
        <div>
          <dt>Matched availability</dt>
          <dd>
            {entry.availability
              ? slot(entry.availability)
              : "No matched availability supplied"}
          </dd>
        </div>
        <div>
          <dt>{entry.session ? "Lesson fee" : "Candidate fee for ranking"}</dt>
          <dd>
            {fee == null
              ? "Fee unavailable"
              : `S$${fee}/${unit(entry.feeUnit)}`}
          </dd>
        </div>
        <div>
          <dt>Region</dt>
          <dd>
            {entry.centre.region
              ? label(entry.centre.region)
              : "Region unavailable"}
          </dd>
        </div>
        <div>
          <dt>Provider rating</dt>
          <dd>
            {entry.rating == null ? "Rating unavailable" : `${entry.rating}/5`}
          </dd>
        </div>
        <div>
          <dt>Platform approval</dt>
          <dd>
            {entry.centre.approved
              ? "Approved centre — registration reviewed"
              : "Not approved on this platform"}
          </dd>
        </div>
        <div>
          <dt>Travel</dt>
          <dd>
            {!hasOrigin
              ? "Not applied — no origin saved"
              : !travel
                ? "Travel estimate unavailable or not evaluated for this candidate"
                : !travel.available
                  ? `Unavailable: ${label(travel.status)}${travel.reason ? ` (${label(travel.reason)})` : ""}`
                  : "Primary-mode journey"}
          </dd>
        </div>
        {hasOrigin && (
          <>
            <div>
              <dt>Primary mode</dt>
              <dd>
                {label(travel?.mode ?? preferences.primary_transport_mode)}
              </dd>
            </div>
            <div>
              <dt>Starting location</dt>
              <dd>
                {preferences.origin_address} (
                {travel?.origin.latitude ?? preferences.origin_latitude},{" "}
                {travel?.origin.longitude ?? preferences.origin_longitude})
              </dd>
            </div>
            <div>
              <dt>Provider estimate</dt>
              <dd>
                {travel?.available && travel.providerMinutes != null
                  ? `${travel.providerMinutes} min`
                  : "Unavailable"}
              </dd>
            </div>
            <div>
              <dt>Buffer</dt>
              <dd>
                {travel
                  ? `${travel.bufferMinutes} min`
                  : "No applied buffer supplied"}
              </dd>
            </div>
            <div>
              <dt>Effective journey</dt>
              <dd>
                {entry.effectiveMinutes == null
                  ? "Unavailable"
                  : `${entry.effectiveMinutes} min including buffer`}
              </dd>
            </div>
            {travel && (
              <div>
                <dt>Lesson arrival (Singapore)</dt>
                <dd>
                  {new Date(travel.arrivalTime).toLocaleString("en-SG", {
                    timeZone: "Asia/Singapore",
                    dateStyle: "medium",
                    timeStyle: "short",
                    hour12: true,
                  })}
                </dd>
              </div>
            )}
          </>
        )}
      </dl>
      {entry.feeComments && <p>Fee notes: {entry.feeComments}</p>}
      <Link className="inline-button" to={`/centres/${entry.centre.centre_id}`}>
        View centre →
      </Link>
    </article>
  );
}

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
