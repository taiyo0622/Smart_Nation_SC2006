import type {
  Mode,
  Preferences,
  Session,
  TravelEstimate,
  TuitionCentre,
} from "../domain/types.js";
import { days } from "../domain/types.js";
import type { RoutingGateway } from "../gateways/ports.js";

/** Next occurrence of the weekly lesson in Asia/Singapore (UTC+08:00, no DST). */
export function lessonArrival(session: Session, now = new Date()): string {
  const singapore = new Date(now.getTime() + 8 * 3600000);
  const today = (singapore.getUTCDay() + 6) % 7;
  const target = days.indexOf(session.day as (typeof days)[number]);
  const [hours, minutes] = session.start_time.split(":").map(Number);
  let arrival = Date.UTC(
    singapore.getUTCFullYear(),
    singapore.getUTCMonth(),
    singapore.getUTCDate() + ((target - today + 7) % 7),
    hours! - 8,
    minutes!,
  );
  if (arrival <= now.getTime()) arrival += 7 * 86400000;
  return new Date(arrival).toISOString();
}
/** UC-07a/13. Sends only coordinates/mode/arrival and keeps independent failures independent. */
export class TravelControl {
  /**
   * Construct TravelControl with routing.
   *
   * Retain injected collaborators so use-case orchestration can be tested independently
   * of HTTP and external providers. Construction performs no business write.
   */
  constructor(private readonly routing: RoutingGateway) {}
  /**
   * Expose the routing provider’s supported journey semantics.
   *
   * Distinguish general transport modes from modes that honour lesson arrival times;
   * the UI should not assume every mode supports every timing request.
   */
  reportCapabilities() {
    return this.routing.reportCapabilities();
  }

  /**
   * Build one lesson-specific travel estimate or explicit unavailable outcome.
   *
   * Skip travel when no origin is saved; otherwise request the next Singapore lesson
   * arrival. Verify usable duration, arrival semantics and bus-only legs before adding
   * the configured buffer. Preserve provider precision and normalize failure
   * categories.
   */
  async computeTravel(
    preferences: Preferences,
    centre: TuitionCentre,
    session: Session,
    mode: Mode,
  ): Promise<TravelEstimate | null> {
    // No origin means travel is not applicable, not a zero-minute successful journey.
    if (!preferences.origin_address) return null;
    const arrivalTime = lessonArrival(session);
    const origin = {
      latitude: Number(preferences.origin_latitude),
      longitude: Number(preferences.origin_longitude),
    };
    const base = {
      centreId: centre.centre_id,
      sessionId: session.session_id,
      mode,
      arrivalTime,
      origin,
      requestedAt: new Date().toISOString(),
      bufferMinutes: preferences.buffer_minutes ?? 0,
    };
    if (centre.latitude === null || centre.longitude === null)
      return {
        ...base,
        status: "NO_ROUTE",
        available: false,
        minutes: null,
        providerMinutes: null,
        effectiveMinutes: null,
        reason: "DESTINATION_UNAVAILABLE",
        honoursArrival: false,
        transitVehicles: [],
      };
    let route;
    try {
      route = await this.routing.estimateJourney({
        origin,
        destination: {
          latitude: Number(centre.latitude),
          longitude: Number(centre.longitude),
        },
        mode,
        arrivalTime,
      });
    } catch {
      route = {
        available: false,
        minutes: null,
        reason: "PROVIDER_FAILURE",
        honoursArrival: false,
        transitVehicles: [],
      };
    }
    // A route duration is unusable if the provider cannot honour the lesson arrival request.
    if (
      route.available &&
      (!route.honoursArrival ||
        route.minutes === null ||
        !Number.isFinite(route.minutes) ||
        route.minutes < 0)
    )
      route = {
        ...route,
        available: false,
        minutes: null,
        reason: "ARRIVAL_TIMING_UNSUPPORTED",
      };
    if (
      route.available &&
      mode === "BUS" &&
      (!route.transitVehicles.length ||
        route.transitVehicles.some(
          (v) => !["BUS", "INTERCITY_BUS", "TROLLEYBUS"].includes(v),
        ))
    )
      route = {
        ...route,
        available: false,
        minutes: null,
        reason: "BUS_ONLY_UNVERIFIED",
      };
    // Normalize provider outcomes for the UI while keeping duration precision until display.
    const status: TravelEstimate["status"] = route.available
      ? "AVAILABLE"
      : route.reason === "TIMEOUT"
        ? "TIMED_OUT"
        : route.reason === "ARRIVAL_TIMING_UNSUPPORTED"
          ? "UNSUPPORTED_TIMING"
          : route.reason === "BUS_ONLY_UNVERIFIED"
            ? "UNSUPPORTED_MODE"
            : route.reason === "NO_ROUTE"
              ? "NO_ROUTE"
              : "PROVIDER_ERROR";
    return {
      ...base,
      ...route,
      status,
      providerMinutes: route.available ? route.minutes : null,
      effectiveMinutes:
        route.available && route.minutes !== null
          ? route.minutes + base.bufferMinutes
          : null,
    };
  }

  /**
   * Compute independent mode estimates for the supplied lesson(s).
   *
   * Run session/mode pairs concurrently, retain each outcome and derive the shortest
   * known buffered duration. No-origin comparisons are marked not applicable; this
   * method does not persist preference changes.
   */
  async compareModes(
    preferences: Preferences,
    centre: TuitionCentre,
    sessions: Session[],
    modes: Mode[],
  ) {
    const estimates = (
      await Promise.all(
        sessions.flatMap((session) =>
          modes.map((mode) =>
            this.computeTravel(preferences, centre, session, mode),
          ),
        ),
      )
    ).filter((v): v is TravelEstimate => v !== null);
    const available = estimates.filter((e) => e.effectiveMinutes !== null);
    const shortest = available.length
      ? Math.min(...available.map((e) => e.effectiveMinutes!))
      : null;
    return {
      centreId: centre.centre_id,
      origin: preferences.origin_address,
      primaryMode: preferences.primary_transport_mode,
      estimates,
      shortestEffectiveMinutes: shortest,
      notApplicable: !preferences.origin_address,
      addOrigin: !preferences.origin_address,
    };
  }
}
