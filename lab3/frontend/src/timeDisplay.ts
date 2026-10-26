/** Recurring lesson times are Singapore wall-clock values, not UTC instants. */
export function clockTime(value: string | null | undefined): string {
  if (!value) return "Not recorded";
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/.exec(
    value,
  );
  if (!match) return "Time unavailable";
  const hour = Number(match[1]);
  return `${hour % 12 || 12}:${match[2]} ${hour >= 12 ? "PM" : "AM"}`;
}
export const timeRange = (start: string, end: string) =>
  `${clockTime(start)}–${clockTime(end)}`;
/** Timestamp display only; never changes stored ISO timestamps or schedule values. */
export function singaporeTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Time unavailable"
    : date
        .toLocaleTimeString("en-SG", {
          timeZone: "Asia/Singapore",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        })
        .toUpperCase();
}
