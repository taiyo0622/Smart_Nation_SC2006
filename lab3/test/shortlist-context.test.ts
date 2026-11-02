import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ShortlistControl } from "../src/controls/ShortlistControl.js";
import {
  foundUsingData,
  journeysByOrigin,
  shortlistSaveData,
  type FoundUsingContext,
  type FoundUsingSnapshot,
} from "../src/domain/shortlistContext.js";
import type { Database } from "../src/repositories/Database.js";
import type { AccountControl } from "../src/controls/AccountControl.js";
import type { CentreRepository } from "../src/repositories/CentreRepository.js";
import type { DiscoveryControl } from "../src/controls/DiscoveryControl.js";
import type { PreferenceControl } from "../src/controls/PreferenceControl.js";
import type { MatchingControl } from "../src/controls/MatchingControl.js";
import type { TravelControl } from "../src/controls/TravelControl.js";
import type { ActorContext } from "../src/domain/types.js";
import { centreFixture } from "./fixtures.js";
function setup() {
  const stored = new Map<
    string,
    Map<
      string,
      { centre_id: string; added_at: Date; found_contexts: FoundUsingContext[] }
    >
  >();
  let locked = false;
  const list = (parent: string) => {
    if (!stored.has(parent)) stored.set(parent, new Map());
    return stored.get(parent)!;
  };
  const db = {
    rows: async (sql: string, values: unknown[] = []) => {
      const [first, second, third] = values as [string, string, string];
      if (sql.startsWith("SELECT parent_id")) return [{ parent_id: first }];
      if (sql.includes("FOR UPDATE")) {
        locked = true;
        return [{ shortlist_id: first }];
      }
      if (sql.startsWith("SELECT e.centre_id"))
        return [...list(first).values()];
      if (sql.startsWith("SELECT centre_id,session_id FROM shortlist_entries"))
        return [...list(first).values()];
      if (sql.startsWith("SELECT found_contexts"))
        return list(first).has(second) ? [list(first).get(second)] : [];
      if (sql.startsWith("INSERT INTO shortlist_entries")) {
        assert.equal(locked, true);
        list(first).set(second, {
          centre_id: second,
          added_at: new Date(),
          found_contexts: [],
        });
        return [];
      }
      if (sql.startsWith("UPDATE shortlist_entries")) {
        assert.equal(locked, true);
        list(first).get(second)!.found_contexts = JSON.parse(third);
        return [];
      }
      if (sql.startsWith("DELETE FROM shortlist_entries")) {
        list(second).delete(first);
        return [];
      }
      throw new Error(`Unexpected fixture SQL ${sql}`);
    },
  } as unknown as Database;
  const accounts = {
    parentId: async (actor: ActorContext) => actor.account.account_id,
    transaction: async (
      _actor: unknown,
      _role: string,
      work: (db: Database) => unknown,
    ) => {
      locked = false;
      return work(db);
    },
  } as unknown as AccountControl;
  const control = new ShortlistControl(
    accounts,
    db,
    {
      byId: async (id: string) => centreFixture({ centre_id: id }),
    } as unknown as CentreRepository,
    { publicProjection: (centre: unknown) => centre } as DiscoveryControl,
    {} as PreferenceControl,
    {} as MatchingControl,
    {} as TravelControl,
  );
  const actor = { account: { account_id: "parent-one" } } as ActorContext;
  return {
    control,
    actor,
    list,
    other: { account: { account_id: "parent-two" } } as ActorContext,
  };
}
describe("UC-08 private historical search contexts", () => {
  it("persists server-created IDs/timestamps and returns them only to the owning Parent", async () => {
    const s = setup();
    const result = await s.control.addCentre(s.actor, "centre", {
      source: "DETAILS",
      note: "English for Emma",
    });
    assert.equal(result.contextAdded, true);
    assert.match(result.foundContexts[0]!.id, /^[a-f0-9-]{36}$/);
    assert.ok(Number.isFinite(Date.parse(result.foundContexts[0]!.capturedAt)));
    assert.equal(
      (await s.control.list(s.actor)).entries[0]!.foundContexts[0]!.snapshot
        .source,
      "DETAILS",
    );
    assert.deepEqual((await s.control.list(s.other)).entries, []);
  });
  it("deduplicates identical normalized contexts and appends different reasons at capacity", async () => {
    const s = setup();
    for (let i = 0; i < 20; i++)
      await s.control.addCentre(s.actor, `centre-${i}`);
    const first = await s.control.addCentre(s.actor, "centre-0", {
      source: "DETAILS",
      note: "  Maths for Emma  ",
    });
    assert.equal(first.added, false);
    assert.equal(first.contextAdded, true);
    const repeated = await s.control.addCentre(s.actor, "centre-0", {
      source: "DETAILS",
      note: "Maths for Emma",
    });
    assert.equal(repeated.contextAdded, false);
    assert.deepEqual(repeated.foundContexts, first.foundContexts);
    const second = await s.control.addCentre(s.actor, "centre-0", {
      source: "DETAILS",
      note: "English for Ben",
    });
    assert.equal(second.foundContexts.length, 2);
    assert.equal((await s.control.list(s.actor)).entries.length, 20);
  });
  it("does not backfill legacy saves with invented context and removes annotations with the entry", async () => {
    const s = setup();
    await s.control.addCentre(s.actor, "centre");
    assert.deepEqual(
      (await s.control.list(s.actor)).entries[0]!.foundContexts,
      [],
    );
    await s.control.addCentre(s.actor, "centre", {
      source: "DETAILS",
      note: "Weekend lesson",
    });
    await s.control.removeCentre(s.other, "centre");
    assert.equal((await s.control.list(s.actor)).entries.length, 1);
    await s.control.removeCentre(s.actor, "centre");
    await s.control.addCentre(s.actor, "centre");
    assert.deepEqual(
      (await s.control.list(s.actor)).entries[0]!.foundContexts,
      [],
    );
  });
  it("rejects invalid sources, note lengths and invented ownership/protected metadata", () => {
    for (const input of [
      { source: "OTHER" },
      { source: "DETAILS", note: "x".repeat(201) },
      { source: "DETAILS", parentId: "other" },
      { source: "DETAILS", capturedAt: "forged" },
    ])
      assert.equal(foundUsingData.safeParse(input).success, false);
    assert.equal(
      shortlistSaveData.safeParse({
        foundUsing: { source: "DETAILS" },
        parentId: "other",
      }).success,
      false,
    );
    assert.equal(shortlistSaveData.safeParse({}).success, true);
  });
  it("copies matching snapshots without consulting or re-evaluating today's preferences", async () => {
    const s = setup();
    const snapshot: FoundUsingSnapshot = {
      source: "MATCHING",
      child: { name: "Emma", level: "P4" },
      subject: "MATHEMATICS",
      budget: { amount: 50, unit: "HOURLY" },
      regions: ["CENTRAL"],
      availability: [{ day: "TUESDAY", startTime: "16:00", endTime: "18:00" }],
      travel: null,
      ranking: ["MONTHLY_FEE"],
      wasMatch: false,
      reason: "No lesson fits an available time slot",
    };
    await s.control.addCentre(s.actor, "centre", snapshot);
    snapshot.child.name = "Changed child";
    snapshot.budget.amount = 100;
    const saved = (await s.control.list(s.actor)).entries[0]!.foundContexts[0]!
      .snapshot;
    assert.equal(saved.source, "MATCHING");
    if (saved.source === "MATCHING") {
      assert.equal(saved.child.name, "Emma");
      assert.equal(saved.budget.amount, 50);
      assert.equal(saved.wasMatch, false);
    }
  });
});

