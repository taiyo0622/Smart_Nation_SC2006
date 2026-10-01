import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, MapPin } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { Notice, PageHeading } from "../components/ui";
import { label } from "../api";
import type { CentreDetails, PlacesSnapshot } from "../types";

/** Screen 02 public details; do not invent fee/curriculum/approval for provider-only places. */
export function DetailsPage() {
  const { id, placeId } = useParams(),
    { api } = useAuth();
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
                  <dt>Monthly tuition fee</dt>
                  <dd>
                    {centre?.fee_per_month !== null &&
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
              {centre?.sessions.length ? (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Subject</th>
                        <th>Level</th>
                        <th>Day</th>
                        <th>Time</th>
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
