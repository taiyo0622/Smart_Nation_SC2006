import { useConversations } from "../contexts/ConversationContext";
import { useEffect, useRef, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, MapPin } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { Notice, PageHeading } from "../components/ui";
import { label } from "../api";
import type { CentreDetails, PlacesSnapshot } from "../types";
import {
  LessonSaveButton,
  LessonShortlistStatus,
} from "../components/LessonSaveButton";
import { sessionOffering, lowestHourlyRate } from "../../../src/domain/pricing";

/** Screen 02 public details; do not invent fee/curriculum/approval for provider-only places. */
export function DetailsPage() {
  const { id, placeId } = useParams(),
    { api, account } = useAuth();
  const [details, setDetails] = useState<CentreDetails | null>(null),
    [place, setPlace] = useState<PlacesSnapshot | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    setError("");
    setDetails(null);
    setPlace(null);
    const request = placeId
      ? api
          .request<PlacesSnapshot>(
            `/centres/places/${encodeURIComponent(placeId)}`,
          )
          .then((value) => {
            if (alive) setPlace(value);
          })
      : api
          .request<CentreDetails>(`/centres/${encodeURIComponent(id ?? "")}`)
          .then((value) => {
            if (alive) setDetails(value);
          });
    void request.catch((failure) => {
      if (alive)
        setError(
          failure instanceof Error ? failure.message : "Unable to load details",
        );
    });
    return () => {
      alive = false;
    };
  }, [api, id, placeId]);
  const centre = details?.centre,
    snapshot = details?.snapshot ?? place;
  return (
    <>
      <LessonShortlistStatus />
      <Link className="back-link" to="/">
        <ArrowLeft size={16} />
        Back to the map
      </Link>
      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : !centre && !place ? (
        <p role="status">Loading centre information…</p>
      ) : (
        <>
          <PageHeading
            eyebrow="A closer look"
            title={centre?.name ?? place?.name ?? "Tuition centre"}
            description={
              centre?.address ?? place?.address ?? "Address unavailable"
            }
          />
          <div className="details-grid">
            <section className="panel">
              <span
                className={`badge ${centre?.approved ? "approved" : "neutral"}`}
              >
                {details?.approvalLabel ??
                  "Provider listing · not platform-approved"}
              </span>
              <h2>Learning at a glance</h2>
              <dl className="facts">
                <div>
                  <dt>
                    {centre?.offerings?.length
                      ? "Hourly tuition fee (from)"
                      : "Legacy monthly tuition fee"}
                  </dt>
                  <dd>
                    {centre && lowestHourlyRate(centre) !== null
                      ? `From S$${lowestHourlyRate(centre)}/hour`
                      : centre?.fee_per_month !== null &&
                          centre?.fee_per_month !== undefined
                        ? `S$${centre.fee_per_month}`
                        : "Unavailable"}
                  </dd>
                </div>
                <div>
                  <dt>Academic levels</dt>
                  <dd>{centre?.levels_offered.join(" · ") || "Unavailable"}</dd>
                </div>
                <div>
                  <dt>Subjects</dt>
                  <dd>
                    {centre?.subjects_offered.map(label).join(" · ") ||
                      "Unavailable"}
                  </dd>
                </div>
                <div>
                  <dt>Official region</dt>
                  <dd>
                    {centre?.region ? label(centre.region) : "Unavailable"}
                  </dd>
                </div>
                <div>
                  <dt>Live provider rating</dt>
                  <dd>{snapshot?.rating ?? "Unavailable"}</dd>
                </div>
              </dl>
              <h2>Session timetable</h2>
              {centre?.offerings?.length ? (
                <section>
                  <h3>Offered lessons and hourly fees</h3>
                  {centre.offerings.map((offering, i) => (
                    <article key={i}>
                      <h4>
                        {offering.level} · {label(offering.subject)} ·{" "}
                        {label(offering.tutoringType)}
                      </h4>
                      <p>
                        S${offering.hourlyRate?.toFixed(2) ?? "Unavailable"} /
                        hour
                      </p>
                      {offering.feeComments && (
                        <p>Fee notes: {offering.feeComments}</p>
                      )}
                    </article>
                  ))}
                </section>
              ) : null}
              {centre?.sessions.length ? (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Subject</th>
                        <th>Level</th>
                        <th>Day</th>
                        <th>Time</th>
                        <th>Format / fee</th>
                        <th>Save lesson</th>
                      </tr>
                    </thead>
                    <tbody>
                      {centre.sessions.map((session) => (
                        <tr key={session.session_id}>
                          <td>{label(session.subject)}</td>
                          <td>{session.level}</td>
                          <td>{label(session.day)}</td>
                          <td>
                            {session.start_time}–{session.end_time}
                          </td>
                          <td>
                            {session.tutoring_type
                              ? label(session.tutoring_type)
                              : "Format unavailable"}
                            <br />
                            {sessionOffering(centre, session)?.hourlyRate !=
                            null
                              ? `S$${sessionOffering(centre, session)!.hourlyRate}/hour`
                              : !centre.offerings?.length &&
                                  centre.fee_per_month != null
                                ? `S$${centre.fee_per_month}/month (legacy)`
                                : "Fee unavailable"}
                          </td>
                          <td>
                            <LessonSaveButton
                              summary={`${centre.name} · ${label(session.subject)} · ${session.level} · ${label(session.day)} ${session.start_time.slice(0, 5)}–${session.end_time.slice(0, 5)}`}
                              centreId={centre.centre_id}
                              sessionId={session.session_id}
                              schedule={session}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>No published timetable available.</p>
              )}
            </section>
            <aside className="panel">
              <MapPin size={26} />
              <h2>Plan your next step</h2>
              <p>
                Choose a published lesson slot above to save it. Centre-only
                provider listings need published lessons before they can be
                saved.
              </p>
              {centre &&
                !centre.approved &&
                account?.role === "TUITION_CENTRE" && (
                  <Link
                    className="button"
                    to={`/workspace?claim=${centre.centre_id}`}
                  >
                    Claim this local listing for review
                  </Link>
                )}
              {centre?.approved && (
                <MessageCentreAction centreId={centre.centre_id} />
              )}
              <p>{centre?.address ?? place?.address}</p>
              <p className="fine-print">
                Offerings are published local information. Ratings are live
                provider information; neither guarantees availability.
              </p>
              <Link className="button primary" to="/preferences">
                Set search preferences
              </Link>
            </aside>
          </div>
        </>
      )}
    </>
  );
}

/** The backend rechecks approval; this action does not infer permissions from a label. */
function MessageCentreAction({ centreId }: { centreId: string }) {
  const { account } = useAuth();
  if (!account)
    return (
      <Link className="button secondary" to="/auth">
        Log in to message centre
      </Link>
    );
  return account.role === "PARENT" ? (
    <ParentMessageAction centreId={centreId} />
  ) : null;
}
function ParentMessageAction({ centreId }: { centreId: string }) {
  const chat = useConversations(),
    navigate = useNavigate();
  const current = useRef(centreId),
    mounted = useRef(true);
  current.current = centreId;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return (
    <div className="message-centre-action">
      <button
        className="button secondary"
        disabled={chat.opening}
        onClick={() => {
          void chat.open(centreId).then((id) => {
            if (id && mounted.current && current.current === centreId)
              navigate(`/messages/${id}`);
          });
        }}
      >
        {chat.opening ? "Opening…" : "Message centre"}
      </button>
      {chat.openingCentreId === centreId && chat.openError && (
        <Notice kind="error">{chat.openError}</Notice>
      )}
    </div>
  );
}
