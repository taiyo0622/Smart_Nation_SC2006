import {
  automaticTravelBuffer,
  MAX_EFFECTIVE_TRAVEL_MINUTES,
} from "../domain/travelPolicy.js";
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
/** UC-07a/13. Sends only coordinates/mode/timing and keeps independent failures independent. */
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
   * occurrence. Verify usable planning or legacy arrival semantics and bus-only legs before adding
   * the configured buffer. Preserve provider precision and normalize failure
   * categories.
   */
  async computeTravel(
    preferences: Preferences,
    centre: TuitionCentre,
    session: Session,
    mode: Mode,
    now = new Date(),
  ): Promise<TravelEstimate | null> {
    // No origin means travel is not applicable, not a zero-minute successful journey.
    if (!preferences.origin_address) return null;
    let arrivalTime = lessonArrival(session, now);
    const planning = !!(
      this.routing.reportCapabilities().departureModes?.length ||
      this.routing.reportCapabilities().approximateModes?.length
    );
    const window = preferences.slots.find(
      (a) =>
        a.day === session.day &&
        session.start_time >= a.start_time &&
        session.end_time <= a.end_time,
    );
    // Departure is worked out, never entered: plan from one journey limit before the
    // lesson, or from when the child becomes free if that is later. Only a free time
    // that starts that late can make a trip "too late"; otherwise they could leave
    // earlier, so just the journey limit applies. Saved departure_time is not used.
    let readyAt: string | undefined;
    let freeFrom: string | undefined;
    let freeTimeLimitsDeparture = false;
    if (planning) {
      const lessonStart = Date.parse(arrivalTime);
      let ready = lessonStart - MAX_EFFECTIVE_TRAVEL_MINUTES * 60000;
      let free: number | null = null;
      if (window) {
        const [lessonHours, lessonMinutes] = session.start_time
          .split(":")
          .map(Number);
        const [freeHours, freeMinutes] = window.start_time
          .split(":")
          .map(Number);
        free =
          lessonStart +
          ((freeHours! - lessonHours!) * 60 + freeMinutes! - lessonMinutes!) *
            60000;
        if (free >= ready) {
          ready = free;
          freeTimeLimitsDeparture = true;
        }
      }
      if (ready <= now.getTime()) {
        ready += 7 * 86400000;
        if (free !== null) free += 7 * 86400000;
        arrivalTime = new Date(lessonStart + 7 * 86400000).toISOString();
      }
      readyAt = new Date(ready).toISOString();
      if (freeTimeLimitsDeparture && free !== null)
        freeFrom = new Date(free).toISOString();
    }
    const arrivalDeadline = new Date(Date.parse(arrivalTime)).toISOString();
    const origin = {
      latitude: Number(preferences.origin_latitude),
      longitude: Number(preferences.origin_longitude),
    };
    const base = {
      centreId: centre.centre_id,
      sessionId: session.session_id,
      mode,
      arrivalTime,
      ...(readyAt ? { readyAt } : {}),
      arrivalDeadline,
      maxTravelMinutes: MAX_EFFECTIVE_TRAVEL_MINUTES,
      origin,
      requestedAt: new Date().toISOString(),
      bufferMinutes: 0,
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
        automaticBuffer: true,
        ...(readyAt ? { departureTime: readyAt, arrivalDeadline } : {}),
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
      ((planning
        ? !route.timingBasis ||
          !route.departureTime ||
          !route.estimatedArrivalTime ||
          !Number.isFinite(Date.parse(route.departureTime)) ||
          !Number.isFinite(Date.parse(route.estimatedArrivalTime)) ||
          Date.parse(route.departureTime) < Date.parse(readyAt!) ||
          Date.parse(route.estimatedArrivalTime) <
            Date.parse(route.departureTime)
        : !route.honoursArrival) ||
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
    const bufferMinutes =
      route.available && route.minutes !== null
        ? automaticTravelBuffer(route.minutes)
        : 0;
    const bufferedDeadline = new Date(
      Date.parse(arrivalTime) - bufferMinutes * 60000,
    ).toISOString();
    return {
      ...base,
      ...route,
      bufferMinutes,
      arrivalDeadline: bufferedDeadline,
      status,
      ...(planning && route.available && freeTimeLimitsDeparture
        ? {
            arrivalFeasible:
              Date.parse(route.estimatedArrivalTime!) <=
              Date.parse(bufferedDeadline),
          }
        : {}),
      ...(freeFrom ? { freeFrom } : {}),
      ...(route.available && route.minutes !== null
        ? {
            leaveBy: new Date(
              Date.parse(bufferedDeadline) - route.minutes * 60000,
            ).toISOString(),
          }
        : {}),
      providerMinutes: route.available ? route.minutes : null,
      effectiveMinutes:
        route.available && route.minutes !== null
          ? route.minutes + bufferMinutes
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
    const now = new Date();
    const estimates = (
      await Promise.all(
        sessions.flatMap((session) =>
          modes.map((mode) =>
            this.computeTravel(preferences, centre, session, mode, now),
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
