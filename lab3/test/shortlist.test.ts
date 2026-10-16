import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ShortlistControl } from "../src/controls/ShortlistControl.js";
import { AppError } from "../src/domain/errors.js";
import type { AccountControl } from "../src/controls/AccountControl.js";
import type { DiscoveryControl } from "../src/controls/DiscoveryControl.js";
import type { PreferenceControl } from "../src/controls/PreferenceControl.js";
import type { MatchingControl } from "../src/controls/MatchingControl.js";
import type { TravelControl } from "../src/controls/TravelControl.js";
import type { CentreRepository } from "../src/repositories/CentreRepository.js";
import type { Database } from "../src/repositories/Database.js";
import type { ActorContext, MatchResult } from "../src/domain/types.js";
import { centreFixture, contextFixture } from "./fixtures.js";

function setup() {
  const centre = centreFixture();
  const context = contextFixture();
  const saved = [{ centre_id: centre.centre_id, added_at: new Date() }];
  let contextError: Error | null = null,
    centreError: Error | null = null,
    matchingError: Error | null = null;
  let evaluations = 0,
    contexts = 0,
    inserted = 0,
    publicOnly = true;
  const db = {
    rows: async (sql: string) => {
      if (sql.startsWith("SELECT parent_id")) return [{ parent_id: "parent" }];
      if (sql.includes("FOR UPDATE")) return [{ shortlist_id: "list" }];
      if (sql.startsWith("INSERT")) {
        inserted++;
        return [];
      }
      return saved;
    },
  } as unknown as Database;
  const accounts = {
    parentId: async () => "parent",
    transaction: async (
      _actor: unknown,
      _role: string,
      work: (db: Database) => unknown,
    ) => work(db),
  } as unknown as AccountControl;
  const control = new ShortlistControl(
    accounts,
    db,
    {
      byId: async (_id: string, only = true) => {
        publicOnly = only;
        if (centreError) throw centreError;
        return centre;
      },
    } as unknown as CentreRepository,
    {
      publicProjection: (value: unknown) => value,
    } as unknown as DiscoveryControl,
    {
      context: async () => {
        contexts++;
        if (contextError) throw contextError;
        return context;
      },
    } as unknown as PreferenceControl,
    {
      evaluateCentres: async (_context: unknown, centres: unknown[]) => {
        evaluations++;
        if (matchingError) throw matchingError;
        return centres.map(() => ({ centre, matches: true }) as MatchResult);
      },
    } as unknown as MatchingControl,
    {} as TravelControl,
  );
  const actor = { account: { account_id: "account" } } as ActorContext;
  return {
    control,
    actor,
    saved,
    centre,
    context,
    counts: () => ({ contexts, evaluations, inserted, publicOnly }),
    failContext: (error: Error) => (contextError = error),
    failCentre: (error: Error) => (centreError = error),
    failMatching: (error: Error) => (matchingError = error),
  };
}
describe("UC-08 shortlist read and write recovery", () => {
  it("loads membership without invoking matching or preferences", async () => {
    const s = setup();
    const result = await s.control.list(s.actor);
    assert.equal(result.entries.length, 1);
    assert.equal(result.matchingContextState, "NO_CHILD");
    assert.equal(s.counts().contexts, 0);
    assert.equal(s.counts().evaluations, 0);
    assert.equal(s.counts().publicOnly, true);
  });
  for (const code of ["PREFERENCES_REQUIRED", "PREFERENCES_INVALID"])
    it(`retains membership for ${code}`, async () => {
      const s = setup();
      s.failContext(new AppError(409, code, "Setup required"));
      const result = await s.control.list(s.actor, "child");
      assert.equal(result.matchingContextState, code);
      assert.equal(result.entries[0]!.centreId, s.centre.centre_id);
      assert.equal(result.entries[0]!.matching, null);
      assert.equal(result.context, null);
    });
  it("does not turn a wrong-child ownership failure into setup guidance", async () => {
    const s = setup();
    s.failContext(new AppError(404, "CHILD_NOT_FOUND", "Child not found"));
    await assert.rejects(s.control.list(s.actor, "foreign-child"), {
      code: "CHILD_NOT_FOUND",
    });
  });
  it("returns removable unavailable references without stored centre details", async () => {
    const s = setup();
    s.failCentre(new AppError(404, "CENTRE_NOT_FOUND", "Hidden"));
    const result = await s.control.list(s.actor, "child");
    assert.deepEqual(result.entries[0], {
      centreId: s.centre.centre_id,
      centre: null,
      addedAt: s.saved[0]!.added_at,
      matching: null,
      foundContexts: [],
    });
    assert.equal(JSON.stringify(result).includes(s.centre.name!), false);
  });
  it("preserves real database failures instead of reporting an unavailable centre", async () => {
    const s = setup();
    s.failCentre(new Error("Synthetic database failure"));
    await assert.rejects(s.control.list(s.actor), /Synthetic database failure/);
  });
  it("keeps membership and saved context when optional evaluation fails", async () => {
    const s = setup();
    s.failMatching(new Error("Synthetic private provider diagnostic"));
    const result = await s.control.list(s.actor, "child");
    assert.equal(result.matchingContextState, "UNAVAILABLE");
    assert.equal(result.entries.length, 1);
    assert.deepEqual(result.context, s.context);
    assert.equal(result.entries[0]!.matching, null);
    assert.equal(result.matchingError?.includes("private provider"), false);
  });
  it("returns current child evaluation with the saved context", async () => {
    const s = setup();
    const result = await s.control.list(s.actor, "child");
    assert.equal(result.matchingContextState, "AVAILABLE");
    assert.equal(result.entries[0]!.matching?.matches, true);
    assert.deepEqual(result.context, s.context);
  });
  it("allows the twentieth persisted save but refuses a twenty-first", async () => {
    const s = setup();
    for (let i = 0; i < 18; i++)
      s.saved.push({ centre_id: `saved-${i}`, added_at: new Date() });
    assert.deepEqual(await s.control.addCentre(s.actor, "twentieth"), {
      added: true,
      alreadySaved: false,
      contextAdded: false,
      foundContexts: [],
    });
    assert.equal(s.counts().inserted, 1);
    s.saved.push({ centre_id: "twentieth", added_at: new Date() });
    await assert.rejects(s.control.addCentre(s.actor, "twenty-first"), {
      code: "SHORTLIST_FULL",
    });
    assert.equal(s.counts().inserted, 1);
  });
  it("enforces twenty-entry capacity for provider saves and permits duplicate replay at capacity", async () => {
    const centre = centreFixture();
    let count = 19,
      duplicate = false,
      inserts = 0,
      locked = false;
    const db = {
      rows: async (sql: string) => {
        if (sql.startsWith("SELECT parent_id"))
          return [{ parent_id: "parent" }];
        if (sql.includes("FOR UPDATE")) {
          locked = true;
          return [{ shortlist_id: "list" }];
        }
        if (sql.startsWith("SELECT e.centre_id"))
          return duplicate ? [{ centre_id: centre.centre_id }] : [];
        if (sql.startsWith("SELECT count")) {
          assert.equal(locked, true);
          return [{ count }];
        }
        if (sql.startsWith("SELECT centre_id FROM tuition_centres"))
          return [{ centre_id: centre.centre_id }];
        if (sql.startsWith("SELECT c.*")) return [centre];
        if (sql.startsWith("SELECT found_contexts"))
          return [{ found_contexts: [] }];
        if (sql.startsWith("INSERT INTO shortlist_entries")) {
          inserts++;
          count++;
          return [];
        }
        throw new Error(`Unexpected fixture SQL: ${sql}`);
      },
    } as unknown as Database;
    const accounts = {
      authorise: () => {},
      transaction: async (
        _actor: unknown,
        _role: string,
        work: (db: Database) => unknown,
      ) => work(db),
    } as unknown as AccountControl;
    const discovery = {
      loadPlaceDetails: async () => ({
        placeId: "provider",
        name: "Synthetic provider",
        address: "Synthetic address",
        postalCode: "123456",
        coordinate: { latitude: 1.35, longitude: 103.8 },
      }),
    } as unknown as DiscoveryControl;
    const control = new ShortlistControl(
      accounts,
      db,
      {} as CentreRepository,
      discovery,
      {} as PreferenceControl,
      {} as MatchingControl,
      {} as TravelControl,
    );
    const actor = { account: { account_id: "account" } } as ActorContext;
    assert.equal((await control.addPlace(actor, "provider")).added, true);
    assert.equal(count, 20);
    assert.equal(inserts, 1);
    await assert.rejects(control.addPlace(actor, "another-provider"), {
      code: "SHORTLIST_FULL",
    });
    assert.equal(inserts, 1);
    duplicate = true;
    assert.equal(
      (await control.addPlace(actor, "provider")).alreadySaved,
      true,
    );
    assert.equal(inserts, 1);
  });
  it("recognises a duplicate even when the account-wide shortlist is full", async () => {
    const s = setup();
    for (let i = 0; i < 19; i++)
      s.saved.push({ centre_id: `saved-${i}`, added_at: new Date() });
    assert.deepEqual(await s.control.addCentre(s.actor, s.centre.centre_id), {
      added: false,
      alreadySaved: true,
      contextAdded: false,
      foundContexts: [],
    });
    assert.equal(s.counts().inserted, 0);
    await assert.rejects(s.control.addCentre(s.actor, "twenty-first"), {
      code: "SHORTLIST_FULL",
    });
  });
});
