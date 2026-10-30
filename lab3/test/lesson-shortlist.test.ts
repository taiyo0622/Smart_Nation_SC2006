import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { Database } from "../src/repositories/Database.js";
import { AppError } from "../src/domain/errors.js";
import { AccountRepository } from "../src/repositories/AccountRepository.js";
import { CentreRepository } from "../src/repositories/CentreRepository.js";
import { AccountControl } from "../src/controls/AccountControl.js";
import { DiscoveryControl } from "../src/controls/DiscoveryControl.js";
import { LessonShortlistControl } from "../src/controls/LessonShortlistControl.js";
import { ShortlistControl } from "../src/controls/ShortlistControl.js";
import { CentreRegistrationControl } from "../src/controls/CentreRegistrationControl.js";
import type { MatchingControl } from "../src/controls/MatchingControl.js";
import type { PreferenceControl } from "../src/controls/PreferenceControl.js";
import type { TravelControl } from "../src/controls/TravelControl.js";
import type {
  Account,
  ActorContext,
  PlacesSnapshot,
  Row,
  Session,
  TuitionCentre,
} from "../src/domain/types.js";
import type { IdentityGateway } from "../src/gateways/ports.js";
import { profileData } from "../src/domain/validation.js";
import { createApp } from "../src/app.js";
import { TestPlacesGateway, TestRoutingGateway } from "./fixtures.js";

/** Real PostgreSQL SQL/constraints in an isolated WASM engine; no .env or hosted access.
 * This verifies migrations and transactional behaviour, not multi-connection locking.
 */
class IsolatedDatabase implements Database {
  private next = 0;
  constructor(readonly engine: PGlite) {}
  async rows<T extends Row>(sql: string, values: unknown[] = []): Promise<T[]> {
    // PGlite's driver does not apply node-postgres's SQL-array serialisation.
    const parameters = values.map((v) =>
      Array.isArray(v)
        ? `{${v.map((x) => JSON.stringify(String(x))).join(",")}}`
        : v,
    );
    return (await this.engine.query<T>(sql, parameters)).rows;
  }
  async transaction<T>(work: (db: Database) => Promise<T>): Promise<T> {
    const name = `isolated_${++this.next}`;
    await this.engine.exec(`SAVEPOINT ${name}`);
    try {
      const result = await work(this);
      await this.engine.exec(`RELEASE SAVEPOINT ${name}`);
      return result;
    } catch (failure) {
      await this.engine.exec(
        `ROLLBACK TO SAVEPOINT ${name}; RELEASE SAVEPOINT ${name}`,
      );
      throw failure;
    }
  }
}
const migrations = new URL("../prisma/migrations/", import.meta.url);
const lessonMigration = "20261018070000_lesson_shortlist";
async function migrate(engine: PGlite, includeLesson = true) {
  for (const dir of (await readdir(migrations)).sort()) {
    if (!/^\d/.test(dir) || (!includeLesson && dir >= lessonMigration))
      continue;
    await engine.exec(
      await readFile(new URL(`${dir}/migration.sql`, migrations), "utf8"),
    );
  }
}
const identity: IdentityGateway = {
  async authenticate() {
    throw new Error("No identity-provider calls in lesson tests");
  },
  async invite() {
    throw new Error("No identity-provider calls in lesson tests");
  },
  async terminateSession() {},
};
async function actor(
  db: Database,
  role: Account["role"] = "PARENT",
): Promise<ActorContext> {
  const assertion = {
    issuer: "urn:lesson-test",
    subject: randomUUID(),
    email: `${randomUUID()}@example.test`,
    emailVerified: true,
    issuedAt: new Date(),
    expiresAt: new Date(Date.now() + 3600000),
  };
  const account = await new AccountRepository(db).insert(
    "Isolated fixture",
    assertion.email,
    role,
    assertion,
  );
  return {
    account,
    token: randomUUID(),
    issuedAt: assertion.issuedAt,
    expiresAt: assertion.expiresAt,
  };
}
async function publicCentre(db: Database, fee = 30): Promise<TuitionCentre> {
  const [row] = await db.rows<{ centre_id: string }>(
    `INSERT INTO tuition_centres
    (name,business_identifier,address,postal_code,latitude,longitude,contact_email,phone_number,region,
     levels_offered,subjects_offered,offerings,offering_source,is_public,published_at)
    VALUES('Isolated centre',$1,'Fixture address','238801',1.35,103.8,'fixture@example.test','61234567','CENTRAL',
    '{P3}','{MATHEMATICS,ENGLISH}',$2::jsonb,'SYNTHETIC',true,now()) RETURNING centre_id`,
    [
      randomUUID(),
      JSON.stringify([
        {
          subject: "MATHEMATICS",
          level: "P3",
          tutoringType: "GROUP",
          hourlyRate: fee,
        },
        {
          subject: "ENGLISH",
          level: "P3",
          tutoringType: "GROUP",
          hourlyRate: 99,
        },
      ]),
    ],
  );
  for (const [day, subject] of [
    ["MONDAY", "MATHEMATICS"],
    ["TUESDAY", "MATHEMATICS"],
    ["WEDNESDAY", "ENGLISH"],
  ])
    await db.rows(
      `INSERT INTO sessions(centre_id,day,start_time,end_time,subject,level,tutoring_type)
      VALUES($1,$2,'15:00','16:00',$3,'P3','GROUP')`,
      [row!.centre_id, day, subject],
    );
  return (
    await db.rows<TuitionCentre>(
      `SELECT c.*,c.levels_offered::text[] AS levels_offered,c.subjects_offered::text[] AS subjects_offered,false AS approved,COALESCE((SELECT jsonb_agg(s) FROM sessions s WHERE s.centre_id=c.centre_id),'[]'::jsonb) AS sessions FROM tuition_centres c WHERE c.centre_id=$1`,
      [row!.centre_id],
    )
  )[0]!;
}
async function legacy(
  db: Database,
  parent: ActorContext,
  centreId: string,
  note = "Original search",
) {
  const [row] = await db.rows<{
    entry_id: string;
    added_at: Date;
    found_contexts: unknown[];
  }>(
    `INSERT INTO shortlist_entries(shortlist_id,centre_id,added_at,found_contexts)
    SELECT shortlist_id,$2,'2026-01-01T00:00:00Z',$3::jsonb FROM shortlists l JOIN parents p USING(parent_id)
    WHERE p.account_id=$1 RETURNING *`,
    [
      parent.account.account_id,
      centreId,
      JSON.stringify([
        {
          id: randomUUID(),
          capturedAt: "2026-01-01T00:00:00Z",
          snapshot: { source: "DETAILS", note },
        },
      ]),
    ],
  );
  return row!;
}

