import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Application } from "../src/Application.js";
import type { Database } from "../src/repositories/Database.js";
import {
  childData,
  draftData,
  preferenceData,
  profileData,
  rankingPrioritiesData,
} from "../src/domain/validation.js";
import { lessonArrival } from "../src/controls/TravelControl.js";
import {
  centreFixture,
  contextFixture,
  sessionFixture,
  TestRoutingGateway,
  TestMapsGateway,
} from "./fixtures.js";

const unusedDatabase: Database = {
  rows: async () => {
    throw new Error("Unexpected database access");
  },
  transaction: async () => {
    throw new Error("Unexpected database access");
  },
};
function controls() {
  const routing = new TestRoutingGateway();
  const maps = new TestMapsGateway();
  return {
    routing,
    maps,
    app: new Application({
      database: unusedDatabase,
      routing,
      maps,
    }),
  };
}
const preferenceInput = {
  subject: "MATHEMATICS",
  budget: 300,
  preferredRegions: ["CENTRAL"],
  availabilitySlots: [{ day: "MONDAY", startTime: "14:00", endTime: "18:00" }],
};

describe("UC-05/06 validation", () => {
  it("rejects empty/duplicate subjects and unknown child fields", () => {
    assert.equal(
      childData.safeParse({ name: "Child", level: "P3", subjects: [] }).success,
      false,
    );
    assert.equal(
      childData.safeParse({
        name: "Child",
        level: "P3",
        subjects: ["SCIENCE", "SCIENCE"],
      }).success,
      false,
    );
    assert.equal(
      childData.safeParse({
        name: "Child",
        level: "P3",
        subjects: ["SCIENCE"],
        parentId: "forged",
      }).success,
      false,
    );
  });
  it("limits primary levels to English, Mathematics, Science and mother tongues", () => {
    const primary = childData.safeParse({
      name: "Child",
      level: "P5",
      subjects: ["MATHEMATICS", "CHEMISTRY"],
    });
    assert.equal(primary.success, false);
    assert.deepEqual(primary.error?.issues[0]?.path, ["subjects"]);
    for (const subjects of [
      ["ENGLISH", "MATHEMATICS", "SCIENCE"],
      ["CHINESE", "MALAY", "TAMIL"],
    ])
      assert.equal(
        childData.safeParse({ name: "Child", level: "P1", subjects }).success,
        true,
      );
    assert.equal(
      childData.safeParse({
        name: "Child",
        level: "S3",
        subjects: ["ADDITIONAL_MATHEMATICS", "CHEMISTRY", "ENGLISH"],
      }).success,
      true,
    );
  });
  it("accepts adjacent slots but rejects overlapping/overnight slots", () => {
    assert.equal(
      preferenceData.safeParse({
        ...preferenceInput,
        availabilitySlots: [
          { day: "MONDAY", startTime: "14:00", endTime: "15:00" },
          { day: "MONDAY", startTime: "15:00", endTime: "16:00" },
        ],
      }).success,
      true,
    );
    assert.equal(
      preferenceData.safeParse({
        ...preferenceInput,
        availabilitySlots: [
          { day: "MONDAY", startTime: "14:00", endTime: "16:00" },
          { day: "MONDAY", startTime: "15:00", endTime: "17:00" },
        ],
      }).success,
      false,
    );
    assert.equal(
      preferenceData.safeParse({
        ...preferenceInput,
        availabilitySlots: [
          { day: "MONDAY", startTime: "23:00", endTime: "01:00" },
        ],
      }).success,
      false,
    );
  });
  it("rejects unsupported budgets, travel ranking without origin and mode omissions", () => {
    assert.equal(
      preferenceData.safeParse({ ...preferenceInput, budget: 49 }).success,
      false,
    );
    assert.equal(
      preferenceData.safeParse({
        ...preferenceInput,
        rankingPriorities: ["TRAVEL_TIME"],
      }).success,
      false,
    );
    assert.equal(
      preferenceData.safeParse({
        ...preferenceInput,
        primaryTransportMode: "WALKING",
        comparisonModes: ["PUBLIC_TRANSPORT", "CAR"],
      }).success,
      false,
    );
  });
  it("accepts incomplete private drafts and rejects protected approval fields", () => {
    assert.deepEqual(draftData.parse({ name: "Draft" }), { name: "Draft" });
    assert.equal(
      draftData.safeParse({ name: "Draft", isPublic: true }).success,
      false,
    );
    assert.equal(profileData.safeParse({ name: "Draft" }).success, false);
  });
});