describe("saved journeys by starting place", () => {
  const journey = (address: string, longitude: number, capturedAt: string) => ({
    capturedAt,
    origin: { address, latitude: 1.33, longitude } as {
      address: string;
      latitude: number;
      longitude: number;
    } | null,
    mode: "PUBLIC_TRANSPORT" as const,
    departureTime: null,
    leaveBy: "15:20",
    estimate: null,
  });
  const context = (
    id: string,
    travelContext: ReturnType<typeof journey> | undefined,
  ): FoundUsingContext => ({
    id,
    capturedAt: travelContext?.capturedAt ?? "2026-10-01T00:00:00.000Z",
    snapshot: {
      source: "DETAILS",
      ...(travelContext ? { travelContext } : { note: "No journey" }),
    },
  });
  it("keeps the latest journey per place, merges relabelled places, and skips saves without a start", () => {
    const result = journeysByOrigin([
      context("a", journey("Home", 103.85, "2026-10-01T00:00:00.000Z")),
      context("b", journey("School", 103.9, "2026-10-02T00:00:00.000Z")),
      context("c", journey("Home again", 103.85, "2026-10-03T00:00:00.000Z")),
      context("d", {
        ...journey("x", 1, "2026-10-04T00:00:00.000Z"),
        origin: null,
      }),
      context("e", undefined),
    ]);
    assert.deepEqual(
      result.map((r) => r.journey.origin!.address),
      ["Home again", "School"],
    );
    assert.equal(result[0]!.key, "1.330000,103.850000");
    assert.deepEqual(journeysByOrigin([]), []);
  });
});
