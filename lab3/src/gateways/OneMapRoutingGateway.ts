import { automaticTravelBuffer } from "../domain/travelPolicy.js";
import { z } from "zod";
import type { JourneyContext, RouteOutcome } from "../domain/types.js";
import type { RoutingGateway } from "./ports.js";
import {
  OneMapTokenProvider,
  type OneMapCredentials,
} from "./OneMapTokenProvider.js";

const numeric = z.number().finite().nonnegative();
const leg = z.object({
  mode: z.string(),
  startTime: numeric,
  endTime: numeric,
});
const itinerary = z.object({
  duration: numeric,
  startTime: numeric,
  endTime: numeric,
  legs: z.array(leg).min(1),
});
const vehicles = ["BUS", "SUBWAY", "RAIL", "TRAIN", "TRAM", "LIGHT_RAIL"];
const unavailable = (reason: string): RouteOutcome => ({
  available: false,
  minutes: null,
  reason,
  honoursArrival: false,
  transitVehicles: [],
  provider: "OneMap",
});

/** OneMap planned transit and generic road estimates; never claims provider arrive-by support. */
export class OneMapRoutingGateway implements RoutingGateway {
  private readonly tokens: OneMapTokenProvider;
  private readonly configured: boolean;
  private active = 0;
  private readonly waiters: (() => void)[] = [];
  private startQueue: Promise<void> = Promise.resolve();
  private nextStart = 0;
  private readonly pending = new Map<string, Promise<RouteOutcome>>();

