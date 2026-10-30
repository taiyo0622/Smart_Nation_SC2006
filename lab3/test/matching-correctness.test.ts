import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MatchingControl } from "../src/controls/MatchingControl.js";
import { DiscoveryControl } from "../src/controls/DiscoveryControl.js";
import { TravelControl } from "../src/controls/TravelControl.js";
import { PreferenceControl } from "../src/controls/PreferenceControl.js";
import type { CentreRepository } from "../src/repositories/CentreRepository.js";
import type { ParentRepository } from "../src/repositories/ParentRepository.js";
import type { AccountControl } from "../src/controls/AccountControl.js";
import type { MapsGateway } from "../src/gateways/OneMapGateway.js";
import type { ActorContext } from "../src/domain/types.js";
import {
  centreFixture,
  contextFixture,
  sessionFixture,
  TestPlacesGateway,
  TestRoutingGateway,
} from "./fixtures.js";

function setup() {
  const context = contextFixture();
  const centres = [
    centreFixture({
      name: "Synthetic Toa Payoh",
      latitude: "1.332855",
      longitude: "103.847092",
    }),
    centreFixture({
      name: "Synthetic Sembawang",
      latitude: "1.448195",
      longitude: "103.819502",
      region: "NORTH",
    }),
  ];
  context.preferences.preferred_regions = ["CENTRAL", "NORTH"];
  const repository = {
    publicCentres: async () => structuredClone(centres),
  } as unknown as CentreRepository;
  const places = new TestPlacesGateway();
  let searches = 0,
    regionCalls = 0;
  places.searchPlaces = async () => {
    searches++;
    return [];
  };
  const maps = {
    planningRegion: async (point: { latitude: number }) => {
      regionCalls++;
      return {
        planningArea: point.latitude > 1.4 ? "SEMBAWANG" : "TOA PAYOH",
        region: point.latitude > 1.4 ? "NORTH" : "CENTRAL",
      };
    },
  } as unknown as MapsGateway;
  const routing = new TestRoutingGateway();
  const discovery = new DiscoveryControl(repository, places, maps);
  const matching = new MatchingControl(
    {
      context: async () => structuredClone(context),
    } as unknown as PreferenceControl,
    repository,
    discovery,
    new TravelControl(routing),
  );
  const actor = { account: { account_id: "synthetic-parent" } } as ActorContext;
  return {
    context,
    centres,
    matching,
    actor,
    routing,
    counts: () => ({ searches, regionCalls }),
  };
}

