import { useConversations } from "../contexts/ConversationContext";
import { useEffect, useRef } from "react";
import { LoginLink } from "../components/AuthContinuation";
import { Link, useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, Phone, Clock3 } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import {
  CentreDetailsProvider,
  useCentreDetails,
} from "../contexts/CentreDetailsContext";
import { Notice } from "../components/ui";
import { label } from "../api";
import { LessonShortlistStatus } from "../components/LessonSaveButton";
import { lowestHourlyRate } from "../../../src/domain/pricing";
import { CentreLessonTable } from "../components/CentreLessonTable";
import {
  attributionItems,
  displayTimestamp,
  localSource,
  openingHoursLines,
  readableText,
  safeExternalUrl,
} from "../centreDetailsPresentation";
import "../styles.details.css";

/** Public details keep all fetch/retry state in a route-scoped context. */
export function DetailsPage() {
  const { id, placeId } = useParams();
  return (
    <CentreDetailsProvider id={id} placeId={placeId}>
      <DetailsContent />
    </CentreDetailsProvider>
  );
}
function DetailsContent() {
  const state = useCentreDetails(),
    { account, loading: authLoading } = useAuth();
  const { details, snapshot, providerOnly } = state;
  const centre = details?.centre;
  const name =
    readableText(centre?.name) ??
    readableText(snapshot?.name) ??
    "Tuition centre";
  const address =
    readableText(centre?.address) ??
    readableText(snapshot?.address) ??
    "Address unavailable";
  const mapUrl = centre
    ? (safeExternalUrl(details?.mapUrl) ??
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${address}`)}`)
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(snapshot ? `${name} ${address}` : "tuition centre Singapore")}&query_place_id=${encodeURIComponent(state.placeId ?? "")}`;
  const hourly = centre ? lowestHourlyRate(centre) : null;
  const ready = !!centre || !!snapshot || (providerOnly && !state.loading);
  return (
    <div className="centre-details">
      <LessonShortlistStatus />
      <Link className="back-link" to="/">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the map
      </Link>
      {state.error ? (
        <section className="details-recovery">
          <h1>Centre information unavailable</h1>
          <Notice kind="error">{state.error}</Notice>
          {!state.notFound && (
            <button onClick={() => void state.reload()}>
              Retry centre information
            </button>
          )}
          <p>Return to the map to choose another public centre.</p>
        </section>
      ) : !ready ? (
        <p role="status">Loading centre information…</p>
      ) : (
        <>
          <header className="details-heading">
            <span
              className={`badge ${centre?.approved ? "approved" : "neutral"}`}
            >
              {details?.approvalLabel ??
                "Provider listing · not platform-approved"}
            </span>
            <h1>{name}</h1>
            <p className="details-address">{address}</p>
            <div className="details-actions">
              <a
                className="button primary"
                href={mapUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open in Google Maps
                <ArrowUpRight size={16} aria-hidden="true" />
              </a>
              {centre?.approved && (
                <MessageCentreAction centreId={centre.centre_id} />
              )}
              {centre &&
                !centre.approved &&
                account?.role === "TUITION_CENTRE" &&
                account.status === "ACTIVE" && (
                  <Link
                    className="button"
                    to={`/workspace?claim=${centre.centre_id}`}
                  >
                    Claim for review
                  </Link>
                )}
            </div>
            {!centre?.approved && (
              <p className="details-restriction">
                In-app messaging is unavailable because this listing is not
                currently platform-approved.
              </p>
            )}
          </header>
          <div
            className={`details-overview${providerOnly ? " details-provider-only" : ""}`}
          >
            {centre && (
              <section
                className="details-local"
                aria-labelledby="published-information"
              >
                <h2 id="published-information">About this centre</h2>
                <p className="details-source">
                  {localSource(centre.offering_source)}
                </p>
                <p className="details-description">
                  {readableText(centre.description) ??
                    "No description provided yet."}
                </p>
                <div className="details-contact">
                  <div>
                    <h3>
                      <Phone size={16} aria-hidden="true" />
                      Telephone
                    </h3>
                    <PhoneValue value={centre.phone_number} />
                  </div>
                  <div>
                    <h3>
                      <Clock3 size={16} aria-hidden="true" />
                      Opening hours
                    </h3>
                    <Hours value={centre.opening_hours} />
                  </div>
                </div>
                <dl className="details-facts">
                  <div>
                    <dt>
                      {details?.regionSource === "PUBLISHED"
                        ? "Published region"
                        : "Official region"}
                    </dt>
                    <dd>
                      {centre.region ? label(centre.region) : "Unavailable"}
                    </dd>
                  </div>
                  <div>
                    <dt>Academic levels</dt>
                    <dd>
                      {centre.levels_offered.join(" · ") || "Unavailable"}
                    </dd>
                  </div>
                  <div>
                    <dt>Subjects</dt>
                    <dd>
                      {centre.subjects_offered.map(label).join(" · ") ||
                        "Unavailable"}
                    </dd>
                  </div>
                  <div>
                    <dt>
                      {centre.offerings?.length
                        ? "Hourly fee"
                        : "Legacy monthly fee"}
                    </dt>
                    <dd>
                      {hourly !== null
                        ? `From S$${hourly}/hour`
                        : centre.fee_per_month != null
                          ? `S$${centre.fee_per_month}/month (legacy)`
                          : "Unavailable"}
                    </dd>
                  </div>
                </dl>
                <div className="details-dates">
                  <p>
                    Record updated:{" "}
                    {displayTimestamp(centre.updated_at) ??
                      "Timestamp unavailable"}
                  </p>
                  <p>
                    First published:{" "}
                    {displayTimestamp(centre.published_at) ??
                      "Timestamp unavailable"}
                  </p>
                  <p>
                    Record dates do not verify individual details or lesson
                    availability.
                  </p>
                </div>
              </section>
            )}
            <ProviderInformation />
          </div>
          <section
            className="details-lessons"
            aria-labelledby="published-lessons"
          >
            <div className="details-section-head">
              <h2 id="published-lessons">Published lessons</h2>
              <p>
                Choose a specific slot, then review your selection before
                saving.
              </p>
            </div>
            {centre ? (
              <>
                {!authLoading &&
                  account &&
                  (account.role !== "PARENT" ||
                    account.status !== "ACTIVE") && (
                    <p>
                      Saving lessons is available to active Parent accounts.
                    </p>
                  )}
                <CentreLessonTable centre={centre} />
              </>
            ) : (
              <p>
                This provider listing has no published lesson timetable. Lessons
                cannot be saved here yet.
              </p>
            )}
            <p className="details-availability">
              Published slots and fees do not guarantee seats. Confirm
              arrangements with the centre.
            </p>
          </section>
          <aside className="details-planning">
            <div>
              <h2>Plan around your journey</h2>
              <p>
                Set an explicit origin and departure time in Search Preferences
                for approximate travel estimates.
              </p>
            </div>
            <Link className="button" to="/preferences">
              Search Preferences
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </aside>
        </>
      )}
    </div>
  );
}
function PhoneValue({ value }: { value: unknown }) {
  const phone = readableText(value),
    dial = phone?.replace(/[^\d+]/g, "");
  return phone ? (
    dial && /^\+?\d{5,15}$/.test(dial) ? (
      <a className="details-phone" href={`tel:${dial}`}>
        {phone}
      </a>
    ) : (
      <span>{phone}</span>
    )
  ) : (
    <span className="details-missing">Not supplied</span>
  );
}
function Hours({ value }: { value: unknown }) {
  const lines = openingHoursLines(value);
  return lines.length ? (
    <ul className="details-hours">
      {lines.map((line, i) => (
        <li key={i}>{line}</li>
      ))}
    </ul>
  ) : (
    <span className="details-missing">Not supplied</span>
  );
}
function ProviderInformation() {
  const s = useCentreDetails(),
    { snapshot, providerState, providerLoading } = s;
  const google = snapshot?.source === "Google Places";
  const credits = attributionItems(snapshot?.attributions ?? []);
  return (
    <section
      className="details-provider"
      aria-labelledby="provider-information"
      aria-busy={providerLoading}
    >
      <div className="details-provider-head">
        <h2 id="provider-information">Provider information</h2>
        <span className="details-source">
          {google
            ? "Google Places"
            : (snapshot?.source ?? "Optional live details")}
        </span>
      </div>
      {providerLoading && (
        <p role="status">
          {snapshot
            ? "Refreshing provider information…"
            : "Loading provider information…"}
        </p>
      )}
      {!providerLoading && providerState === "NOT_LINKED" && (
        <p>
          No provider listing is linked. Published local information remains
          available.
        </p>
      )}
      {!providerLoading && providerState === "NOT_CONFIGURED" && (
        <p>
          Live provider information is not configured for this application. It
          is currently unavailable.
          {snapshot && " Showing the last retrieved information below."}
        </p>
      )}
      {!providerLoading && providerState === "UNAVAILABLE" && (
        <Notice kind="error">
          {s.providerError ||
            "Provider information is temporarily unavailable."}{" "}
          {snapshot
            ? "Showing the last retrieved information below."
            : "Try again without leaving this centre."}
        </Notice>
      )}
      {snapshot && (
        <>
          <div className="details-rating">
            <strong>{snapshot.rating ?? "Unavailable"}</strong>
            <div>
              <span>
                Provider rating{snapshot.rating != null ? " / 5" : ""}
              </span>
              <span>
                {snapshot.reviewCount != null
                  ? `${snapshot.reviewCount} ${snapshot.reviewCount === 1 ? "review" : "reviews"}`
                  : "Review count unavailable"}
              </span>
            </div>
          </div>
          <dl className="details-provider-facts">
            <div>
              <dt>Telephone</dt>
              <dd>
                <PhoneValue value={snapshot.phone} />
              </dd>
            </div>
            <div>
              <dt>Opening hours</dt>
              <dd>
                <Hours value={snapshot.openingHours} />
              </dd>
            </div>
          </dl>
          <p className="details-provider-date">
            Retrieved:{" "}
            {displayTimestamp(snapshot.retrievedAt) ?? "Timestamp unavailable"}.
            This is a retrieval time, not the business’s last update.
          </p>
          <div className="details-attribution">
            {google ? (
              <span className="details-google" translate="no">
                Google Maps
              </span>
            ) : (
              <span>{snapshot.source}</span>
            )}
            {credits.map((credit, i) => (
              <span key={i}>
                {credit.url ? (
                  <a
                    href={credit.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {credit.name}
                  </a>
                ) : (
                  credit.name
                )}
              </span>
            ))}
          </div>
        </>
      )}
      {providerState !== "NOT_LINKED" && providerState !== "NOT_CONFIGURED" && (
        <button
          className="button details-refresh"
          disabled={providerLoading}
          onClick={() => void s.retryProvider()}
        >
          {providerLoading
            ? "Loading provider details…"
            : providerState === "UNAVAILABLE"
              ? "Retry provider details"
              : "Refresh provider details"}
        </button>
      )}
      <p className="details-provider-note">
        Provider data can be incomplete. It does not establish platform
        approval.
      </p>
    </section>
  );
}
/** The backend rechecks approval; this action does not infer permissions from a label. */
function MessageCentreAction({ centreId }: { centreId: string }) {
  const { account, loading } = useAuth();
  if (loading) return <p role="status">Checking messaging access…</p>;
  if (!account)
    return (
      <LoginLink className="button secondary" role="PARENT">
        Log in to message centre
      </LoginLink>
    );
  return account.role === "PARENT" && account.status === "ACTIVE" ? (
    <ParentMessageAction centreId={centreId} />
  ) : (
    <p className="details-restriction">
      Messaging is available to active Parent accounts.
    </p>
  );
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
