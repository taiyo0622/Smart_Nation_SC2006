import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useChildren } from "../contexts/ChildContext";
import { usePreferences } from "../contexts/PreferenceContext";
import { EmptyState, Notice, PageHeading } from "../components/ui";
import { label } from "../api";
import { LessonShortlistStatus } from "../components/LessonSaveButton";
import { ResultCard, slot, unit } from "../components/ResultCard";
import { timeRange } from "../timeDisplay";
import { days } from "../types";
import type { MatchingResponse } from "../contexts/PreferenceContext";

/** Seven full-day windows (saved by an earlier version of the page) also mean any day. */
function savedFreeTime(slots: MatchingResponse["preferences"]["slots"]) {
  if (!slots.length) return "Any day, any time";
  const fullWeek =
    slots.length === days.length &&
    days.every((day) =>
      slots.some(
        (s) =>
          s.day === day &&
          s.start_time.startsWith("00:00") &&
          s.end_time.startsWith("23:59"),
      ),
    );
  if (fullWeek) return "Any day";
  return slots.map(slot).join("; ");
}

const notOffered = ["LEVEL_NOT_OFFERED", "SUBJECT_NOT_OFFERED"];
const reasonOrder = [
  "TIME_SLOT_UNAVAILABLE",
  "REGION_NOT_PREFERRED",
  "OVER_BUDGET",
  "TRAVEL_TIME_EXCEEDED",
  "TRAVEL_TIME_UNAVAILABLE",
];
const reasonShort: Record<string, string> = {
  LATE: "not free in time to travel",
  TIME_SLOT_UNAVAILABLE: "free times",
  REGION_NOT_PREFERRED: "regions",
  OVER_BUDGET: "budget",
  TRAVEL_TIME_EXCEEDED: "journey over 60 minutes",
  TRAVEL_TIME_UNAVAILABLE: "journey not planned",
};

/**
 * Summarise why nothing matched from the server's non-match reasons, without naming
 * or listing rejected centres (the compact-results decision keeps those hidden).
 */
function noMatchExplanation(result: MatchingResponse) {
  const subject = label(result.preferences.subject);
  const level = result.child.level;
  const name = result.child.name;
  // The server reports the first failed check, so a centre without this subject and
  // level can still say "time doesn't fit"; only count centres that teach it.
  const teaches = (entry: (typeof result.nonMatches)[number]) =>
    (entry.centre.sessions ?? []).some(
      (session) =>
        session.subject === result.preferences.subject &&
        session.level === level &&
        session.is_active !== false,
    );
  const relevant = result.nonMatches.filter(
    (entry) =>
      entry.failure &&
      !notOffered.includes(entry.failure.category) &&
      teaches(entry),
  );
  const reasonOf = (entry: (typeof relevant)[number]) =>
    entry.failure!.late ? "LATE" : entry.failure!.category;
  if (!relevant.length)
    return {
      reason: `No published centre offers ${subject} for ${level} yet.`,
      detail: null,
      others: [],
    };
  const counts = new Map<string, number>();
  for (const entry of relevant)
    counts.set(reasonOf(entry), (counts.get(reasonOf(entry)) ?? 0) + 1);
  // Lead with "can't get there in time" when present; those lessons are listed below.
  const ranked = [...counts.keys()].sort(
    (a, b) =>
      Number(b === "LATE") - Number(a === "LATE") ||
      counts.get(b)! - counts.get(a)! ||
      reasonOrder.indexOf(a) - reasonOrder.indexOf(b),
  );
  const main = ranked[0]!;
  const reason =
    {
      LATE: `${name} isn't free early enough to get to the ${subject} lessons that fit their times. See "Can't get there in time" below.`,
      TIME_SLOT_UNAVAILABLE: `No ${subject} lesson for ${level} fits the times ${name} is free.`,
      REGION_NOT_PREFERRED: `The ${subject} lessons for ${level} are outside your chosen regions.`,
      OVER_BUDGET: `The ${subject} lessons for ${level} cost more than your budget.`,
      TRAVEL_TIME_EXCEEDED: `The ${subject} lessons for ${level} are more than a 60-minute journey from your starting address.`,
      TRAVEL_TIME_UNAVAILABLE: `Journeys from your starting address could not be planned. Check when they can leave, or try again later.`,
    }[main] ?? "No lesson meets all of your saved settings.";
  let detail: string | null = null;
  if (main === "TIME_SLOT_UNAVAILABLE") {
    const seen = new Set<string>();
    const times = relevant
      .filter((entry) => reasonOf(entry) === "TIME_SLOT_UNAVAILABLE")
      .flatMap((entry) => entry.centre.sessions ?? [])
      .filter(
        (session) =>
          session.subject === result.preferences.subject &&
          session.level === level &&
          session.is_active !== false,
      )
      .sort(
        (a, b) =>
          days.indexOf(a.day as (typeof days)[number]) -
            days.indexOf(b.day as (typeof days)[number]) ||
          a.start_time.localeCompare(b.start_time),
      )
      .map(
        (session) =>
          `${label(session.day)} ${timeRange(session.start_time, session.end_time)}`,
      )
      .filter((text) => !seen.has(text) && !!seen.add(text));
    if (times.length)
      detail = `${subject} lessons for ${level} run on ${times.slice(0, 4).join("; ")}${times.length > 4 ? " and more" : ""}.`;
  }
  return {
    reason,
    detail,
    others: ranked
      .slice(1)
      .map((category) => reasonShort[category] ?? category),
  };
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
                    <dt>Free</dt>
                    <dd>{savedFreeTime(current.preferences.slots)}</dd>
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
                (() => {
                  const why = noMatchExplanation(current);
                  return (
                    <div className="empty-state">
                      <span className="empty-symbol" aria-hidden="true">
                        ↗
                      </span>
                      <h3>No matching lessons</h3>
                      <p>{why.reason}</p>
                      {why.detail && (
                        <p className="empty-detail">{why.detail}</p>
                      )}
                      {!!why.others.length && (
                        <p className="empty-detail">
                          Other centres were ruled out by:{" "}
                          {why.others.join(", ")}.
                        </p>
                      )}
                      <p className="empty-actions">
                        <Link className="button" to="/preferences">
                          Change preferences
                        </Link>{" "}
                        <Link className="button" to="/">
                          Browse centres
                        </Link>
                      </p>
                    </div>
                  );
                })()
              )}
            </section>
            {(() => {
              const late = current.nonMatches.filter(
                (entry) => entry.failure?.late,
              );
              return late.length ? (
                <details className="results-late">
                  <summary>Can't get there in time ({late.length})</summary>
                  <p className="fine-print">
                    These lessons fit the times {current.child.name} is free,
                    but not with the journey from your starting address.
                  </p>
                  <ul>
                    {late.map((entry) => (
                      <li key={entry.centre.centre_id}>
                        <strong>{entry.centre.name}</strong>
                        {entry.session && <span>{slot(entry.session)}</span>}
                        <span>{entry.failure!.message}</span>
                        <Link to={`/centres/${entry.centre.centre_id}`}>
                          View centre →
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null;
            })()}
          </>
        )
      )}
    </>
  );
}