describe("Nationwide preference matching and cache correctness", () => {
  it("includes distant published centres regardless of legacy map/radius/location inputs", async () => {
    const s = setup();
    const result = await s.matching.findMatches(
      s.actor,
      s.context.child.child_id,
      {
        latitude: 1.332,
        longitude: 103.84,
        radiusKm: 1,
        region: "CENTRAL",
        location: "ignored location",
      },
    );
    assert.equal(result.candidateScope, "SINGAPORE_PUBLIC_CENTRES");
    assert.equal(result.counts.matches, 2);
    assert.equal(s.counts().searches, 0);
    assert.equal(s.routing.requests.length, 0);
  });
  it("does not truncate the nationwide catalogue at discovery's 50-record cap", async () => {
    const s = setup();
    for (let i = 0; i < 55; i++) s.centres.push(centreFixture());
    const result = await s.matching.findMatches(
      s.actor,
      s.context.child.child_id,
    );
    assert.equal(result.counts.matches, 57);
  });
  it("rejects both Monday centres after saving Tuesday-only availability and invalidates the old rank", async () => {
    const s = setup();
    const monday = await s.matching.findMatches(
      s.actor,
      s.context.child.child_id,
    );
    assert.equal(monday.counts.matches, 2);
    s.context.preferences.slots = [
      { day: "TUESDAY", start_time: "00:00:00", end_time: "23:59:00" },
    ];
    const tuesday = await s.matching.findMatches(
      s.actor,
      s.context.child.child_id,
    );
    assert.equal(tuesday.counts.matches, 0);
    assert.equal(tuesday.counts.nonMatches, 2);
    assert.ok(
      tuesday.nonMatches.every(
        (r) => r.failure?.category === "TIME_SLOT_UNAVAILABLE",
      ),
    );
    await assert.rejects(
      () =>
        s.matching.reapplyRanking(
          s.actor,
          s.context.child.child_id,
          monday.resultSetId,
        ),
      { code: "RESULTS_STALE" },
    );
  });
  it("ranks OneMap-enriched cached results without new region/routing calls", async () => {
    const s = setup();
    const result = await s.matching.findMatches(
      s.actor,
      s.context.child.child_id,
    );
    assert.equal(result.matches[0]?.centre.regionState, "AVAILABLE");
    const before = s.counts();
    s.context.preferences.ranking_priorities = ["RATING", "MONTHLY_FEE"];
    const ranked = await s.matching.reapplyRanking(
      s.actor,
      s.context.child.child_id,
      result.resultSetId,
    );
    assert.equal(ranked.counts.matches, 2);
    assert.deepEqual(s.counts(), before);
    assert.equal(s.routing.requests.length, 0);
    assert.deepEqual(ranked.matches, result.matches);
  });
  it("still rejects changed published lessons and catalogue membership", async () => {
    const s = setup();
    const result = await s.matching.findMatches(
      s.actor,
      s.context.child.child_id,
    );
    s.centres[0]!.sessions[0]!.day = "TUESDAY";
    await assert.rejects(
      () =>
        s.matching.reapplyRanking(
          s.actor,
          s.context.child.child_id,
          result.resultSetId,
        ),
      { code: "RESULTS_STALE" },
    );
    const fresh = await s.matching.findMatches(
      s.actor,
      s.context.child.child_id,
    );
    s.centres.push(centreFixture());
    await assert.rejects(
      () =>
        s.matching.reapplyRanking(
          s.actor,
          s.context.child.child_id,
          fresh.resultSetId,
        ),
      { code: "RESULTS_STALE" },
    );
  });
  it("keeps over-limit price and availability on the representative lesson", async () => {
    const s = setup();
    const cheap = sessionFixture({ tutoring_type: "GROUP" }),
      costly = sessionFixture({ tutoring_type: "INDIVIDUAL" });
    const centre = centreFixture({
      sessions: [cheap, costly],
      offerings: [
        {
          subject: "MATHEMATICS",
          level: "P3",
          tutoringType: "GROUP",
          hourlyRate: 20,
        },
        {
          subject: "MATHEMATICS",
          level: "P3",
          tutoringType: "INDIVIDUAL",
          hourlyRate: 80,
          feeComments: "Synthetic individual rate",
        },
      ],
    });
    Object.assign(s.context.preferences, {
      budget_unit: "HOURLY",
      origin_address: "Synthetic",
      origin_latitude: "1.3",
      origin_longitude: "103.8",
      max_travel_minutes: 10,
      buffer_minutes: 0,
    });
    // Distinct weekly starts give the routing stub a stable discriminator.
    cheap.start_time = "14:00:00";
    costly.start_time = "15:00:00";
    s.routing.estimateJourney = async (journey) => ({
      available: true,
      minutes: new Date(journey.arrivalTime).getUTCHours() === 6 ? 70 : 60,
      reason: null,
      honoursArrival: true,
      transitVehicles: ["BUS"],
    });
    const result = await s.matching.evaluateCandidate(s.context, centre, null);
    assert.equal(result.failure?.category, "TRAVEL_TIME_EXCEEDED");
    assert.equal(result.session?.session_id, costly.session_id);
    assert.equal(result.fee, 80);
    assert.equal(result.feeComments, "Synthetic individual rate");
    assert.equal(result.availability?.day, "MONDAY");
  });
  it("retains unsupported travel diagnostics and the representative lesson", async () => {
    const s = setup();
    Object.assign(s.context.preferences, {
      origin_address: "Synthetic",
      origin_latitude: "1.3",
      origin_longitude: "103.8",
      max_travel_minutes: 45,
      buffer_minutes: 5,
    });
    s.routing.outcome = {
      available: false,
      minutes: null,
      reason: "ARRIVAL_TIMING_UNSUPPORTED",
      honoursArrival: false,
      transitVehicles: [],
    };
    const result = await s.matching.evaluateCandidate(
      s.context,
      s.centres[0]!,
      null,
    );
    assert.equal(result.failure?.category, "TRAVEL_TIME_UNAVAILABLE");
    assert.equal(result.travel?.status, "UNSUPPORTED_TIMING");
    assert.equal(result.travel?.reason, "ARRIVAL_TIMING_UNSUPPORTED");
    assert.ok(result.session);
    assert.ok(result.availability);
  });
  it("loads invalid owned preferences for editing while matching still rejects them", async () => {
    const context = contextFixture();
    context.preferences.subject = "ENGLISH";
    const control = new PreferenceControl(
      {
        parentId: async () => context.child.parent_id,
      } as unknown as AccountControl,
      {
        child: async () => context.child,
        preferences: async () => context.preferences,
      } as unknown as ParentRepository,
    );
    const actor = {} as ActorContext;
    assert.deepEqual(
      await control.loadPreferences(actor, context.child.child_id),
      context.preferences,
    );
    await assert.rejects(() => control.context(actor, context.child.child_id), {
      code: "PREFERENCES_INVALID",
    });
  });
  it("rejects matching for a saved origin without departure times until repaired", async () => {
    const context = contextFixture();
    context.preferences.origin_address = "Home";
    const control = new PreferenceControl(
      {
        parentId: async () => context.child.parent_id,
      } as unknown as AccountControl,
      {
        child: async () => context.child,
        preferences: async () => context.preferences,
      } as unknown as ParentRepository,
    );
    const actor = {} as ActorContext;
    await assert.rejects(() => control.context(actor, context.child.child_id), {
      code: "PREFERENCES_INVALID",
    });
    context.preferences.slots[0]!.departure_time = "13:00:00";
    assert.equal(
      (await control.context(actor, context.child.child_id)).preferences,
      context.preferences,
    );
  });
});

it("subject-only matching skips price/time/region exclusions but retains academic checks and never routes", async () => {
  const s = setup();
  s.context.preferences.budget = null;
  s.context.preferences.slots = [];
  s.context.preferences.preferred_regions = [
    "CENTRAL",
    "NORTH",
    "NORTH_EAST",
    "EAST",
    "WEST",
  ];
  s.centres[0]!.fee_per_month = null;
  s.centres[0]!.sessions[0]!.day = "SUNDAY";
  s.centres[1]!.fee_per_month = 9999;
  let result = await s.matching.findMatches(s.actor, s.context.child.child_id);
  assert.equal(result.counts.matches, 2);
  assert.equal(result.matches[0]!.availability, null);
  assert.equal(s.routing.requests.length, 0);
  s.centres[0]!.sessions[0]!.subject = "ENGLISH";
  result = await s.matching.findMatches(s.actor, s.context.child.child_id);
  assert.equal(result.counts.matches, 1);
  assert.equal(result.nonMatches[0]!.failure!.category, "SUBJECT_NOT_OFFERED");
  s.context.preferences.budget = 300;
  result = await s.matching.findMatches(s.actor, s.context.child.child_id);
  assert.equal(result.counts.matches, 0);
  assert.ok(
    result.nonMatches.some((row) => row.failure?.category === "OVER_BUDGET"),
  );
});
