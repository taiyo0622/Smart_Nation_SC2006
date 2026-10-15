import type { CentreOffering, Session, TuitionCentre } from "./types.js";

/** Read an actual rate for the SAME session; never substitute another subject/level/format. */
export function sessionOffering(
  centre: TuitionCentre,
  session: Session,
): CentreOffering | null {
  return (
    centre.offerings?.find(
      (o) =>
        o.subject === session.subject &&
        o.level === session.level &&
        o.tutoringType === session.tutoring_type &&
        o.hourlyRate !== null,
    ) ?? null
  );
}

/** Public discovery has no selected lesson: expose the lowest relevant hourly rate, labelled "from". */
export function lowestHourlyRate(
  centre: TuitionCentre,
  filter: { subject?: string | undefined; level?: string | undefined } = {},
): number | null {
  const rates = (centre.offerings ?? [])
    .filter(
      (o) =>
        (!filter.subject || o.subject === filter.subject) &&
        (!filter.level || o.level === filter.level) &&
        o.hourlyRate !== null,
    )
    .map((o) => o.hourlyRate!);
  return rates.length ? Math.min(...rates) : null;
}
