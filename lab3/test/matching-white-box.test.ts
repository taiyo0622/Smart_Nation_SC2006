import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { describe, it } from "node:test";
import { centreFixture, sessionFixture } from "./fixtures.js";
import type { TuitionCentre } from "../src/domain/types.js";
import { matchingFixture } from "./matching-test.fixture.js";

// Cases selected after inspecting branches, short-circuit guards and loops.
// Private cache representation is deliberately not accessed.
describe("MatchingControl white box: branches, loops and cache guards", () => {
  const rejectionCases: [string, Partial<TuitionCentre>, string][] = [
    ["time", { sessions: [] }, "TIME_SLOT_UNAVAILABLE"],
    [
      "level",
      { sessions: [sessionFixture({ level: "P4" })] },
      "LEVEL_NOT_OFFERED",
    ],
    [
      "subject",
      { sessions: [sessionFixture({ subject: "SCIENCE" })] },
      "SUBJECT_NOT_OFFERED",
    ],
    ["region", { region: "WEST" as const }, "REGION_NOT_PREFERRED"],
    ["budget", { fee_per_month: 301 }, "OVER_BUDGET"],
  ];
  for (const [label, overrides, category] of rejectionCases) {
    it(`WB01 ${label} early return skips the travel collaborator`, async (t) => {
      const s = matchingFixture();
      s.context.preferences.origin_address = "Synthetic origin";
      const compute = t.mock.method(s.travel, "computeTravel");
      const result = await s.matching.evaluateCandidate(
        s.context,
        centreFixture(overrides),
      );
      assert.equal(result.failure?.category, category);
      assert.equal(compute.mock.callCount(), 0);
    });
  }

  for (const count of [0, 1, 20, 21, 41]) {
    it(`WB02 batch loop processes ${count} centres once, in input order, with at most 20 classifications in flight`, async () => {
      const s = matchingFixture();
      const centres = Array.from({ length: count }, (_, i) =>
        centreFixture({ centre_id: `centre-${i}` }),
      );
      let active = 0,
        peak = 0;
      const visited: string[] = [];
      const classify = s.matching.evaluateCandidate.bind(s.matching);
      s.matching.evaluateCandidate = async (context, centre) => {
        visited.push(centre.centre_id);
        active++;
        peak = Math.max(peak, active);
        await setImmediate();
        try {
          return await classify(context, centre);
        } finally {
          active--;
        }
      };
      const results = await s.matching.evaluateCentres(s.context, centres);
      assert.deepEqual(
        visited,
        centres.map((c) => c.centre_id),
      );
      assert.deepEqual(
        results.map((r) => r.centre.centre_id),
        centres.map((c) => c.centre_id),
      );
      assert.equal(new Set(visited).size, count);
      assert.equal(active, 0);
      assert.ok(peak <= 20);
      if (count > 0) assert.ok(peak > 0);
    });
  }

  it("WB03 cache accepts ranking/timestamp-only edits and does not re-evaluate candidates", async (t) => {
    const s = matchingFixture();
    const initial = await s.matching.findMatches(
      s.actor,
      s.context.child.child_id,
    );
    s.context.preferences.ranking_priorities = ["TRAVEL_TIME"];
    s.context.preferences.updated_at = new Date("2026-10-31T00:00:00Z");
    const evaluate = t.mock.method(s.matching, "evaluateCentres", async () => {
      throw new Error("Unexpected reclassification");
    });
    const ranked = await s.matching.reapplyRanking(
      s.actor,
      s.context.child.child_id,
      initial.resultSetId,
    );
    assert.deepEqual(ranked.matches, initial.matches);
    assert.deepEqual(ranked.rankingPriorities, ["TRAVEL_TIME"]);
    assert.equal(evaluate.mock.callCount(), 0);
  });

  for (const guard of [
    "missing",
    "actor",
    "child",
    "eligibility",
    "catalogue",
  ] as const) {
    it(`WB04 rejects the ${guard} cache guard`, async () => {
      const s = matchingFixture();
      const initial = await s.matching.findMatches(
        s.actor,
        s.context.child.child_id,
      );
      let resultSetId: string = initial.resultSetId;
      let childId = s.context.child.child_id;
      if (guard === "missing") resultSetId = "unknown-result-set";
      if (guard === "actor") s.actor.account.account_id = "another-parent";
      if (guard === "child") childId = "another-child";
      if (guard === "eligibility") s.context.preferences.budget = 250;
      if (guard === "catalogue") s.centres[0]!.fee_per_month = 201;
      await assert.rejects(
        () => s.matching.reapplyRanking(s.actor, childId, resultSetId),
        { code: "RESULTS_STALE", status: 409 },
      );
    });
  }

  for (const elapsed of [599_999, 600_000, 600_001]) {
    it(`WB05 ten-minute TTL boundary at ${elapsed} ms`, async (t) => {
      const s = matchingFixture();
      let now = 1_800_000_000_000;
      t.mock.method(Date, "now", () => now);
      const initial = await s.matching.findMatches(
        s.actor,
        s.context.child.child_id,
      );
      now += elapsed;
      const rerank = () =>
        s.matching.reapplyRanking(
          s.actor,
          s.context.child.child_id,
          initial.resultSetId,
        );
      if (elapsed < 600_000)
        assert.equal((await rerank()).resultSetId, initial.resultSetId);
      else await assert.rejects(rerank, { code: "RESULTS_STALE" });
    });
  }

  it("WB06 the 1001st cached search evicts the oldest result and retains the newest", async () => {
    const s = matchingFixture();
    s.centres.length = 0;
    const first = await s.matching.findMatches(
      s.actor,
      s.context.child.child_id,
    );
    let latest = first;
    for (let i = 0; i < 1000; i++)
      latest = await s.matching.findMatches(s.actor, s.context.child.child_id);
    await assert.rejects(
      () =>
        s.matching.reapplyRanking(
          s.actor,
          s.context.child.child_id,
          first.resultSetId,
        ),
      { code: "RESULTS_STALE" },
    );
    assert.equal(
      (
        await s.matching.reapplyRanking(
          s.actor,
          s.context.child.child_id,
          latest.resultSetId,
        )
      ).resultSetId,
      latest.resultSetId,
    );
  });
});
