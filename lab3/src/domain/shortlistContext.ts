import { z } from "zod";
import { levels, subjects, regions, modes, priorities } from "./types.js";
import { slot, coordinate } from "./validation.js";

/** Private historical annotation, never current eligibility or routing input. */
export const savedTravelContextData = z.strictObject({
  capturedAt: z.iso.datetime(),
  origin: z
    .strictObject({
      address: z.string().trim().min(1).max(500),
      ...coordinate.shape,
    })
    .nullable(),
  mode: z.enum(modes),
  departureTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable(),
  /** Recommended latest departure (Singapore HH:mm); replaces entered departure times. */
  leaveBy: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable()
    .optional(),
  estimate: z
    .strictObject({
      requestedAt: z.iso.datetime(),
      providerMinutes: z.number().nonnegative().max(10080),
      bufferMinutes: z.number().int().min(0).max(60),
      effectiveMinutes: z.number().nonnegative().max(10140),
      timingBasis: z
        .enum(["DEPARTURE_TIMETABLE", "GENERIC_ESTIMATE"])
        .nullable(),
      readyAt: z.iso.datetime().nullable(),
    })
    .nullable(),
});
export type SavedTravelContext = z.infer<typeof savedTravelContextData>;
export type LessonSchedule = {
  day: string;
  start_time: string;
  end_time: string;
};
/** Every journey recorded with this saved lesson, in the order it was saved. */
function savedJourneys(contexts: FoundUsingContext[]): SavedTravelContext[] {
  return contexts
    .filter((c) => c.snapshot.source === "DETAILS" && c.snapshot.travelContext)
    .map(
      (c) =>
        (c.snapshot as Extract<FoundUsingSnapshot, { source: "DETAILS" }>)
          .travelContext!,
    );
}
/**
 * The latest saved journey from each starting place, keyed by its coordinates so
 * the same place saved under different address labels counts once. Saves made
 * without a starting address are left out. Newest first.
 */
export function journeysByOrigin(
  contexts: FoundUsingContext[],
): { key: string; journey: SavedTravelContext }[] {
  const latest = new Map<string, SavedTravelContext>();
  for (const journey of savedJourneys(contexts)) {
    const key = travelOriginKey(journey);
    if (!key) continue;
    const previous = latest.get(key);
    if (
      !previous ||
      Date.parse(journey.capturedAt) > Date.parse(previous.capturedAt)
    )
      latest.set(key, journey);
  }
  return [...latest]
    .map(([key, journey]) => ({ key, journey }))
    .sort(
      (a, b) =>
        Date.parse(b.journey.capturedAt) - Date.parse(a.journey.capturedAt),
    );
}
export function travelOriginKey(context: SavedTravelContext): string | null {
  return context.origin
    ? `${context.origin.latitude.toFixed(6)},${context.origin.longitude.toFixed(6)}`
    : null;
}
const nullableLevel = z.enum(levels).nullable();
const scope = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("REGION"), region: z.enum(regions) }),
  z.strictObject({
    kind: z.literal("RADIUS"),
    ...coordinate.shape,
    radiusKm: z.number().int().min(1).max(20),
  }),
]);
/** Descriptive, private snapshots only: never evidence of permission or a current match. */
export const foundUsingData = z.discriminatedUnion("source", [
  z.strictObject({
    source: z.literal("MATCHING"),
    child: z.strictObject({
      name: z.string().trim().min(1).max(64),
      level: z.enum(levels),
    }),
    subject: z.enum(subjects),
    budget: z.strictObject({
      amount: z.number().nonnegative().max(2000).nullable(),
      unit: z.enum(["HOURLY", "MONTHLY"]),
    }),
    regions: z.array(z.enum(regions)).min(1).max(5),
    availability: z.array(slot).max(50),
    travel: z
      .strictObject({
        address: z.string().min(1).max(500),
        ...coordinate.shape,
        mode: z.enum(modes),
        bufferMinutes: z.number().int().min(0).max(60),
        maxMinutes: z.number().int().min(5).max(120),
      })
      .nullable(),
    ranking: z.array(z.enum(priorities)).min(1).max(3),
    wasMatch: z.boolean(),
    reason: z.string().max(500).nullable(),
  }),
  z.strictObject({
    source: z.literal("DISCOVERY"),
    level: nullableLevel,
    subject: z.enum(subjects).nullable(),
    region: z.enum(regions).nullable(),
    maxHourlyFee: z.number().int().nonnegative().nullable(),
    scope,
    locationLabel: z.string().max(500).nullable(),
  }),
  z.strictObject({
    source: z.literal("DETAILS"),
    travelContext: savedTravelContextData.optional(),
    note: z.string().trim().min(1).max(200).optional(),
  }),
]);
export const shortlistSaveData = z.strictObject({
  foundUsing: foundUsingData.optional(),
});
export type FoundUsingSnapshot = z.infer<typeof foundUsingData>;
export interface FoundUsingContext {
  id: string;
  capturedAt: string;
  snapshot: FoundUsingSnapshot;
}

/** Stable content identity excludes tag IDs/timestamps and ignores set/slot ordering. */
export function foundUsingKey(snapshot: FoundUsingSnapshot): string {
  const value =
    snapshot.source === "MATCHING"
      ? {
          ...snapshot,
          regions: [...new Set(snapshot.regions)].sort(),
          availability: [...snapshot.availability].sort((a, b) =>
            JSON.stringify(a).localeCompare(JSON.stringify(b)),
          ),
        }
      : snapshot;
  const sorted = (item: unknown): unknown =>
    Array.isArray(item)
      ? item.map(sorted)
      : item && typeof item === "object"
        ? Object.fromEntries(
            Object.entries(item)
              .filter(([, value]) => value !== undefined)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([key, value]) => [key, sorted(value)]),
          )
        : item;
  return JSON.stringify(sorted(value));
}
