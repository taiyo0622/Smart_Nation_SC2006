import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { OneMapRoutingGateway } from "../src/gateways/OneMapRoutingGateway.js";
import { TravelControl } from "../src/controls/TravelControl.js";
import { Application } from "../src/Application.js";
import type { JourneyContext, RouteOutcome } from "../src/domain/types.js";
import type { Database } from "../src/repositories/Database.js";
import {
  centreFixture,
  contextFixture,
  TestPlacesGateway,
} from "./fixtures.js";
const context: JourneyContext = {
  origin: { latitude: 1.3, longitude: 103.8 },
  destination: { latitude: 1.35, longitude: 103.85 },
  mode: "PUBLIC_TRANSPORT",
  departureTime: "2026-10-26T06:00:00.000Z",
  arrivalTime: "2026-10-26T07:00:00.000Z",
  arrivalDeadline: "2026-10-26T06:50:00.000Z",
};
function trip(start: number, duration: number, mode = "BUS") {
  return {
    startTime: Date.parse(context.departureTime!) + start * 60000,
    endTime: Date.parse(context.departureTime!) + (start + duration) * 60000,
    duration: duration * 60,
    legs: [
      {
        mode,
        startTime: Date.parse(context.departureTime!) + start * 60000,
        endTime:
          Date.parse(context.departureTime!) + (start + duration) * 60000,
        realTime: false,
      },
    ],
  };
}
const gateway = (
  data: unknown,
  capture?: (url: string, init?: RequestInit) => void,
) =>
  new OneMapRoutingGateway(
    "synthetic-token",
    {},
    async (url, init) => {
      capture?.(String(url), init);
      return Response.json(data);
    },
    0,
  );