describe("Lesson migration preservation (isolated PostgreSQL)", () => {
  it("migrates existing saves without inferring lessons or changing original time/history/Session IDs", async () => {
    const engine = new PGlite();
    try {
      await migrate(engine, false);
      // The pre-migration schema has no entry_id/is_active columns.
      await engine.exec("BEGIN");
      const db = new IsolatedDatabase(engine),
        parent = await actor(db),
        centre = await publicCentre(db);
      const [old] = await db.rows(
        `INSERT INTO shortlist_entries(shortlist_id,centre_id,added_at,found_contexts)
       SELECT shortlist_id,$2,'2026-01-01T00:00:00Z',$3::jsonb FROM shortlists l JOIN parents p USING(parent_id)
       WHERE p.account_id=$1 RETURNING *`,
        [
          parent.account.account_id,
          centre.centre_id,
          JSON.stringify([
            {
              id: randomUUID(),
              capturedAt: "2026-01-01T00:00:00Z",
              snapshot: { source: "DETAILS", note: "history" },
            },
          ]),
        ],
      );
      const sessions = await db.rows(
        "SELECT session_id,centre_id,day,start_time,end_time,subject,level,tutoring_type FROM sessions ORDER BY session_id",
      );
      await engine.exec("COMMIT");
      await engine.exec(
        await readFile(
          new URL(`${lessonMigration}/migration.sql`, migrations),
          "utf8",
        ),
      );
      const [saved] = await db.rows("SELECT * FROM shortlist_entries");
      assert.ok(saved!.entry_id);
      assert.equal(saved!.session_id, null);
      assert.equal(saved!.lesson_snapshot, null);
      for (const key of [
        "centre_id",
        "shortlist_id",
        "added_at",
        "found_contexts",
      ])
        assert.deepEqual(saved![key], old![key]);
      assert.deepEqual(
        await db.rows(
          "SELECT session_id,centre_id,day,start_time,end_time,subject,level,tutoring_type FROM sessions ORDER BY session_id",
        ),
        sessions,
      );
      assert.ok(
        (await db.rows("SELECT is_active FROM sessions")).every(
          (s) => s.is_active,
        ),
      );
    } finally {
      await engine.close();
    }
  });
});

