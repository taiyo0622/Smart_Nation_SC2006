import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useChildren } from "../contexts/ChildContext";
import { usePreferences } from "../contexts/PreferenceContext";
import { EmptyState, Notice, PageHeading } from "../components/ui";
import { label } from "../api";
import { LessonShortlistStatus } from "../components/LessonSaveButton";
import { ResultCard, slot } from "../components/ResultCard";
import { timeRange } from "../timeDisplay";
import { days } from "../types";
import type { MatchingResponse } from "../contexts/PreferenceContext";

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
  } = usePreferences();
  useEffect(() => {
    void ensureMatches();
  }, [ensureMatches]);
  const current = result && !stale && !rankingPending ? result : null;
  return (
    <>
      <LessonShortlistStatus />
      <PageHeading
        eyebrow="Your personalised search"
        title="Matching results"
        description={
          selected && preferenceAction !== "required"
            ? "Lessons that fit the search shown above. Change it with Edit preferences."
            : "Your child's matching lessons will appear here once you've set them up."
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
        <SetupSteps step={1} />
      ) : preferenceAction === "required" ? (
        <SetupSteps step={2} childName={selected.name} />
      ) : preferenceAction ? (
        <EmptyState title="Update this child's preferences">
          <Link to="/preferences">Review preferences</Link> before finding
          matches.
        </EmptyState>
      ) : matchBusy || (!loaded && !preferenceError) ? (
        <p role="status">
          {rankingPending ? "Updating result order…" : "Finding matches…"}
        </p>
      ) : (
        current && (
          <>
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

/**
 * First-time guide on Results: a parent needs a child, then their preferences,
 * before there is anything to match.
 */
function SetupSteps({ step, childName }: { step: 1 | 2; childName?: string }) {
  const steps = [
    "Add your child: name, level and subjects",
    "Set what they need: subject, area, budget and free time",
    "See matching lessons here, and save the ones you like",
  ];
  return (
    <section className="panel setup-steps" aria-label="Get started">
      <h2>
        {step === 1
          ? "Let's find lessons for your child"
          : `Next, tell us what ${childName} needs`}
      </h2>
      <ol>
        {steps.map((text, i) => (
          <li
            key={text}
            className={i + 1 < step ? "done" : i + 1 === step ? "current" : ""}
            aria-current={i + 1 === step ? "step" : undefined}
          >
            {text}
          </li>
        ))}
      </ol>
      {step === 1 ? (
        <Link className="button primary" to="/children">
          Add your child
        </Link>
      ) : (
        <Link className="button primary" to="/preferences">
          Set up preferences
        </Link>
      )}
    </section>
  );
}
