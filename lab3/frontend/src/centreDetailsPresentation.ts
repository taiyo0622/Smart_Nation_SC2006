/** Small display-only normalizers; never infer schedules or provider/business freshness. */
export function readableText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
export function openingHoursLines(value: unknown): string[] {
  if (typeof value === "string") return value.trim() ? [value.trim()] : [];
  if (Array.isArray(value))
    return value.flatMap((v) => (readableText(v) ? [readableText(v)!] : []));
  if (!value || typeof value !== "object") return [];
  const record = value as Record<string, unknown>;
  for (const key of ["weekdayDescriptions", "weekday_text"])
    if (Array.isArray(record[key])) return openingHoursLines(record[key]);
  // Existing centre form stores a human-entered description; legacy weekday maps also occur.
  const description =
    readableText(record.notes) ?? readableText(record.description);
  if (description) return [description];
  const days = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ];
  return days.flatMap((day) => {
    const entry = Object.entries(record).find(
      ([key]) => key.toLowerCase() === day,
    );
    const text = readableText(entry?.[1]);
    return text ? [`${day[0]!.toUpperCase()}${day.slice(1)}: ${text}`] : [];
  });
}
export function displayTimestamp(value: unknown): string | null {
  if (typeof value !== "string" && !(value instanceof Date)) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return `${new Intl.DateTimeFormat("en-SG", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Singapore" }).format(date)} SGT`;
}
export function safeExternalUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export function attributionItems(
  values: unknown[],
): { name: string; url: string | null }[] {
  return values.flatMap((value) => {
    if (typeof value === "string")
      return readableText(value) ? [{ name: value, url: null }] : [];
    if (!value || typeof value !== "object") return [];
    const record = value as Record<string, unknown>,
      name = readableText(record.provider) ?? readableText(record.displayName);
    return name
      ? [{ name, url: safeExternalUrl(record.providerUri ?? record.uri) }]
      : [];
  });
}
export function localSource(value: string | undefined): string {
  switch (value) {
    case "CENTRE_MANAGED":
      return "Centre-published information";
    case "CURATED":
      return "Curated project dataset";
    case "SYNTHETIC":
      return "Synthetic project data";
    case "PROVIDER_ONLY":
      return "Stored provider listing reference";
    default:
      return "Published local information · source unspecified";
  }
}
