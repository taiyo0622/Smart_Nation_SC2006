import { timeRange } from "../timeDisplay";
import type { ProfileData } from "../../../src/domain/validation";
import { label } from "../api";

export interface CentreProfileSummaryProps {
  profile: Partial<ProfileData>;
}
/** Reusable, read-only leaf for draft previews and immutable submitted snapshots. */
export function CentreProfileSummary({ profile }: CentreProfileSummaryProps) {
  // New registration snapshots intentionally omit all lesson fields. Historical
  // full-profile snapshots remain readable, without making lessons look required
  // on today's identity-only administrator review.
  const hasLessons =
    profile.offerings !== undefined ||
    profile.sessions !== undefined ||
    profile.feePerMonth !== undefined;
  const facts = [
    ["Centre name", profile.name],
    ["Business registration identifier", profile.businessIdentifier],
    ["Address", profile.address],
    ["Postal code", profile.postalCode],
    ["Contact email", profile.contactEmail],
    ["Telephone", profile.phoneNumber],
    ["Region", profile.region ? label(profile.region) : undefined],
    ["Latitude", profile.latitude],
    ["Longitude", profile.longitude],
    ...(!hasLessons || profile.offerings?.length
      ? []
      : [["Legacy monthly fee (S$)", profile.feePerMonth]]),
    ...(hasLessons
      ? [
          ["Academic levels", profile.levelsOffered?.join(" · ")],
          ["Subjects", profile.subjectsOffered?.map(label).join(" · ")],
        ]
      : []),
    ["Description", profile.description],
    [
      "Opening hours",
      profile.openingHours
        ? Object.entries(profile.openingHours)
            .map(
              ([day, hours]) =>
                `${day}: ${typeof hours === "object" ? JSON.stringify(hours) : String(hours)}`,
            )
            .join("; ")
        : undefined,
    ],
  ];
  return (
    <div className="profile-summary">
      <dl className="facts">
        {facts.map(([title, value]) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd>
              {value === undefined || value === ""
                ? "Not supplied"
                : String(value)}
            </dd>
          </div>
        ))}
      </dl>
      {profile.offerings?.length ? (
        <>
          <h3>Hourly tuition fees</h3>
          <div className="offering-summary">
            {profile.offerings.map((o, i) => (
              <article key={i}>
                <h4>
                  {o.level} · {label(o.subject)} · {label(o.tutoringType)}
                </h4>
                <p>
                  {o.hourlyRate === null
                    ? "Fee not supplied"
                    : `S$${o.hourlyRate.toFixed(2)} / hour`}
                </p>
                {o.feeComments && <p>{o.feeComments}</p>}
              </article>
            ))}
          </div>
        </>
      ) : null}
      {hasLessons && <h3>Lesson timetable</h3>}
      {profile.sessions?.length ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Day</th>
                <th>Time</th>
                <th>Subject</th>
                <th>Level</th>
              </tr>
            </thead>
            <tbody>
              {profile.sessions.map((s, i) => (
                <tr key={i}>
                  <td>{label(s.day)}</td>
                  <td>{timeRange(s.startTime, s.endTime)}</td>
                  <td>
                    {label(s.subject)}
                    {s.tutoringType ? ` · ${label(s.tutoringType)}` : ""}
                  </td>
                  <td>{s.level}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : hasLessons ? (
        <p>No lessons supplied.</p>
      ) : null}
    </div>
  );
}
