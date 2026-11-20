import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchingFixture } from "./matching-test.fixture.js";
import { centreFixture } from "./fixtures.js";
import type { PlacesSnapshot } from "../src/domain/types.js";

// Path IDs and graph conventions: lab4/basis-path-evidence/01-worksheet.md.
// Real public cache lifecycle only; never read/write MatchingControl's private map.
describe("Basis paths: findMatches", () => {
  for (const scenario of [
    "F1-empty",
    "F2-fresh",
    "F3-expired",
    "F4-capacity",
    "F5-provider",
  ] as const) {
    it(scenario, async (t) => {
      const s = matchingFixture();
      let now = 1_800_000_000_000;
      t.mock.method(Date, "now", () => now);
      s.centres.length = 0;
      const search = () =>
        s.matching.findMatches(s.actor, s.context.child.child_id);
      let first: Awaited<ReturnType<typeof search>> | undefined;
      if (
        scenario === "F2-fresh" ||
        scenario === "F3-expired" ||
        scenario === "F4-capacity"
      ) {
        first = await search();
      }
      if (scenario === "F3-expired") now += 600_000;
      if (scenario === "F4-capacity") {
        for (let i = 1; i < 1000; i++) await search();
      }
      if (scenario === "F5-provider") {
        s.centres.push(
          centreFixture({
            centre_id: "provider-centre",
            place_id: "provider-id",
          }),
        );
      }
      const result = await search();
      assert.equal(
        result.providerState,
        scenario === "F5-provider" ? "UNAVAILABLE" : "AVAILABLE",
      );
      assert.deepEqual(result.counts, {
        matches: scenario === "F5-provider" ? 1 : 0,
        nonMatches: 0,
      });
      assert.equal(result.candidateScope, "SINGAPORE_PUBLIC_CENTRES");
      if (scenario === "F3-expired" || scenario === "F4-capacity") {
        // Rewind after cleanup: expiry alone cannot explain rejection now.
        if (scenario === "F3-expired") now -= 600_000;
        await assert.rejects(
          () =>
            s.matching.reapplyRanking(
              s.actor,
              s.context.child.child_id,
              first!.resultSetId,
            ),
          { code: "RESULTS_STALE" },
        );
      }
      if (scenario === "F2-fresh") {
        assert.equal(
          (
            await s.matching.reapplyRanking(
              s.actor,
              s.context.child.child_id,
              first!.resultSetId,
            )
          ).resultSetId,
          first!.resultSetId,
        );
      }
      assert.equal(
        (
          await s.matching.reapplyRanking(
            s.actor,
            s.context.child.child_id,
            result.resultSetId,
          )
        ).resultSetId,
        result.resultSetId,
      );
    });
  }

  it("F6 callback supplement: no provider ID short-circuits snapshot check", async () => {
    const s = matchingFixture();
    const result = await s.matching.findMatches(
      s.actor,
      s.context.child.child_id,
    );
    assert.equal(result.providerState, "AVAILABLE");
  });

  it("F7 callback supplement: provider ID with snapshot remains available", async (t) => {
    const s = matchingFixture();
    s.centres[0]!.place_id = "provider-id";
    // Snapshot contents are irrelevant to the cache-management decision under test.
    const snapshot: PlacesSnapshot = {
      placeId: "provider-id",
      name: null,
      address: null,
      coordinate: null,
      rating: 4,
      reviewCount: null,
      phone: null,
      openingHours: null,
      postalCode: null,
      source: "TEST",
      retrievedAt: "2026-11-11T00:00:00Z",
      attributions: [],
    };
    t.mock.method(s.discovery, "snapshot", async () => snapshot);
    const result = await s.matching.findMatches(
      s.actor,
      s.context.child.child_id,
    );
    assert.equal(result.providerState, "AVAILABLE");
    assert.equal(result.matches[0]!.snapshot, snapshot);
  });
});

describe("Basis paths: reapplyRanking", () => {
  for (const scenario of [
    "R1-valid",
    "R2-missing",
    "R3-actor",
    "R4-child",
    "R5-expired",
    "R6-inputs",
    "R7-count",
    "R8-content",
  ] as const) {
    it(scenario, async (t) => {
      const s = matchingFixture();
      let now = 1_800_000_000_000;
      t.mock.method(Date, "now", () => now);
      const initial = await s.matching.findMatches(
        s.actor,
        s.context.child.child_id,
      );
      let id: string = initial.resultSetId;
      let child = s.context.child.child_id;
      if (scenario === "R2-missing") id = "not-a-result";
      if (scenario === "R3-actor") s.actor.account.account_id = "other-parent";
      if (scenario === "R4-child") child = "other-child";
      if (scenario === "R5-expired") now += 600_000;
      if (scenario === "R6-inputs") s.context.preferences.budget = 150;
      if (scenario === "R7-count") s.centres.length = 0;
      if (scenario === "R8-content") s.centres[0]!.fee_per_month = 201;
      s.context.preferences.ranking_priorities = ["TRAVEL_TIME"];
      const catalogue = t.mock.method(s.repository, "publicCentres");
      const rank = t.mock.method(s.matching, "rankResults");
      const evaluate = t.mock.method(
        s.matching,
        "evaluateCentres",
        async () => {
          throw new Error("Cached reranking must not evaluate again");
        },
      );
      const rerank = () => s.matching.reapplyRanking(s.actor, child, id);
      if (scenario === "R1-valid") {
        const result = await rerank();
        assert.equal(result.resultSetId, id);
        assert.deepEqual(result.matches, initial.matches);
        assert.deepEqual(result.rankingPriorities, ["TRAVEL_TIME"]);
      } else {
        await assert.rejects(rerank, { code: "RESULTS_STALE", status: 409 });
      }
      assert.equal(
        catalogue.mock.callCount(),
        ["R1-valid", "R7-count", "R8-content"].includes(scenario) ? 1 : 0,
      );
      assert.equal(rank.mock.callCount(), scenario === "R1-valid" ? 1 : 0);
      assert.equal(evaluate.mock.callCount(), 0);
    });
  }
});