describe("Lesson shortlist and publication against isolated PostgreSQL", () => {
  let engine: PGlite,
    db: IsolatedDatabase,
    accounts: AccountControl,
    centres: CentreRepository,
    discovery: DiscoveryControl,
    control: LessonShortlistControl,
    parent: ActorContext,
    other: ActorContext,
    owner: ActorContext,
    admin: ActorContext,
    centre: TuitionCentre;
  before(async () => {
    engine = new PGlite();
    await migrate(engine);
    db = new IsolatedDatabase(engine);
  });
  after(async () => {
    await engine?.close();
  });
  beforeEach(async () => {
    await engine.exec("BEGIN");
    accounts = new AccountControl(new AccountRepository(db), identity);
    centres = new CentreRepository(db);
    discovery = new DiscoveryControl(centres, new TestPlacesGateway());
    control = new LessonShortlistControl(accounts, db, discovery);
    parent = await actor(db);
    other = await actor(db);
    owner = await actor(db, "TUITION_CENTRE");
    admin = await actor(db, "SYSTEM_ADMIN");
    centre = await publicCentre(db);
  });
  afterEach(async () => {
    await engine.exec("ROLLBACK");
  });
  const sessions = () =>
    centre.sessions.filter((s) => s.subject === "MATHEMATICS");
  const save = (session = sessions()[0]!) =>
    control.save(parent, session.session_id, {});
  // Fixture lessons are P3, so children default to P3 (tags must match the level).
  async function child(forParent = parent, name = "Alex", level = "P3") {
    return (
      await db.rows<{ child_id: string }>(
        `INSERT INTO child_profiles(parent_id,name,level,subjects)
      SELECT parent_id,$2,$3,ARRAY['ENGLISH']::subject[] FROM parents WHERE account_id=$1 RETURNING child_id`,
        [forParent.account.account_id, name, level],
      )
    )[0]!.child_id;
  }
  it("preserves private queued travel history through atomic cart saves, reload and comparison", async () => {
    const travelContext = {
      capturedAt: "2026-10-20T06:00:00Z",
      origin: { address: "Home", latitude: 1.33, longitude: 103.85 },
      mode: "BUS" as const,
      departureTime: "14:00",
      estimate: {
        requestedAt: "2026-10-20T05:59:00Z",
        providerMinutes: 20,
        bufferMinutes: 10,
        effectiveMinutes: 30,
        timingBasis: "DEPARTURE_TIMETABLE" as const,
        readyAt: "2026-10-27T06:00:00Z",
      },
    };
    const items = sessions().map((s) => ({
      sessionId: s.session_id,
      travelContext,
    }));
    const result = await control.saveCart(parent, items, []);
    assert.equal(result.entries.length, 2);
    const listed = await control.list(parent);
    assert.deepEqual(listed.entries[0]!.foundContexts[0]!.snapshot, {
      source: "DETAILS",
      travelContext,
    });
    assert.equal((await control.list(other)).entries.length, 0);
    const comparison = await control.compare(
      parent,
      listed.entries.map((e) => e.entryId),
    );
    assert.deepEqual(comparison.columns[0]!.foundContexts[0]!.snapshot, {
      source: "DETAILS",
      travelContext,
    });
    const school = {
      ...travelContext,
      capturedAt: "2026-10-20T07:00:00Z",
      origin: { ...travelContext.origin, address: "School", longitude: 103.9 },
    };
    await control.saveCart(
      parent,
      [{ sessionId: items[0]!.sessionId, travelContext: school }],
      [],
    );
    const contexts = (await control.list(parent)).entries.find(
      (e) => e.sessionId === items[0]!.sessionId,
    )!.foundContexts;
    assert.equal(contexts.length, 2);
    assert.deepEqual(contexts[0]!.snapshot, {
      source: "DETAILS",
      travelContext,
    });
  });
  it("cart saves multiple lessons for multiple children, independent of eligibility, with idempotent tags", async () => {
    const a = await child(),
      b = await child(parent, "Sam");
    const items = sessions().map((s) => ({ sessionId: s.session_id }));
    const first = await control.saveCart(parent, items, [a, b]);
    assert.equal(first.entries.length, 2);
    assert.ok(first.entries.every((e) => e.children.length === 2));
    const again = await control.saveCart(parent, items, [a]);
    assert.equal(again.entries.length, 2);
    assert.equal((await control.list(parent)).entries.length, 2);
    assert.deepEqual(
      again.entries.map((e) => e.entryId),
      first.entries.map((e) => e.entryId),
    );
    const compared = await control.compare(
      parent,
      first.entries.map((e) => e.entryId),
    );
    assert.ok(compared.columns.every((e) => e.children.length === 2));
  });
  it("foreign children, duplicate items and repeated legacy replacements fail before partial saves", async () => {
    const foreign = await child(other);
    const id = sessions()[0]!.session_id;
    await assert.rejects(
      control.saveCart(parent, [{ sessionId: id }], [foreign]),
      /own current child/,
    );
    await assert.rejects(
      control.saveCart(parent, [{ sessionId: id }, { sessionId: id }], []),
      /distinct lessons/,
    );
    const old = await legacy(db, parent, centre.centre_id);
    await assert.rejects(
      control.saveCart(
        parent,
        sessions().map((s) => ({
          sessionId: s.session_id,
          replaceEntryId: old.entry_id,
        })),
        [],
      ),
      /one lesson per/,
    );
    assert.equal((await control.list(parent)).entries.length, 1);
  });
  it("cart rolls back earlier items if a later lesson is unavailable or capacity is exceeded", async () => {
    const a = await child();
    await assert.rejects(
      control.saveCart(
        parent,
        [{ sessionId: sessions()[0]!.session_id }, { sessionId: randomUUID() }],
        [a],
      ),
      /no longer publicly/,
    );
    assert.equal((await control.list(parent)).entries.length, 0);
    for (let i = 0; i < 19; i++)
      await legacy(db, parent, (await publicCentre(db)).centre_id);
    await assert.rejects(
      control.saveCart(
        parent,
        sessions().map((s) => ({ sessionId: s.session_id })),
        [a],
      ),
      /Remove a saved item/,
    );
    assert.equal((await control.list(parent)).entries.length, 19);
    assert.equal(
      (await db.rows("SELECT * FROM shortlist_entry_children")).length,
      0,
    );
  });
  it("editing tags preserves saved snapshot, timestamp and history and checks entry/child ownership", async () => {
    const a = await child(),
      foreign = await child(other);
    const saved = await save();
    const tagged = await control.assignChildren(parent, saved.entryId, [a]);
    assert.deepEqual(tagged.entry.savedLesson, saved.entry.savedLesson);
    assert.deepEqual(tagged.entry.addedAt, saved.entry.addedAt);
    await assert.rejects(
      control.assignChildren(other, saved.entryId, []),
      /own saved item/,
    );
    await assert.rejects(
      control.assignChildren(parent, saved.entryId, [foreign]),
      /own current child/,
    );
    assert.equal((await control.list(parent)).entries[0]!.children.length, 1);
    await control.assignChildren(parent, saved.entryId, []);
    assert.equal((await control.list(parent)).entries[0]!.children.length, 0);
  });
  it("only tags children at the lesson's level, keeping older tags when a child moves up", async () => {
    const p3 = await child(),
      p6 = await child(parent, "Sam", "P6");
    const id = sessions()[0]!.session_id;
    // An English-only P3 child may be tagged on a P3 Mathematics lesson: subject may differ.
    await assert.rejects(
      control.saveCart(parent, [{ sessionId: id }], [p3, p6]),
      (e: unknown) =>
        e instanceof AppError &&
        e.code === "CHILD_LEVEL_MISMATCH" &&
        /Sam is P6, but this lesson is P3/.test(e.message),
    );
    // The whole save is rolled back.
    assert.equal((await control.list(parent)).entries.length, 0);
    const saved = (await control.saveCart(parent, [{ sessionId: id }], [p3]))
      .entries[0]!;
    assert.deepEqual(
      saved.children.map((c: { childId: string }) => c.childId),
      [p3],
    );
    await assert.rejects(
      control.assignChildren(parent, saved.entryId, [p3, p6]),
      (e: unknown) =>
        e instanceof AppError && e.code === "CHILD_LEVEL_MISMATCH",
    );
    // Alex moves up to P4: the existing tag stays and can be kept or removed.
    await db.rows("UPDATE child_profiles SET level='P4' WHERE child_id=$1", [
      p3,
    ]);
    const kept = await control.assignChildren(parent, saved.entryId, [p3]);
    assert.equal(kept.entry.children.length, 1);
    await control.assignChildren(parent, saved.entryId, []);
    await assert.rejects(
      control.assignChildren(parent, saved.entryId, [p3]),
      (e: unknown) =>
        e instanceof AppError && e.code === "CHILD_LEVEL_MISMATCH",
    );
    // Centre-only legacy saves have no level, so any child may be tagged.
    const old = await legacy(db, parent, centre.centre_id);
    await control.assignChildren(parent, old.entry_id, [p6]);
  });
  it("child deletion removes tags while preserving lessons; saved-item deletion removes its tags", async () => {
    const a = await child();
    const saved = (
      await control.saveCart(
        parent,
        [{ sessionId: sessions()[0]!.session_id }],
        [a],
      )
    ).entries[0]!;
    await db.rows("DELETE FROM child_profiles WHERE child_id=$1", [a]);
    assert.equal((await control.list(parent)).entries[0]!.children.length, 0);
    assert.equal((await control.list(parent)).entries.length, 1);
    const b = await child();
    await control.assignChildren(parent, saved.entryId, [b]);
    await control.remove(parent, saved.entryId);
    assert.equal(
      (await db.rows("SELECT * FROM shortlist_entry_children")).length,
      0,
    );
  });
  it("legacy conversion consolidates both histories and child tags without duplicating the Session", async () => {
    const a = await child(),
      b = await child(parent, "Sam");
    const old = await legacy(db, parent, centre.centre_id);
    await control.assignChildren(parent, old.entry_id, [a]);
    const current = await save();
    await control.assignChildren(parent, current.entryId, [b]);
    const result = await control.saveCart(
      parent,
      [{ sessionId: sessions()[0]!.session_id, replaceEntryId: old.entry_id }],
      [],
    );
    assert.equal(result.entries[0]!.entryId, old.entry_id);
    assert.equal(result.entries[0]!.children.length, 2);
    assert.equal((await control.list(parent)).entries.length, 1);
  });
  async function publishedProfile() {
    const [registration] = await db.rows<{ registration_id: string }>(
      `INSERT INTO centre_registrations(centre_id,applicant_account_id,application_type,
      initiated_by_account_id,submitted_profile,representative_name,authority_evidence,status,decided_by_account_id,decided_at,decision_reason)
      VALUES($1,$2,'NEW_CENTRE',$2,'{}','Fixture','Fixture authority','APPROVED',$3,now(),'Fixture approved') RETURNING registration_id`,
      [centre.centre_id, owner.account.account_id, admin.account.account_id],
    );
    const profile = profileData.parse({
      businessIdentifier: centre.business_identifier,
      name: centre.name,
      address: centre.address,
      postalCode: centre.postal_code,
      latitude: Number(centre.latitude),
      longitude: Number(centre.longitude),
      contactEmail: "fixture@example.test",
      phoneNumber: "61234567",
      region: "CENTRAL",
      levelsOffered: centre.levels_offered,
      subjectsOffered: centre.subjects_offered,
      offerings: centre.offerings,
      sessions: centre.sessions.map((s) => ({
        sessionId: s.session_id,
        day: s.day,
        startTime: s.start_time.slice(0, 5),
        endTime: s.end_time.slice(0, 5),
        subject: s.subject,
        level: s.level,
        tutoringType: s.tutoring_type,
      })),
    });
    return { profile, registrationId: registration!.registration_id };
  }
  it("saves two independent same-centre lessons without any child/preferences", async () => {
    await save(sessions()[0]);
    await save(sessions()[1]);
    const result = await control.list(parent);
    assert.equal(result.entries.length, 2);
    assert.ok(result.entries.every((e) => e.kind === "LESSON" && !e.changed));
    assert.equal((await db.rows("SELECT * FROM child_profiles")).length, 0);
    assert.equal((await db.rows("SELECT * FROM search_preferences")).length, 0);
  });
  it("uses the exact saved Session offering, including a known zero rate", async () => {
    await db.rows(
      "UPDATE tuition_centres SET offerings=jsonb_set(offerings,'{0,hourlyRate}','0') WHERE centre_id=$1",
      [centre.centre_id],
    );
    const { entry } = await save();
    assert.equal(entry.lesson!.fee, 0);
    assert.equal(entry.lesson!.feeUnit, "HOURLY");
    const english = centre.sessions.find((s) => s.subject === "ENGLISH")!;
    assert.equal((await save(english)).entry.lesson!.fee, 99);
  });
  it("does not mistake PostgreSQL JSONB key ordering for a lesson change", async () => {
    await save();
    const { entries } = await control.list(parent);
    assert.equal(entries[0]!.changed, false);
    await db.rows(
      "UPDATE tuition_centres SET offerings=jsonb_set(offerings,'{0,hourlyRate}','45') WHERE centre_id=$1",
      [centre.centre_id],
    );
    const changed = (await control.list(parent)).entries[0]!;
    assert.equal(changed.changed, true);
    assert.equal(changed.lesson!.fee, 45);
    assert.equal(changed.savedLesson!.fee, 30);
  });
  it("replaying a save deduplicates notes and retains the original snapshot/time", async () => {
    const a = await control.save(parent, sessions()[0]!.session_id, {
      note: " Ask about trial ",
    });
    await db.rows(
      "UPDATE tuition_centres SET name='Renamed centre' WHERE centre_id=$1",
      [centre.centre_id],
    );
    const b = await control.save(parent, sessions()[0]!.session_id, {
      note: "Ask about trial",
    });
    assert.equal(a.entryId, b.entryId);
    assert.deepEqual(a.entry.addedAt, b.entry.addedAt);
    assert.deepEqual(a.entry.savedLesson, b.entry.savedLesson);
    assert.equal(b.entry.foundContexts.length, 1);
    assert.equal(b.entry.changed, true);
  });
  it("converts a historical centre save with its original identity/time/history", async () => {
    const old = await legacy(db, parent, centre.centre_id);
    const result = await control.save(parent, sessions()[0]!.session_id, {
      replaceEntryId: old.entry_id,
      note: "New note",
    });
    assert.equal(result.converted, true);
    assert.equal(result.entryId, old.entry_id);
    assert.deepEqual(result.entry.addedAt, old.added_at);
    assert.equal(result.entry.foundContexts.length, 2);
    assert.equal((await control.list(parent)).entries.length, 1);
  });
  it("consolidates an already-saved lesson into the legacy save without losing either history", async () => {
    const old = await legacy(db, parent, centre.centre_id, "Old note");
    await control.save(parent, sessions()[0]!.session_id, {
      note: "Lesson note",
    });
    const result = await control.save(parent, sessions()[0]!.session_id, {
      replaceEntryId: old.entry_id,
    });
    assert.equal(result.entryId, old.entry_id);
    assert.deepEqual(result.entry.addedAt, old.added_at);
    assert.equal(result.entry.foundContexts.length, 2);
    assert.equal((await control.list(parent)).entries.length, 1);
  });
  it("rejects foreign or wrong-centre legacy conversions transactionally", async () => {
    const old = await legacy(db, other, centre.centre_id);
    await assert.rejects(
      control.save(parent, sessions()[0]!.session_id, {
        replaceEntryId: old.entry_id,
      }),
      { code: "INVALID_LEGACY_REPLACEMENT" },
    );
    const elsewhere = await publicCentre(db);
    const own = await legacy(db, parent, elsewhere.centre_id);
    await assert.rejects(
      control.save(parent, sessions()[0]!.session_id, {
        replaceEntryId: own.entry_id,
      }),
      { code: "INVALID_LEGACY_REPLACEMENT" },
    );
    assert.equal((await control.list(parent)).entries[0]!.kind, "CENTRE");
  });
  it("removes one entry while keeping another lesson at that centre", async () => {
    const a = await save(sessions()[0]);
    const b = await save(sessions()[1]);
    await control.remove(parent, a.entryId);
    assert.deepEqual(
      (await control.list(parent)).entries.map((e) => e.entryId),
      [b.entryId],
    );
  });
  it("isolates ownership and denies wrong-role/inactive writes even with direct control calls", async () => {
    const a = await save();
    assert.equal((await control.list(other)).entries.length, 0);
    assert.equal((await control.remove(other, a.entryId)).removed, false);
    await assert.rejects(control.compare(other, [a.entryId, randomUUID()]), {
      code: "NOT_SHORTLISTED",
    });
    await assert.rejects(control.list(owner), { code: "ROLE_REQUIRED" });
    await assert.rejects(control.save(admin, sessions()[0]!.session_id, {}), {
      code: "ROLE_REQUIRED",
    });
    await db.rows(
      "UPDATE accounts SET status='SUSPENDED' WHERE account_id=$1",
      [parent.account.account_id],
    );
    await assert.rejects(save(), { code: "ACCOUNT_INACTIVE" });
  });
  it("retains historical snapshots for hidden centres without exposing their current data", async () => {
    await save();
    await db.rows(
      "UPDATE tuition_centres SET is_public=false,name='Private new name' WHERE centre_id=$1",
      [centre.centre_id],
    );
    const entry = (await control.list(parent)).entries[0]!;
    assert.equal(entry.centre, null);
    assert.equal(entry.lesson, null);
    assert.equal(entry.unavailable, true);
    assert.equal(entry.savedLesson!.centreName, "Isolated centre");
    assert.ok(!JSON.stringify(entry).includes("Private new name"));
    await assert.rejects(save(), { code: "LESSON_UNAVAILABLE" });
  });
  it("retired lessons remain removable and cannot be saved or compared as active", async () => {
    const a = await save();
    const b = await save(sessions()[1]);
    await db.rows("UPDATE sessions SET is_active=false WHERE session_id=$1", [
      a.sessionId,
    ]);
    const entry = (await control.list(parent)).entries.find(
      (e) => e.entryId === a.entryId,
    )!;
    assert.equal(entry.unavailable, true);
    assert.ok(entry.savedLesson);
    await assert.rejects(save(), { code: "LESSON_UNAVAILABLE" });
    await assert.rejects(control.compare(parent, [a.entryId, b.entryId]), {
      code: "LESSON_UNAVAILABLE",
    });
    assert.equal((await control.remove(parent, a.entryId)).removed, true);
  });
  it("the database enforces twenty total items including legacy/unavailable entries", async () => {
    await legacy(db, parent, centre.centre_id);
    const generated = await db.rows<Session>(
      `INSERT INTO sessions(centre_id,day,start_time,end_time,subject,level,tutoring_type)
      SELECT $1,'FRIDAY',time '10:00'+g*interval '1 minute',time '10:01'+g*interval '1 minute','MATHEMATICS','P3','GROUP'
      FROM generate_series(1,20) g RETURNING *`,
      [centre.centre_id],
    );
    for (const session of generated.slice(0, 19)) await save(session);
    await db.rows("UPDATE sessions SET is_active=false WHERE session_id=$1", [
      generated[0]!.session_id,
    ]);
    await assert.rejects(save(generated[19]), { code: "SHORTLIST_FULL" });
    const [list] = await db.rows<{ shortlist_id: string }>(
      "SELECT l.shortlist_id FROM shortlists l JOIN parents p USING(parent_id) WHERE p.account_id=$1",
      [parent.account.account_id],
    );
    await assert.rejects(
      db.transaction((tx) =>
        tx.rows(
          "INSERT INTO shortlist_entries(shortlist_id,centre_id,session_id,lesson_snapshot) VALUES($1,$2,$3,'{}')",
          [list!.shortlist_id, centre.centre_id, generated[19]!.session_id],
        ),
      ),
      { code: "23514" },
    );
    const original = (await control.list(parent)).entries.find(
      (e) => e.kind === "CENTRE",
    )!;
    await control.save(parent, generated[19]!.session_id, {
      replaceEntryId: original.entryId,
    });
    assert.equal((await control.list(parent)).entries.length, 20);
    assert.equal((await save(generated[19])).added, false);
  });
  it("Session/centre FKs and snapshot nullness constraints reject invalid entries", async () => {
    const elsewhere = await publicCentre(db);
    const [list] = await db.rows<{ shortlist_id: string }>(
      "SELECT l.shortlist_id FROM shortlists l JOIN parents p USING(parent_id) WHERE p.account_id=$1",
      [parent.account.account_id],
    );
    await assert.rejects(
      db.transaction((tx) =>
        tx.rows(
          "INSERT INTO shortlist_entries(shortlist_id,centre_id,session_id,lesson_snapshot) VALUES($1,$2,$3,'{}')",
          [list!.shortlist_id, elsewhere.centre_id, sessions()[0]!.session_id],
        ),
      ),
      { code: "23503" },
    );
    await assert.rejects(
      db.transaction((tx) =>
        tx.rows(
          "INSERT INTO shortlist_entries(shortlist_id,centre_id,session_id) VALUES($1,$2,$3)",
          [list!.shortlist_id, centre.centre_id, sessions()[0]!.session_id],
        ),
      ),
      { code: "23514" },
    );
    await save();
    await assert.rejects(
      db.transaction((tx) =>
        tx.rows("DELETE FROM sessions WHERE session_id=$1", [
          sessions()[0]!.session_id,
        ]),
      ),
      { code: "23503" },
    );
  });
  it("preserves null-safe natural uniqueness for legacy formats and permits a retired historical duplicate", async () => {
    const values = [centre.centre_id, "THURSDAY"];
    await db.rows(
      "INSERT INTO sessions(centre_id,day,start_time,end_time,subject,level) VALUES($1,$2,'10:00','11:00','MATHEMATICS','P3')",
      values,
    );
    await assert.rejects(
      db.transaction((tx) =>
        tx.rows(
          "INSERT INTO sessions(centre_id,day,start_time,end_time,subject,level) VALUES($1,$2,'10:00','11:00','MATHEMATICS','P3')",
          values,
        ),
      ),
      { code: "23505" },
    );
    await db.rows(
      "UPDATE sessions SET is_active=false WHERE centre_id=$1 AND day=$2",
      values,
    );
    await db.rows(
      "INSERT INTO sessions(centre_id,day,start_time,end_time,subject,level) VALUES($1,$2,'10:00','11:00','MATHEMATICS','P3')",
      values,
    );
  });
  it("compares exact same-centre slots with compatible fees and no missing-value winner", async () => {
    const a = await save(sessions()[0]),
      b = await save(sessions()[1]);
    const result = await control.compare(parent, [b.entryId, a.entryId]);
    assert.deepEqual(
      result.columns.map((e) => e.entryId),
      [b.entryId, a.entryId],
    );
    assert.equal(result.subject, "MATHEMATICS");
    assert.equal(result.level, "P3");
    assert.equal(result.columns[0]!.lesson.day, sessions()[1]!.day);
    assert.equal(result.highlights.lowestFee.length, 2);
    assert.deepEqual(result.highlights.highestRating, []);
    assert.equal((await db.rows("SELECT * FROM search_preferences")).length, 0);
  });
  it("rejects duplicate, out-of-range, incompatible, and centre-only comparisons", async () => {
    const a = await save();
    const english = await save(
      centre.sessions.find((s) => s.subject === "ENGLISH")!,
    );
    await assert.rejects(control.compare(parent, [a.entryId, a.entryId]), {
      code: "COMPARISON_SIZE",
    });
    await assert.rejects(control.compare(parent, [a.entryId]), {
      code: "COMPARISON_SIZE",
    });
    await assert.rejects(
      control.compare(parent, [a.entryId, english.entryId]),
      { code: "COMPARISON_CONTEXT" },
    );
    const old = await legacy(db, parent, centre.centre_id);
    await assert.rejects(control.compare(parent, [a.entryId, old.entry_id]), {
      code: "LESSON_UNAVAILABLE",
    });
  });
  it("does not compare hourly and monthly fees as equivalent", async () => {
    const a = await save();
    const monthly = await publicCentre(db);
    await db.rows(
      "UPDATE tuition_centres SET offerings='[]',fee_per_month=5 WHERE centre_id=$1",
      [monthly.centre_id],
    );
    const b = await control.save(
      parent,
      monthly.sessions.find((s) => s.subject === "MATHEMATICS")!.session_id,
      {},
    );
    const result = await control.compare(parent, [a.entryId, b.entryId]);
    assert.deepEqual(result.highlights.lowestFee, []);
    assert.deepEqual(
      result.columns.map((e) => e.lesson.feeUnit),
      ["HOURLY", "MONTHLY"],
    );
  });
  it("highlights only known current ratings and the lowest exact same-unit fee", async () => {
    const cheaper = await publicCentre(db, 0);
    await db.rows("UPDATE tuition_centres SET place_id=$2 WHERE centre_id=$1", [
      cheaper.centre_id,
      "rated",
    ]);
    const places = new TestPlacesGateway();
    places.getDetails = async () =>
      ({
        placeId: "rated",
        name: "Live name",
        address: null,
        coordinate: null,
        rating: 4.5,
        reviewCount: 10,
        phone: null,
        openingHours: null,
        postalCode: null,
        source: "Synthetic test provider",
        retrievedAt: new Date().toISOString(),
        attributions: [],
      }) satisfies PlacesSnapshot;
    const ratings = new LessonShortlistControl(
      accounts,
      db,
      new DiscoveryControl(centres, places),
    );
    const a = await save(),
      b = await ratings.save(
        parent,
        cheaper.sessions.find((s) => s.subject === "MATHEMATICS")!.session_id,
        {},
      );
    const result = await ratings.compare(parent, [a.entryId, b.entryId]);
    assert.deepEqual(result.highlights.lowestFee, [b.entryId]);
    assert.deepEqual(result.highlights.highestRating, [b.entryId]);
    assert.equal(result.columns[1]!.ratingSource, "Synthetic test provider");
  });
  it("rechecks publication after a provider refresh retires a selected lesson", async () => {
    const a = await save(sessions()[0]),
      b = await save(sessions()[1]);
    const original = discovery.loadCentreDetails.bind(discovery);
    discovery.loadCentreDetails = async (id) => {
      const stale = await original(id);
      await db.rows("UPDATE sessions SET is_active=false WHERE session_id=$1", [
        a.sessionId,
      ]);
      return stale;
    };
    await assert.rejects(control.compare(parent, [a.entryId, b.entryId]), {
      code: "LESSON_UNAVAILABLE",
    });
  });
  it("rechecks current subject/year and changed fees after provider refresh", async () => {
    const a = await save(sessions()[0]),
      b = await save(sessions()[1]);
    const original = discovery.loadCentreDetails.bind(discovery);
    discovery.loadCentreDetails = async (id) => {
      const stale = await original(id);
      await db.rows(
        "UPDATE tuition_centres SET offerings=jsonb_set(offerings,'{0,hourlyRate}','47') WHERE centre_id=$1",
        [id],
      );
      return stale;
    };
    const compared = await control.compare(parent, [a.entryId, b.entryId]);
    assert.ok(compared.columns.every((e) => e.lesson.fee === 47 && e.changed));
    discovery.loadCentreDetails = async (id) => {
      const stale = await original(id);
      await db.rows("UPDATE sessions SET level='P4' WHERE session_id=$1", [
        a.sessionId,
      ]);
      return stale;
    };
    await assert.rejects(control.compare(parent, [a.entryId, b.entryId]), {
      code: "COMPARISON_CONTEXT",
    });
  });
  it("returns no hidden current data when a centre becomes private during provider refresh", async () => {
    const a = await save(sessions()[0]),
      b = await save(sessions()[1]);
    const original = discovery.loadCentreDetails.bind(discovery);
    discovery.loadCentreDetails = async (id) => {
      const stale = await original(id);
      await db.rows(
        "UPDATE tuition_centres SET is_public=false WHERE centre_id=$1",
        [id],
      );
      return stale;
    };
    await assert.rejects(control.compare(parent, [a.entryId, b.entryId]), {
      code: "LESSON_UNAVAILABLE",
    });
  });
  it("publication retains IDs through timetable edits, retires omissions and preserves parent references", async () => {
    const saved = await save();
    const { profile, registrationId } = await publishedProfile();
    profile.sessions = profile.sessions.filter(
      (s) => s.subject === "MATHEMATICS",
    );
    profile.subjectsOffered = ["MATHEMATICS"];
    profile.offerings = profile.offerings!.filter(
      (o) => o.subject === "MATHEMATICS",
    );
    profile.sessions[0]!.startTime = "14:30";
    await db.transaction((tx) =>
      new CentreRepository(tx).publish(
        centre.centre_id,
        profile,
        owner.account.account_id,
        registrationId,
      ),
    );
    const active = await centres.byId(centre.centre_id);
    assert.deepEqual(
      active.sessions.map((s) => s.session_id).sort(),
      sessions()
        .map((s) => s.session_id)
        .sort(),
    );
    assert.equal(
      (await control.list(parent)).entries.find(
        (e) => e.entryId === saved.entryId,
      )!.changed,
      true,
    );
    assert.equal(
      (
        await db.rows(
          "SELECT * FROM sessions WHERE centre_id=$1 AND NOT is_active",
          [centre.centre_id],
        )
      ).length,
      1,
    );
  });
  it("older clients preserve active Session IDs and explicit omission/re-addition restores its reference", async () => {
    const saved = await save();
    const { profile, registrationId } = await publishedProfile();
    const omitted = profile.sessions[0]!;
    // Without IDs, the unchanged natural identity must select the current active record.
    profile.sessions = profile.sessions.map(({ sessionId: _, ...s }) => s);
    await db.transaction((tx) =>
      new CentreRepository(tx).publish(
        centre.centre_id,
        profile,
        owner.account.account_id,
        registrationId,
      ),
    );
    assert.equal((await control.list(parent)).entries[0]!.unavailable, false);
    profile.sessions = profile.sessions.filter((s) => s.day !== omitted.day);
    await db.transaction((tx) =>
      new CentreRepository(tx).publish(
        centre.centre_id,
        profile,
        owner.account.account_id,
        registrationId,
      ),
    );
    assert.equal((await control.list(parent)).entries[0]!.unavailable, true);
    profile.sessions.push(omitted);
    await db.transaction((tx) =>
      new CentreRepository(tx).publish(
        centre.centre_id,
        profile,
        owner.account.account_id,
        registrationId,
      ),
    );
    assert.equal(
      (await control.list(parent)).entries[0]!.sessionId,
      saved.sessionId,
    );
    assert.equal((await control.list(parent)).entries[0]!.unavailable, false);
  });
  it("foreign/repeated Session IDs roll back the entire publication", async () => {
    const elsewhere = await publicCentre(db);
    const { profile, registrationId } = await publishedProfile();
    const before = await centres.byId(centre.centre_id);
    profile.sessions[0]!.sessionId = elsewhere.sessions[0]!.session_id;
    await assert.rejects(
      db.transaction((tx) =>
        new CentreRepository(tx).publish(
          centre.centre_id,
          profile,
          owner.account.account_id,
          registrationId,
        ),
      ),
      { code: "SESSION_OWNERSHIP" },
    );
    assert.deepEqual(await centres.byId(centre.centre_id), before);
    profile.sessions[0]!.sessionId = profile.sessions[1]!.sessionId;
    await assert.rejects(
      db.transaction((tx) =>
        new CentreRepository(tx).publish(
          centre.centre_id,
          profile,
          owner.account.account_id,
          registrationId,
        ),
      ),
      { code: "SESSION_OWNERSHIP" },
    );
    assert.deepEqual(await centres.byId(centre.centre_id), before);
  });
  it("public and management projections exclude retired lessons", async () => {
    const retired = sessions()[0]!;
    await db.rows("UPDATE sessions SET is_active=false WHERE session_id=$1", [
      retired.session_id,
    ]);
    assert.ok(
      (await centres.publicCentres()).every((c) =>
        c.sessions.every((s) => s.session_id !== retired.session_id),
      ),
    );
    const registration = new CentreRegistrationControl(accounts, db, discovery);
    await db.rows(
      "UPDATE tuition_centres SET owner_account_id=$2 WHERE centre_id=$1",
      [centre.centre_id, owner.account.account_id],
    );
    const workspace = await registration.workspace(owner);
    assert.ok(
      workspace.centres.every((c) =>
        c.sessions.every((s: Session) => s.session_id !== retired.session_id),
      ),
    );
  });
  it("legacy list/removal cannot overwrite or delete a lesson save", async () => {
    const old = await legacy(db, parent, centre.centre_id);
    const saved = await save();
    const legacyControl = new ShortlistControl(
      accounts,
      db,
      centres,
      discovery,
      {} as PreferenceControl,
      {} as MatchingControl,
      {} as TravelControl,
    );
    assert.equal((await legacyControl.list(parent)).entries.length, 1);
    await legacyControl.removeCentre(parent, centre.centre_id);
    const list = await control.list(parent);
    assert.equal(list.entries.length, 1);
    assert.equal(list.entries[0]!.entryId, saved.entryId);
    assert.notEqual(list.entries[0]!.entryId, old.entry_id);
  });
  it("rejects duplicate natural slots even when their supplied identifiers differ", () => {
    const a = {
      day: "MONDAY",
      startTime: "15:00",
      endTime: "16:00",
      subject: "MATHEMATICS",
      level: "P3",
      tutoringType: "GROUP",
    };
    assert.equal(
      profileData.safeParse({
        businessIdentifier: "Fixture",
        name: "Fixture",
        address: "Fixture",
        postalCode: "238801",
        latitude: 1.35,
        longitude: 103.8,
        contactEmail: "fixture@example.test",
        phoneNumber: "61234567",
        region: "CENTRAL",
        offerings: centre.offerings,
        levelsOffered: ["P3"],
        subjectsOffered: ["MATHEMATICS"],
        sessions: [
          { ...a, sessionId: randomUUID() },
          { ...a, sessionId: randomUUID() },
        ],
      }).success,
      false,
    );
  });
  it("new HTTP routes enforce access, strict notes, owned selection and public projections", async () => {
    const verified: IdentityGateway = {
      ...identity,
      async authenticate(token) {
        const actor = [parent, other, owner, admin].find(
          (a) => a.token === token,
        );
        assert.ok(actor, "Unexpected synthetic token");
        return {
          issuer: actor.account.identity_issuer!,
          subject: actor.account.identity_subject!,
          email: actor.account.contact_email,
          emailVerified: true,
          issuedAt: actor.issuedAt,
          expiresAt: actor.expiresAt,
        };
      },
    };
    const server = createApp({
      database: db,
      identity: verified,
      places: new TestPlacesGateway(),
      routing: new TestRoutingGateway(),
      maps: {
        search: async () => [],
        planningRegion: async () => ({
          planningArea: "SYNTHETIC",
          region: "CENTRAL",
          source: "OneMap / URA",
        }),
      },
    }).listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/shortlist`;
    async function request(
      path: string,
      who: ActorContext | null = parent,
      method = "GET",
      body?: unknown,
    ) {
      const response = await fetch(base + path, {
        method,
        headers: {
          ...(who ? { Authorization: `Bearer ${who.token}` } : {}),
          "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: response.status, body: (await response.json()) as Row };
    }
    try {
      assert.equal(
        (await request("/lesson-cart", null, "POST", {})).status,
        401,
      );
      assert.equal(
        (await request("/lesson-cart", owner, "POST", {})).status,
        403,
      );
      assert.equal(
        (
          await request("/lesson-cart", parent, "POST", {
            items: [],
            childIds: [],
          })
        ).status,
        400,
      );
      assert.equal(
        (await request(`/entries/${randomUUID()}/children`, owner, "PUT", {}))
          .status,
        403,
      );
      assert.equal((await request("/lessons", null)).status, 401);
      assert.equal((await request("/lessons", owner)).status, 403);
      assert.equal(
        (
          await request(
            `/lessons/${sessions()[0]!.session_id}`,
            parent,
            "PUT",
            { note: "x".repeat(201) },
          )
        ).status,
        400,
      );
      assert.equal(
        (await request("/lessons/not-a-uuid", parent, "PUT", {})).status,
        400,
      );
      assert.equal(
        (
          await request(
            `/lessons/${sessions()[0]!.session_id}`,
            parent,
            "PUT",
            { note: "Trial", childId: randomUUID() },
          )
        ).status,
        400,
      );
      const a = await request(
        `/lessons/${sessions()[0]!.session_id}`,
        parent,
        "PUT",
        { note: " Trial " },
      );
      const b = await request(
        `/lessons/${sessions()[1]!.session_id}`,
        parent,
        "PUT",
        {},
      );
      assert.equal(a.status, 200);
      assert.equal(b.status, 200);
      const entryA = a.body.entryId as string,
        entryB = b.body.entryId as string;
      const list = await request("/lessons");
      assert.equal((list.body.entries as Row[]).length, 2);
      assert.ok(
        !(list.body.entries as { centre: Row }[]).some(
          (e) => "owner_account_id" in e.centre,
        ),
      );
      assert.equal(
        (
          await request("/compare-lessons", other, "POST", {
            entryIds: [entryA, entryB],
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await request("/compare-lessons", parent, "POST", {
            entryIds: [entryA, entryA],
          })
        ).status,
        400,
      );
      const comparison = await request("/compare-lessons", parent, "POST", {
        entryIds: [entryA, entryB],
      });
      assert.equal(comparison.status, 200);
      assert.equal((comparison.body.columns as Row[]).length, 2);
      assert.equal(
        (await request(`/entries/${entryA}`, owner, "DELETE")).status,
        403,
      );
      assert.equal(
        (await request(`/entries/${entryA}`, parent, "DELETE")).status,
        200,
      );
      assert.equal(
        (await request("/lessons")).body.entries instanceof Array,
        true,
      );
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  });
});