describe("OneMap planning adapter (synthetic provider)", () => {
  it("sends Singapore departure date/time and bus mode without putting tokens in URLs", async () => {
    let url = "";
    let auth = "";
    const result = await gateway(
      { plan: { itineraries: [trip(0, 20)] } },
      (u, init) => {
        url = u;
        auth = (init?.headers as Record<string, string>).Authorization ?? "";
      },
    ).estimateJourney({ ...context, mode: "BUS" });
    const q = new URL(url).searchParams;
    assert.equal(q.get("date"), "10-26-2026");
    assert.equal(q.get("time"), "14:00:00");
    assert.equal(q.get("mode"), "BUS");
    assert.equal(url.includes("synthetic-token"), false);
    assert.equal(auth, "Bearer synthetic-token");
    assert.equal(result.honoursArrival, false);
    assert.equal(result.timingBasis, "DEPARTURE_TIMETABLE");
  });
  it("examines every itinerary and chooses a feasible bus route over late/rail alternatives", async () => {
    const result = await gateway({
      plan: { itineraries: [trip(45, 10), trip(0, 15, "SUBWAY"), trip(5, 30)] },
    }).estimateJourney({ ...context, mode: "BUS" });
    assert.equal(result.minutes, 30);
    assert.deepEqual(result.transitVehicles, ["BUS"]);
    assert.equal(result.estimatedArrivalTime, "2026-10-26T06:35:00.000Z");
  });
  it("selects a buffered-feasible itinerary over a shorter route that arrives too late", async () => {
    const routes = { plan: { itineraries: [trip(48, 10), trip(10, 25)] } };
    const input = { ...context, arrivalDeadline: context.arrivalTime };
    assert.equal((await gateway(routes).estimateJourney(input)).minutes, 10);
    assert.equal(
      (
        await gateway(routes).estimateJourney({
          ...input,
          automaticBuffer: true,
        })
      ).minutes,
      25,
    );
  });
  it("retains the earliest late itinerary for an honest arrival failure", async () => {
    const result = await gateway({
      plan: { itineraries: [trip(45, 10), trip(0, 60)] },
    }).estimateJourney(context);
    assert.equal(result.available, true);
    assert.equal(result.estimatedArrivalTime, "2026-10-26T06:55:00.000Z");
  });
  it("rejects unknown motor legs, malformed duration, reversed timestamps and early departures", async () => {
    for (const invalid of [
      trip(0, 20, "UNKNOWN"),
      { ...trip(0, 20), duration: -1 },
      { ...trip(0, 20), endTime: Date.parse(context.departureTime!) - 1 },
      trip(-5, 20),
      { duration: 1200 },
    ])
      assert.equal(
        (
          await gateway({ plan: { itineraries: [invalid] } }).estimateJourney(
            context,
          )
        ).available,
        false,
      );
    assert.equal(
      (
        await gateway({
          plan: { itineraries: [trip(0, 20, "SUBWAY")] },
        }).estimateJourney({ ...context, mode: "BUS" })
      ).reason,
      "BUS_ONLY_UNVERIFIED",
    );
  });
  it("labels road durations generic and computes approximate arrival without date/time claims", async () => {
    let url = "";
    const result = await gateway(
      { status: 0, route_summary: { total_time: 90 } },
      (u) => {
        url = u;
      },
    ).estimateJourney({ ...context, mode: "CAR" });
    assert.equal(result.timingBasis, "GENERIC_ESTIMATE");
    assert.equal(result.minutes, 1.5);
    assert.equal(result.estimatedArrivalTime, "2026-10-26T06:01:30.000Z");
    assert.equal(new URL(url).searchParams.has("time"), false);
  });
  it("reports configuration, rate limit and timeout without false success", async () => {
    assert.equal(
      new OneMapRoutingGateway("").reportCapabilities().configured,
      false,
    );
    assert.equal(
      (await new OneMapRoutingGateway("").estimateJourney(context)).reason,
      "ROUTING_NOT_CONFIGURED",
    );
    assert.equal(
      (
        await new OneMapRoutingGateway(
          "token",
          {},
          async () => new Response(null, { status: 429 }),
          0,
        ).estimateJourney(context)
      ).reason,
      "RATE_LIMITED",
    );
    assert.equal(
      (
        await new OneMapRoutingGateway(
          "token",
          {},
          async () => {
            throw new DOMException("timeout", "TimeoutError");
          },
          0,
        ).estimateJourney(context)
      ).reason,
      "TIMEOUT",
    );
  });
  it("shares identical in-flight requests and limits concurrent requests", async () => {
    let calls = 0,
      active = 0,
      maximum = 0;
    const g = new OneMapRoutingGateway(
      "token",
      {},
      async () => {
        calls++;
        active++;
        maximum = Math.max(maximum, active);
        await new Promise((resolve) => setTimeout(resolve, 5));
        active--;
        return Response.json({ status: 0, route_summary: { total_time: 60 } });
      },
      0,
    );
    await Promise.all([
      g.estimateJourney({ ...context, mode: "CAR" }),
      g.estimateJourney({ ...context, mode: "CAR" }),
    ]);
    assert.equal(calls, 1);
    await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        g.estimateJourney({
          ...context,
          mode: "CAR",
          destination: { latitude: 1.3, longitude: 103.8 + i / 1000 },
        }),
      ),
    );
    assert.ok(maximum <= 4);
  });
});
describe("Departure-aware travel and matching", () => {
  function setup(late = false) {
    const search = contextFixture();
    const centre = centreFixture();
    Object.assign(search.preferences, {
      origin_address: "Synthetic origin",
      origin_latitude: "1.3",
      origin_longitude: "103.8",
      buffer_minutes: 10,
      max_travel_minutes: 45,
    });
    search.preferences.slots[0]!.departure_time = "14:00:00";
    const requests: JourneyContext[] = [];
    const routing = {
      reportCapabilities: () => ({
        modes: ["BUS", "CAR"],
        arrivalModes: [],
        departureModes: ["BUS"],
        approximateModes: ["CAR"],
      }),
      estimateJourney: async (c: JourneyContext): Promise<RouteOutcome> => {
        requests.push(c);
        return {
          available: true,
          minutes: 20,
          reason: null,
          honoursArrival: false,
          transitVehicles: ["BUS"],
          timingBasis: "DEPARTURE_TIMETABLE",
          departureTime: c.departureTime!,
          estimatedArrivalTime: new Date(
            Date.parse(late ? c.arrivalTime : c.departureTime!) +
              (late ? 60000 : 20 * 60000),
          ).toISOString(),
        };
      },
    };
    const db: Database = {
      rows: async () => {
        throw Error("No database expected");
      },
      transaction: async () => {
        throw Error("No database expected");
      },
    };
    const app = new Application({
      database: db,
      routing,
      places: new TestPlacesGateway(),
    });
    return {
      search,
      centre,
      requests,
      travel: new TravelControl(routing),
      app,
    };
  }
  it("freezes Singapore occurrence, separates provider/buffer and checks the arrival deadline", async () => {
    const s = setup();
    const e = await s.travel.computeTravel(
      s.search.preferences,
      s.centre,
      s.centre.sessions[0]!,
      "BUS",
      new Date("2026-10-26T05:00:00Z"),
    );
    assert.equal(e!.readyAt, "2026-10-26T06:00:00.000Z");
    assert.equal(e!.arrivalDeadline, "2026-10-26T06:55:00.000Z");
    assert.equal(e!.arrivalFeasible, true);
    assert.equal(e!.effectiveMinutes, 25);
    // Leave by = buffered deadline minus the 20-minute journey.
    assert.equal(e!.leaveBy, "2026-10-26T06:35:00.000Z");
    assert.equal(e!.freeFrom, "2026-10-26T06:00:00.000Z");
    const next = await s.travel.computeTravel(
      s.search.preferences,
      s.centre,
      s.centre.sessions[0]!,
      "BUS",
      new Date("2026-10-26T06:30:00Z"),
    );
    assert.equal(next!.arrivalTime, "2026-11-02T07:00:00.000Z");
  });
  it("works out the departure from free time or the journey limit, never an entered time", async () => {
    const s = setup();
    const at = new Date("2026-10-26T05:00:00Z");
    const travel = () =>
      s.travel.computeTravel(
        s.search.preferences,
        s.centre,
        s.centre.sessions[0]!,
        "BUS",
        at,
      );
    // An entered departure time is ignored: free from 2 PM, lesson at 3 PM.
    s.search.preferences.slots[0]!.departure_time = null;
    let e = (await travel())!;
    assert.equal(e.available, true);
    assert.equal(e.readyAt, "2026-10-26T06:00:00.000Z");
    // Free from 2:30 PM, later than an hour before: plan from then and check arrival.
    s.search.preferences.slots[0]!.start_time = "14:30:00";
    e = (await travel())!;
    assert.equal(e.readyAt, "2026-10-26T06:30:00.000Z");
    assert.equal(e.freeFrom, "2026-10-26T06:30:00.000Z");
    assert.equal(e.arrivalFeasible, true);
    // Free all morning: plan from an hour before; free time cannot make it too late.
    s.search.preferences.slots[0]!.start_time = "09:00:00";
    e = (await travel())!;
    assert.equal(e.readyAt, "2026-10-26T06:00:00.000Z");
    assert.equal(e.freeFrom, undefined);
    assert.equal(e.arrivalFeasible, undefined);
    // Any day (no free times): same, with a leave-by recommendation.
    s.search.preferences.slots = [];
    e = (await travel())!;
    assert.equal(e.readyAt, "2026-10-26T06:00:00.000Z");
    assert.equal(e.arrivalFeasible, undefined);
    assert.equal(e.leaveBy, "2026-10-26T06:35:00.000Z");
    assert.equal(s.requests.length, 4);
    s.search.preferences.origin_address = null;
    assert.equal(await travel(), null);
    assert.equal(s.requests.length, 4);
  });
  it("rejects late arrival even when the trip is within the duration limit", async () => {
    const s = setup(true);
    const result = await s.app.matching.evaluateCandidate(
      s.search,
      s.centre,
      null,
    );
    assert.equal(result.matches, false);
    assert.equal(result.failure?.category, "TRAVEL_TIME_EXCEEDED");
    assert.equal(result.failure?.late, true);
    assert.match(
      result.failure!.message,
      /^Free from 2:00 PM, but the journey takes about 20 min, so they would arrive at 3:01 PM, after the 3:00 PM start\.$/,
    );
    assert.equal(result.travel!.effectiveMinutes, 25);
  });
  it("does not call a trip late when no free time limits the departure", async () => {
    const s = setup(true);
    s.search.preferences.slots = [];
    const result = await s.app.matching.evaluateCandidate(
      s.search,
      s.centre,
      null,
    );
    assert.equal(result.matches, true);
    assert.equal(result.travel!.arrivalFeasible, undefined);
  });
  it("accepts planned arrival without falsely claiming provider arrival-time support", async () => {
    const s = setup();
    const result = await s.app.matching.evaluateCandidate(
      s.search,
      s.centre,
      null,
    );
    assert.equal(result.matches, true);
    assert.equal(result.travel!.honoursArrival, false);
    assert.equal(result.travel!.arrivalFeasible, true);
  });
});
