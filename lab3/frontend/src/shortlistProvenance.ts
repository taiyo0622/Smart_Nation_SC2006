import { MAX_EFFECTIVE_TRAVEL_MINUTES } from "../../src/domain/travelPolicy";
import {
  foundUsingData,
  type FoundUsingSnapshot,
} from "../../src/domain/shortlistContext";
import type { MatchingResponse } from "./contexts/PreferenceContext";
import type { MatchResult } from "../../src/domain/types";

/** Copy the displayed saved response, never today's child selection or preference draft. */
export function matchingFoundUsing(
  response: MatchingResponse,
  entry: MatchResult,
): FoundUsingSnapshot | undefined {
  const p = response.preferences;
  const parsed = foundUsingData.safeParse({
    source: "MATCHING",
    child: { name: response.child.name, level: response.child.level },
    subject: p.subject,
    budget: {
      amount: p.budget === null ? null : Number(p.budget),
      unit: p.budget_unit ?? "MONTHLY",
    },
    regions: p.preferred_regions,
    availability: p.slots.map((value) => ({
      day: value.day,
      startTime: value.start_time.slice(0, 5),
      endTime: value.end_time.slice(0, 5),
    })),
    travel: p.origin_address
      ? {
          address: p.origin_address,
          latitude: Number(p.origin_latitude),
          longitude: Number(p.origin_longitude),
          mode: p.primary_transport_mode,
          bufferMinutes: entry.travel?.bufferMinutes ?? 0,
          maxMinutes: MAX_EFFECTIVE_TRAVEL_MINUTES,
        }
      : null,
    ranking: response.rankingPriorities,
    wasMatch: entry.matches,
    reason: entry.failure?.message ?? null,
  });
  return parsed.success ? parsed.data : undefined;
}
