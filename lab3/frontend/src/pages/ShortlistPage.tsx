import { FoundUsingTags } from "../components/FoundUsingTags";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useShortlist } from "../contexts/ShortlistContext";
import {
  ShortlistStatus,
  ShortlistToggle,
} from "../components/ShortlistToggle";
import { EmptyState, Notice, PageHeading } from "../components/ui";
import { lowestHourlyRate } from "../../../src/domain/pricing";
import { SHORTLIST_LIMIT } from "../../../src/domain/shortlist";
import { label } from "../api";

/** A Parent's manually saved collection, independent of child/search preferences. */
export function ShortlistPage() {
  const {
    entries,
    visibleEntries,
    loaded,
    loading,
    busy,
    reload,
    subjectFilter,
    dayFilter,
    setSubjectFilter,
    setDayFilter,
    clearFilters,
    subjectOptions,
    dayOptions,
  } = useShortlist();
  useEffect(() => {
    void reload();
  }, [reload]);
  const filtering = !!(subjectFilter || dayFilter);
  return (
    <>
      <PageHeading
        eyebrow="Keep your options close"
        title="Your shortlist"
        description={`Up to ${SHORTLIST_LIMIT} saved centres, shared across your Parent account. Explore any subject or lesson day.`}
        action={
          <button
            className="button"
            disabled={loading || busy}
            onClick={() => void reload()}
          >
            Refresh shortlist
          </button>
        }
      />
      <ShortlistStatus />
      {loaded && (
        <p className="shortlist-count">
          {entries.length}/{SHORTLIST_LIMIT} centres saved
        </p>
      )}
      {loaded && entries.length >= SHORTLIST_LIMIT && (
        <Notice>
          Your shortlist is full. Remove a saved centre before adding another.
        </Notice>
      )}
      {loading && <p role="status">Loading saved centres…</p>}
      {!loading && loaded && (
        <>
          {entries.length === 0 ? (
            <EmptyState title="Start your shortlist">
              <Link to="/">Find centres on the map</Link> or{" "}
              <Link to="/results">review your matches</Link>, then save centres
              you want to revisit.
            </EmptyState>
          ) : (
            <>
              <section className="panel" aria-label="Filter saved centres">
                <div className="field-pair">
                  <label>
                    Subject
                    <select
                      value={subjectFilter}
                      onChange={(event) => setSubjectFilter(event.target.value)}
                    >
                      <option value="">All subjects</option>
                      {subjectOptions.map((subject) => (
                        <option key={subject} value={subject}>
                          {label(subject)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Lesson day
                    <select
                      value={dayFilter}
                      onChange={(event) => setDayFilter(event.target.value)}
                    >
                      <option value="">All days</option>
                      {dayOptions.map((day) => (
                        <option key={day} value={day}>
                          {label(day)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {filtering && (
                  <button className="button" onClick={clearFilters}>
                    Clear filters
                  </button>
                )}
                <p role="status">
                  Showing {visibleEntries.length} of {entries.length} saved
                  centres
                </p>
              </section>
              {!visibleEntries.length ? (
                <EmptyState title="No saved centres fit these filters">
                  <button className="inline-button" onClick={clearFilters}>
                    Show all saved centres
                  </button>{" "}
                  to explore your full shortlist.
                </EmptyState>
              ) : (
                <div className="results-grid shortlist-grid">
                  {visibleEntries.map((entry) => {
                    const centre = entry.centre;
                    const rate = centre ? lowestHourlyRate(centre) : null;
                    const subjects = centre
                      ? [
                          ...new Set([
                            ...centre.subjects_offered,
                            ...(centre.offerings ?? []).map(
                              (value) => value.subject,
                            ),
                            ...centre.sessions.map((value) => value.subject),
                          ]),
                        ]
                      : [];
                    const days = centre
                      ? [
                          ...new Set(
                            centre.sessions.map((session) => session.day),
                          ),
                        ]
                      : [];
                    return (
                      <article
                        className="panel matching-card"
                        key={entry.centreId}
                      >
                        <span
                          className={`badge ${centre?.approved ? "approved" : "neutral"}`}
                        >
                          {centre
                            ? centre.approved
                              ? "Approved centre"
                              : "Not platform-approved"
                            : entry.pendingDetails
                              ? "Saved · details pending"
                              : "Unavailable centre"}
                        </span>
                        <h3>
                          {centre?.name ??
                            (entry.pendingDetails
                              ? "Saved centre"
                              : "This centre is no longer publicly available")}
                        </h3>
                        <FoundUsingTags contexts={entry.foundContexts ?? []} />
                        {centre ? (
                          <>
                            <p>{centre.address}</p>
                            <dl className="matching-facts">
                              <div>
                                <dt>Published fees</dt>
                                <dd>
                                  {rate !== null
                                    ? `From S$${rate}/hour`
                                    : centre.fee_per_month != null
                                      ? `S$${centre.fee_per_month}/month (legacy)`
                                      : "Fee unavailable"}
                                </dd>
                              </div>
                              <div>
                                <dt>Subjects</dt>
                                <dd>
                                  {subjects.length
                                    ? subjects.map(label).join(" · ")
                                    : "Unavailable"}
                                </dd>
                              </div>
                              <div>
                                <dt>Academic years</dt>
                                <dd>
                                  {centre.levels_offered.join(" · ") ||
                                    "Unavailable"}
                                </dd>
                              </div>
                              <div>
                                <dt>Lesson days</dt>
                                <dd>
                                  {days.length
                                    ? days.map(label).join(" · ")
                                    : "No published timetable"}
                                </dd>
                              </div>
                            </dl>
                          </>
                        ) : (
                          <p>
                            {entry.pendingDetails
                              ? "Your save succeeded. Refresh to load centre details."
                              : `It still counts towards your ${SHORTLIST_LIMIT} saved entries. Remove it to free a space.`}
                          </p>
                        )}
                        <ShortlistToggle centreId={entry.centreId} />
                        {centre && (
                          <Link
                            className="inline-button"
                            to={`/centres/${entry.centreId}`}
                          >
                            View centre →
                          </Link>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}
