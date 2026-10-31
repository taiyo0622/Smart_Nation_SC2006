import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { centreFixture, sessionFixture } from "./fixtures.js";
import { matchingFixture } from "./matching-test.fixture.js";

// Cases derive from input/output requirements, without inspecting private state.
describe("MatchingControl black box: equivalence partitions and boundary values", () => {
  for (const [fee, expected] of [
    [299.99, true],
    [300, true],
    [300.01, false],
    [null, false],
  ] as const) {
    it(`BB01 monthly fee ${fee}: matches=${expected} for budget 300`, async () => {
      const { matching, context } = matchingFixture();
      const result = await matching.evaluateCandidate(
        context,
        centreFixture({ fee_per_month: fee }),
        null,
      );
      assert.equal(result.matches, expected);
      assert.equal(
        result.failure?.category ?? null,
        expected ? null : "OVER_BUDGET",
      );
    });
  }

  for (const [start, end, expected] of [
    ["14:00:00", "18:00:00", true],
    ["13:59:00", "18:00:00", false],
    ["14:00:00", "18:01:00", false],
  ] as const) {
    it(`BB02 lesson ${start}–${end}: matches=${expected} for 14:00–18:00 availability`, async () => {
      const { matching, context } = matchingFixture();
      const result = await matching.evaluateCandidate(
        context,
        centreFixture({
          sessions: [sessionFixture({ start_time: start, end_time: end })],
        }),
        null,
      );
      assert.equal(result.matches, expected);
      assert.equal(
        result.failure?.category ?? null,
        expected ? null : "TIME_SLOT_UNAVAILABLE",
      );
    });
  }

  for (const [providerMinutes, effectiveMinutes, expected] of [
    [44.99, 59.99, true],
    [45, 60, true],
    [45.01, 60.01, false],
  ] as const) {
    it(`BB03 effective journey ${effectiveMinutes} minutes: matches=${expected}`, async () => {
      const { matching, context, routing } = matchingFixture();
      Object.assign(context.preferences, {
        origin_address: "Synthetic origin",
        origin_latitude: "1.3",
        origin_longitude: "103.8",
      });
      routing.outcome.minutes = providerMinutes;
      const result = await matching.evaluateCandidate(
        context,
        centreFixture(),
        null,
      );
      assert.equal(result.matches, expected);
      assert.ok(Math.abs(result.effectiveMinutes! - effectiveMinutes) < 1e-9);
      assert.equal(
        result.failure?.category ?? null,
        expected ? null : "TRAVEL_TIME_EXCEEDED",
      );
      if (!expected) assert.equal(result.failure?.minutesOver, 1);
    });
  }

  it("BB04 unrestricted filters allow unknown fees and Sunday lessons but still require the selected subject", async () => {
    const { matching, context } = matchingFixture();
    Object.assign(context.preferences, {
      budget: null,
      slots: [],
      preferred_regions: ["CENTRAL", "NORTH", "NORTH_EAST", "EAST", "WEST"],
    });
    const centre = centreFixture({
      region: "WEST",
      fee_per_month: null,
      sessions: [sessionFixture({ day: "SUNDAY" })],
    });
    const result = await matching.evaluateCandidate(context, centre, null);
    assert.equal(result.matches, true);
    assert.equal(result.fee, null);
    centre.sessions[0]!.subject = "SCIENCE";
    assert.equal(
      (await matching.evaluateCandidate(context, centre, null)).failure
        ?.category,
      "SUBJECT_NOT_OFFERED",
    );
  });

  it("BB05 ranking is lexicographic, separates non-matches and preserves inputs", async () => {
    const { matching, context } = matchingFixture();
    const base = await matching.evaluateCandidate(
      context,
      centreFixture(),
      null,
    );
    const results = [
      {
        ...base,
        centre: centreFixture({ centre_id: "a" }),
        fee: 100,
        rating: 3,
      },
      {
        ...base,
        centre: centreFixture({ centre_id: "b" }),
        fee: 200,
        rating: 5,
      },
      {
        ...base,
        centre: centreFixture({ centre_id: "c" }),
        fee: 100,
        rating: 4,
      },
      {
        ...base,
        centre: centreFixture({ centre_id: "d" }),
        fee: 1,
        rating: 5,
        matches: false,
        failure: {
          category: "TIME_SLOT_UNAVAILABLE",
          message: "No lesson fits",
        },
      },
    ];
    const before = structuredClone(results);
    const byFee = matching.rankResults(results, ["MONTHLY_FEE", "RATING"]);
    assert.deepEqual(
      byFee.matches.map((r) => r.centre.centre_id),
      ["c", "a", "b"],
    );
    assert.deepEqual(
      byFee.nonMatches.map((r) => r.centre.centre_id),
      ["d"],
    );
    assert.deepEqual(byFee.counts, { matches: 3, nonMatches: 1 });
    assert.equal(byFee.suggestion, null);
    assert.deepEqual(
      matching
        .rankResults(results, ["RATING", "MONTHLY_FEE"])
        .matches.map((r) => r.centre.centre_id),
      ["b", "c", "a"],
    );
    assert.deepEqual(results, before);
  });

  it("BB06 empty results return zero counts and recovery guidance", () => {
    const { matching } = matchingFixture();
    const result = matching.rankResults([], ["RATING"]);
    assert.deepEqual(result.matches, []);
    assert.deepEqual(result.nonMatches, []);
    assert.deepEqual(result.counts, { matches: 0, nonMatches: 0 });
    assert.ok(result.suggestion);
  });
});