describe("UC-07b matching and UC-14 ranking", () => {
  it("does not combine schedule, level and subject from different sessions", async () => {
    const { app } = controls();
    const context = contextFixture();
    const centre = centreFixture({
      sessions: [
        sessionFixture({ level: "P4" }),
        sessionFixture({ subject: "SCIENCE" }),
        sessionFixture({ day: "TUESDAY" }),
      ],
    });
    const result = await app.matching.evaluateCandidate(context, centre);
    assert.equal(result.matches, false);
    assert.equal(result.failure?.category, "SUBJECT_NOT_OFFERED");
  });
  it("honours every failure category in its fixed precedence order without routing rejected lessons", async () => {
    const { app, routing, maps } = controls();
    const context = contextFixture();
    Object.assign(context.preferences, {
      origin_address: "Public test origin",
      origin_latitude: "1.3",
      origin_longitude: "103.8",
      buffer_minutes: 10,
      max_travel_minutes: 45,
    });
    const variations = [
      [
        centreFixture({ sessions: [], region: "WEST", fee_per_month: 1000 }),
        "TIME_SLOT_UNAVAILABLE",
      ],
      [
        centreFixture({
          sessions: [sessionFixture({ level: "P5" })],
          region: "WEST",
        }),
        "LEVEL_NOT_OFFERED",
      ],
      [
        centreFixture({
          sessions: [sessionFixture({ subject: "SCIENCE" })],
          region: "WEST",
        }),
        "SUBJECT_NOT_OFFERED",
      ],
      [
        centreFixture({ region: "WEST", fee_per_month: 1000 }),
        "REGION_NOT_PREFERRED",
      ],
      [centreFixture({ fee_per_month: null }), "OVER_BUDGET"],
    ] as const;
    for (const [centre, reason] of variations) {
      maps.region = centre.region === "WEST" ? "WEST" : "CENTRAL";
      assert.equal(
        (await app.matching.evaluateCandidate(context, centre)).failure
          ?.category,
        reason,
      );
    }
    assert.equal(routing.requests.length, 0);
  });
  it("makes no routing request without an origin and chooses earliest weekly session", async () => {
    const { app, routing } = controls();
    const context = contextFixture();
    const early = sessionFixture({
      start_time: "14:00:00",
      end_time: "15:00:00",
    });
    const result = await app.matching.evaluateCandidate(
      context,
      centreFixture({ sessions: [sessionFixture(), early] }),
    );
    assert.equal(result.matches, true);
    assert.equal(result.session?.session_id, early.session_id);
    assert.equal(routing.requests.length, 0);
  });
  it("keeps decimal provider minutes and reports ceiling of minutes over the limit", async () => {
    const { app, routing } = controls();
    const context = contextFixture();
    Object.assign(context.preferences, {
      origin_address: "Test origin",
      origin_latitude: "1.3",
      origin_longitude: "103.8",
      buffer_minutes: 5,
      max_travel_minutes: 25,
    });
    routing.outcome.minutes = 45.25;
    const result = await app.matching.evaluateCandidate(
      context,
      centreFixture(),
    );
    assert.equal(result.failure?.category, "TRAVEL_TIME_EXCEEDED");
    assert.equal(result.failure?.minutesOver, 1);
    assert.equal(result.effectiveMinutes, 60.25);
    assert.deepEqual(Object.keys(routing.requests[0]!).sort(), [
      "arrivalTime",
      "automaticBuffer",
      "destination",
      "mode",
      "origin",
    ]);
  });
  it("ignores legacy rating priority values and leaves verdict ranking deterministic", async () => {
    const { app } = controls();
    const context = contextFixture();
    const one = await app.matching.evaluateCandidate(
      context,
      centreFixture({ centre_id: "a" }),
    );
    const two = { ...one, centre: centreFixture({ centre_id: "b" }) };
    const three = { ...one, centre: centreFixture({ centre_id: "c" }) };
    const failed = {
      ...one,
      centre: centreFixture({ centre_id: "d" }),
      matches: false,
      failure: { category: "OVER_BUDGET", message: "Budget" },
    };
    assert.deepEqual(rankingPrioritiesData.parse(["RATING"]), ["MONTHLY_FEE"]);
    assert.deepEqual(rankingPrioritiesData.parse(["RATING", "TRAVEL_TIME"]), [
      "TRAVEL_TIME",
    ]);
    const before = JSON.stringify([one, two, three, failed]);
    const ranked = app.matching.rankResults(
      [one, two, three, failed],
      ["MONTHLY_FEE"],
    );
    assert.deepEqual(
      ranked.matches.map((r) => r.centre.centre_id),
      ["a", "b", "c"],
    );
    assert.equal(ranked.nonMatches[0]?.failure?.category, "OVER_BUDGET");
    assert.equal(JSON.stringify([one, two, three, failed]), before);
  });
});
describe("UC-07a/13 journey semantics", () => {
  it("resolves Monday lessons to the next Singapore occurrence", () => {
    const session = sessionFixture();
    assert.equal(
      lessonArrival(session, new Date("2026-10-01T00:00:00Z")),
      "2026-10-05T07:00:00.000Z",
    );
    assert.equal(
      lessonArrival(session, new Date("2026-10-05T08:00:00Z")),
      "2026-10-12T07:00:00.000Z",
    );
  });
  it("rejects rail for BUS, unsupported arrival semantics and preserves mode", async () => {
    const { app, routing } = controls();
    const context = contextFixture();
    Object.assign(context.preferences, {
      origin_address: "Origin",
      origin_latitude: "1.3",
      origin_longitude: "103.8",
      buffer_minutes: 0,
      max_travel_minutes: 30,
    });
    const centre = centreFixture(),
      session = centre.sessions[0]!;
    routing.outcome.transitVehicles = ["SUBWAY"];
    assert.equal(
      (
        await app.travel.computeTravel(
          context.preferences,
          centre,
          session,
          "BUS",
        )
      )?.reason,
      "BUS_ONLY_UNVERIFIED",
    );
    routing.outcome.honoursArrival = false;
    assert.equal(
      (
        await app.travel.computeTravel(
          context.preferences,
          centre,
          session,
          "PUBLIC_TRANSPORT",
        )
      )?.reason,
      "ARRIVAL_TIMING_UNSUPPORTED",
    );
    assert.equal(
      context.preferences.primary_transport_mode,
      "PUBLIC_TRANSPORT",
    );
  });
});
