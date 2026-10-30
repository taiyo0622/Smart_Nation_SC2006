import { clockTime as time, singaporeTime } from "../timeDisplay";
import { Link } from "react-router-dom";
import { LessonSaveButton } from "./LessonSaveButton";
import { label } from "../api";
import type {
  AvailabilitySlot,
  MatchResult,
  Preferences,
} from "../../../src/domain/types";

export function slot(value: AvailabilitySlot) {
  return `${label(value.day)} ${time(value.start_time)}–${time(value.end_time)}`;
}
export const unit = (value: "HOURLY" | "MONTHLY" | undefined) =>
  value === "HOURLY" ? "hour" : "month";

/** A user-activated external route check; never implicitly use the device location. */
export function googleDirections(
  entry: MatchResult,
  preferences: Preferences,
): string | null {
  const origin =
    entry.travel?.origin ??
    (preferences.origin_latitude != null && preferences.origin_longitude != null
      ? {
          latitude: Number(preferences.origin_latitude),
          longitude: Number(preferences.origin_longitude),
        }
      : null);
  const destination = {
    latitude: Number(entry.centre.latitude),
    longitude: Number(entry.centre.longitude),
  };
  if (
    !preferences.origin_address ||
    !origin ||
    entry.centre.latitude == null ||
    entry.centre.longitude == null ||
    ![
      origin.latitude,
      origin.longitude,
      destination.latitude,
      destination.longitude,
    ].every(Number.isFinite)
  )
    return null;
  const mode = entry.travel?.mode ?? preferences.primary_transport_mode;
  const query = new URLSearchParams({
    api: "1",
    origin: `${origin.latitude},${origin.longitude}`,
    destination: `${destination.latitude},${destination.longitude}`,
    travelmode:
      mode === "CAR" ? "driving" : mode === "WALKING" ? "walking" : "transit",
  });
  return `https://www.google.com/maps/dir/?${query}`;
}

/** Compact centre discovery card. Exact lesson choice still happens in centre details. */
export function ResultCard({
  entry,
  preferences,
}: {
  entry: MatchResult;
  preferences: Preferences;
}) {
  const fee = entry.fee ?? entry.monthlyFee;
  const travel = entry.travel;
  const directions = googleDirections(entry, preferences);
  return (
    <article className="panel matching-card">
      <header className="matching-card-heading">
        <h3>{entry.centre.name}</h3>
        {entry.rating != null && (
          <span className="matching-rating">★ {entry.rating}/5</span>
        )}
      </header>
      {entry.session && (
        <p className="matching-lesson">
          {entry.session.level} · {label(entry.session.subject)}
          {entry.session.tutoring_type
            ? ` · ${label(entry.session.tutoring_type)} tuition`
            : ""}
          <br />
          {slot(entry.session)}
        </p>
      )}
      <p className="matching-card-meta">
        <strong>
          {fee == null ? "Fee not listed" : `S$${fee}/${unit(entry.feeUnit)}`}
        </strong>
        {entry.centre.region && <span>{label(entry.centre.region)}</span>}
      </p>
      {preferences.origin_address && (
        <div className="matching-journey">
          <dl>
            <div>
              <dt>Leave by</dt>
              <dd>
                {travel?.available && travel.leaveBy
                  ? singaporeTime(travel.leaveBy)
                  : "Not available"}
              </dd>
            </div>
            <div>
              <dt>Total travel time</dt>
              <dd>
                {travel?.available && travel.providerMinutes != null
                  ? `${Math.ceil(travel.providerMinutes)} min`
                  : "Not available"}
              </dd>
            </div>
          </dl>
          {travel?.available && travel.freeFrom && (
            <p className="matching-free-from">
              Free from {singaporeTime(travel.freeFrom)}, which leaves enough
              time to get there.
            </p>
          )}
          {directions && (
            <a
              className="matching-directions"
              href={directions}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
              title="Opens Google Maps. Set your travel date and time there."
            >
              Check in Google Maps ↗
            </a>
          )}
        </div>
      )}
      <div className="matching-card-actions">
        {entry.session && (
          // Saves exactly the lesson shown on this card, with this search's journey.
          <LessonSaveButton
            summary={`${entry.centre.name} · ${label(entry.session.subject)} · ${entry.session.level} · ${slot(entry.session)}`}
            centreId={entry.centre.centre_id}
            sessionId={entry.session.session_id}
            schedule={entry.session}
            level={entry.session.level}
            showRetry={false}
          />
        )}
        <Link className="button" to={`/centres/${entry.centre.centre_id}`}>
          View centre →
        </Link>
      </div>
    </article>
  );
}