  constructor(
    token: string,
    credentials: OneMapCredentials = {},
    private readonly request: typeof fetch = fetch,
    private readonly intervalMs = 250,
  ) {
    this.tokens = new OneMapTokenProvider(token, credentials, request);
    this.configured = !!(token || (credentials.email && credentials.password));
  }
  reportCapabilities() {
    return {
      provider: "OneMap",
      configured: this.configured,
      modes: ["CAR", "BUS", "PUBLIC_TRANSPORT", "WALKING"],
      arrivalModes: [],
      departureModes: ["BUS", "PUBLIC_TRANSPORT"],
      approximateModes: ["CAR", "WALKING"],
    };
  }
  async estimateJourney(context: JourneyContext): Promise<RouteOutcome> {
    if (!context.departureTime) return unavailable("DEPARTURE_REQUIRED");
    if (!this.configured) return unavailable("ROUTING_NOT_CONFIGURED");
    if (
      !Number.isFinite(Date.parse(context.departureTime)) ||
      !Number.isFinite(
        Date.parse(context.arrivalDeadline ?? context.arrivalTime),
      )
    )
      return unavailable("INVALID_TIMING");
    const key = JSON.stringify(context);
    const current = this.pending.get(key);
    if (current) return current;
    const work = this.estimate(context).finally(() => this.pending.delete(key));
    this.pending.set(key, work);
    return work;
  }
  private async limited<T>(work: () => Promise<T>): Promise<T> {
    if (this.active >= 4)
      await new Promise<void>((resolve) => this.waiters.push(resolve));
    else this.active++;
    try {
      const start = this.startQueue.then(async () => {
        const delay = this.nextStart - Date.now();
        if (delay > 0)
          await new Promise((resolve) => setTimeout(resolve, delay));
        this.nextStart = Date.now() + this.intervalMs;
      });
      this.startQueue = start.catch(() => {});
      await start;
      return await work();
    } finally {
      const next = this.waiters.shift();
      if (next) next();
      else this.active--;
    }
  }
  private async estimate(context: JourneyContext): Promise<RouteOutcome> {
    try {
      let token = await this.tokens.getToken();
      const transit =
        context.mode === "BUS" || context.mode === "PUBLIC_TRANSPORT";
      const query = new URLSearchParams({
        start: `${context.origin.latitude},${context.origin.longitude}`,
        end: `${context.destination.latitude},${context.destination.longitude}`,
        routeType: transit ? "pt" : context.mode === "CAR" ? "drive" : "walk",
      });
      if (transit) {
        const local = new Date(
          Date.parse(context.departureTime!) + 8 * 3600000,
        );
        query.set(
          "date",
          `${String(local.getUTCMonth() + 1).padStart(2, "0")}-${String(local.getUTCDate()).padStart(2, "0")}-${local.getUTCFullYear()}`,
        );
        query.set("time", local.toISOString().slice(11, 19));
        query.set("mode", context.mode === "BUS" ? "BUS" : "TRANSIT");
        query.set("numItineraries", "3");
      }
      for (let attempt = 0; attempt < 2; attempt++) {
        const response = await this.limited(async () => {
          const res = await this.request(
            `https://www.onemap.gov.sg/api/public/routingsvc/route?${query}`,
            {
              headers: { Authorization: `Bearer ${token}` },
              signal: AbortSignal.timeout(10000),
              redirect: "error",
            },
          );
          return {
            status: res.status,
            ok: res.ok,
            data: res.ok ? ((await res.json()) as unknown) : null,
          };
        });
        const bodyError = z
          .object({ error: z.string() })
          .safeParse(response.data);
        const tokenRejected =
          bodyError.success &&
          /token.*(expired|invalid|missing|rejected)|authentication.*(failed|expired|invalid)/i.test(
            bodyError.data.error,
          );
        if ([401, 403].includes(response.status) || tokenRejected) {
          if (attempt === 0) {
            token = await this.tokens.getToken(token);
            continue;
          }
          return unavailable("ROUTING_AUTH_REJECTED");
        }
        if (!response.ok)
          return unavailable(
            response.status === 429 ? "RATE_LIMITED" : "PROVIDER_FAILURE",
          );
        if (!transit) {
          const parsed = z
            .object({
              status: z.literal(0),
              route_summary: z.object({ total_time: numeric }),
            })
            .safeParse(response.data);
          if (!parsed.success) return unavailable("NO_ROUTE");
          const minutes = parsed.data.route_summary.total_time / 60;
          return {
            available: true,
            minutes,
            reason: null,
            honoursArrival: false,
            transitVehicles: [],
            provider: "OneMap",
            timingBasis: "GENERIC_ESTIMATE",
            departureTime: context.departureTime!,
            estimatedArrivalTime: new Date(
              Date.parse(context.departureTime!) + minutes * 60000,
            ).toISOString(),
          };
        }
        const parsed = z
          .object({ plan: z.object({ itineraries: z.array(z.unknown()) }) })
          .safeParse(response.data);
        if (!parsed.success) return unavailable("PROVIDER_FAILURE");
        let busRejected = false;
        const candidates = parsed.data.plan.itineraries.flatMap((raw) => {
          const p = itinerary.safeParse(raw);
          if (!p.success) return [];
          const i = p.data;
          if (
            i.startTime < Date.parse(context.departureTime!) ||
            i.endTime < i.startTime ||
            Math.abs((i.endTime - i.startTime) / 1000 - i.duration) > 2
          )
            return [];
          if (
            i.legs.some(
              (l, index) =>
                l.endTime < l.startTime ||
                l.startTime < i.startTime ||
                l.endTime > i.endTime ||
                (index > 0 && l.startTime < i.legs[index - 1]!.endTime),
            )
          )
            return [];
          const motorised = i.legs
            .filter((l) => l.mode !== "WALK")
            .map((l) => l.mode);
          if (
            context.mode === "BUS" &&
            (!motorised.length || motorised.some((m) => m !== "BUS"))
          ) {
            busRejected = true;
            return [];
          }
          if (motorised.some((m) => !vehicles.includes(m))) return [];
          return [{ ...i, motorised }];
        });
        const deadline = Date.parse(
          context.arrivalDeadline ?? context.arrivalTime,
        );
        const feasible = candidates.filter(
          (i) =>
            i.endTime <=
            (context.automaticBuffer
              ? Date.parse(context.arrivalTime) -
                automaticTravelBuffer(i.duration / 60) * 60000
              : deadline),
        );
        const selected = (
          feasible.length
            ? feasible.sort(
                (a, b) => a.duration - b.duration || a.endTime - b.endTime,
              )
            : candidates.sort((a, b) => a.endTime - b.endTime)
        )[0];
        if (!selected)
          return unavailable(busRejected ? "BUS_ONLY_UNVERIFIED" : "NO_ROUTE");
        return {
          available: true,
          minutes: selected.duration / 60,
          reason: null,
          honoursArrival: false,
          transitVehicles: selected.motorised,
          provider: "OneMap",
          timingBasis: "DEPARTURE_TIMETABLE",
          departureTime: new Date(selected.startTime).toISOString(),
          estimatedArrivalTime: new Date(selected.endTime).toISOString(),
        };
      }
      return unavailable("PROVIDER_FAILURE");
    } catch (error) {
      return unavailable(
        error instanceof Error && error.name === "TimeoutError"
          ? "TIMEOUT"
          : "PROVIDER_FAILURE",
      );
    }
  }
}
