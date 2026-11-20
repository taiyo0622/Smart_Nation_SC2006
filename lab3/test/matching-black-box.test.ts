import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { centreFixture, sessionFixture } from "./fixtures.js";
import { matchingFixture } from "./matching-test.fixture.js";

// Cases derive from input/output requirements, without inspecting private state.
describe("MatchingControl black box: equivalence partitions and boundary values", () => {
  for (const [fee, expected] of [
    [49.99, true],
    [50, true],
    [50.01, false],
    [null, false],
  ] as const) {
    it(`BB01 hourly fee ${fee === null ? "missing" : fee.toFixed(2)}: matches=${expected} for budget 50/hour`, async () => {
      const { matching, context } = matchingFixture();
      Object.assign(context.preferences, { budget: 50, budget_unit: "HOURLY" });
      const centreId = "bb01-hourly-centre";
      const result = await matching.evaluateCandidate(
        context,
        centreFixture({
          centre_id: centreId,
          fee_per_month: null,
          offerings: [
            {
              subject: "MATHEMATICS",
              level: "P3",
              tutoringType: "GROUP",
              hourlyRate: fee,
            },
          ],
          sessions: [
            sessionFixture({
              centre_id: centreId,
              subject: "MATHEMATICS",
              level: "P3",
              tutoring_type: "GROUP",
            }),
          ],
        }),
      );
      assert.equal(result.fee, fee);
      assert.equal(result.feeUnit, "HOURLY");
      assert.equal(result.monthlyFee, null);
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
      const result = await matching.evaluateCandidate(context, centreFixture());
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
    const result = await matching.evaluateCandidate(context, centre);
    assert.equal(result.matches, true);
    assert.equal(result.fee, null);
    centre.sessions[0]!.subject = "SCIENCE";
    assert.equal(
      (await matching.evaluateCandidate(context, centre)).failure?.category,
      "SUBJECT_NOT_OFFERED",
    );
  });

  it("BB05 ranking is lexicographic, separates non-matches and preserves inputs", async () => {
    const { matching, context } = matchingFixture();
    const base = await matching.evaluateCandidate(context, centreFixture());
    const results = [
      {
        ...base,
        centre: centreFixture({ centre_id: "a" }),
        fee: 100,
        effectiveMinutes: 30,
      },
      {
        ...base,
        centre: centreFixture({ centre_id: "b" }),
        fee: 200,
        effectiveMinutes: 10,
      },
      {
        ...base,
        centre: centreFixture({ centre_id: "c" }),
        fee: 100,
        effectiveMinutes: 20,
      },
      {
        ...base,
        centre: centreFixture({ centre_id: "d" }),
        fee: 1,
        effectiveMinutes: 10,
        matches: false,
        failure: {
          category: "TIME_SLOT_UNAVAILABLE",
          message: "No lesson fits",
        },
      },
    ];
    const before = structuredClone(results);
    const byFee = matching.rankResults(results, ["MONTHLY_FEE", "TRAVEL_TIME"]);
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
        .rankResults(results, ["TRAVEL_TIME", "MONTHLY_FEE"])
        .matches.map((r) => r.centre.centre_id),
      ["b", "c", "a"],
    );
    assert.deepEqual(results, before);
  });

  it("BB06 empty results return zero counts and recovery guidance", () => {
    const { matching } = matchingFixture();
    const result = matching.rankResults([], ["TRAVEL_TIME"]);
    assert.deepEqual(result.matches, []);
    assert.deepEqual(result.nonMatches, []);
    assert.deepEqual(result.counts, { matches: 0, nonMatches: 0 });
    assert.ok(result.suggestion);
  });
});
