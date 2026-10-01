import type { JourneyContext, RouteOutcome } from "../domain/types.js";
import type { RoutingGateway } from "./ports.js";

/** Arrival semantics and BUS legs are verified rather than silently substituting modes. */
export class GoogleRoutingGateway implements RoutingGateway {
  /**
   * Construct GoogleRoutingGateway with apiKey.
   *
   * Retain provider configuration or delegated adapters. Credentials remain server-side
   * and external calls are made only by the operations below.
   */
  constructor(private readonly apiKey: string) {}
  /**
   * Report modes and the subset supporting arrival-time requests.
   *
   * CAR/WALKING are listed as modes but not supported for lesson-arrival semantics by
   * this adapter; callers must inspect arrivalModes.
   */
  reportCapabilities() {
    return {
      modes: ["CAR", "BUS", "PUBLIC_TRANSPORT", "WALKING"],
      arrivalModes: ["BUS", "PUBLIC_TRANSPORT"],
    };
  }

  /**
   * Request and validate a lesson-arrival route from Google Routes.
   *
   * Reject unconfigured or unsupported timing modes before network access. Parse
   * provider duration precisely, inspect every transit vehicle for bus-only requests
   * and return explicit unavailable outcomes on rejection, timeout or
   * malformed/no-route data.
   */
  async estimateJourney(context: JourneyContext): Promise<RouteOutcome> {
    const unavailable = (reason: string): RouteOutcome => ({
      available: false,
      minutes: null,
      reason,
      honoursArrival: false,
      transitVehicles: [],
    });
    if (!this.apiKey) return unavailable("ROUTING_NOT_CONFIGURED");
    if (context.mode === "CAR" || context.mode === "WALKING")
      return unavailable("ARRIVAL_TIMING_UNSUPPORTED");
    try {
      const response = await fetch(
        "https://routes.googleapis.com/directions/v2:computeRoutes",
        {
          method: "POST",
          signal: AbortSignal.timeout(10000),
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": this.apiKey,
            "X-Goog-FieldMask":
              "routes.duration,routes.legs.steps.travelMode,routes.legs.steps.transitDetails.transitLine.vehicle.type",
          },
          body: JSON.stringify({
            origin: { location: { latLng: context.origin } },
            destination: { location: { latLng: context.destination } },
            travelMode: "TRANSIT",
            arrivalTime: context.arrivalTime,
            ...(context.mode === "BUS"
              ? { transitPreferences: { allowedTravelModes: ["BUS"] } }
              : {}),
          }),
        },
      );
      if (!response.ok) return unavailable("PROVIDER_FAILURE");
      const data = (await response.json()) as {
        routes?: {
          duration?: string;
          legs?: {
            steps?: {
              travelMode?: string;
              transitDetails?: {
                transitLine?: { vehicle?: { type?: string } };
              };
            }[];
          }[];
        }[];
      };
      const route = data.routes?.[0];
      if (!route?.duration || !/^\d+(\.\d+)?s$/.test(route.duration))
        return unavailable("NO_ROUTE");
      const transit =
        route.legs
          ?.flatMap((l) => l.steps ?? [])
          .filter((s) => s.travelMode === "TRANSIT") ?? [];
      const vehicles = transit.map(
        (s) => s.transitDetails?.transitLine?.vehicle?.type ?? "UNKNOWN",
      );
      if (
        context.mode === "BUS" &&
        (!vehicles.length ||
          vehicles.some(
            (v) => !["BUS", "INTERCITY_BUS", "TROLLEYBUS"].includes(v),
          ))
      )
        return unavailable("BUS_ONLY_UNVERIFIED");
      return {
        available: true,
        minutes: Number.parseFloat(route.duration) / 60,
        reason: null,
        honoursArrival: true,
        transitVehicles: vehicles,
      };
    } catch (error) {
      return unavailable(
        error instanceof Error && error.name === "TimeoutError"
          ? "TIMEOUT"
          : "PROVIDER_FAILURE",
      );
    }
  }
}
