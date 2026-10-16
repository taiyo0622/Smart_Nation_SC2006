import type { FoundUsingSnapshot } from "../../../src/domain/shortlistContext";
import { Link } from "react-router-dom";
import { label } from "../api";
import { ShortlistToggle } from "./ShortlistToggle";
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
export function slot(value: AvailabilitySlot) {
  return `${label(value.day)} ${time(value.start_time)}–${time(value.end_time)}`;
}
export const unit = (value: "HOURLY" | "MONTHLY" | undefined) =>
  value === "HOURLY" ? "hour" : "month";

/** A presentation leaf: all selection, classification and ranking remain server-owned. */
export function ResultCard({
  entry,
  preferences,
  context,
}: {
  entry: MatchResult;
  preferences: Preferences;
  context?: FoundUsingSnapshot | undefined;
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
      <ShortlistToggle
        centreId={entry.centre.centre_id}
        {...(context ? { context } : {})}
      />
      <Link className="inline-button" to={`/centres/${entry.centre.centre_id}`}>
        View centre →
      </Link>
    </article>
  );
}
