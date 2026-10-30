import assert from "node:assert/strict";
import { it } from "node:test";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { AccountRepository } from "../src/repositories/AccountRepository.js";
import { ParentRepository } from "../src/repositories/ParentRepository.js";
import type { Database } from "../src/repositories/Database.js";
import type { Row } from "../src/domain/types.js";
import {
  preferenceData,
  travelDepartureMissing,
} from "../src/domain/validation.js";

const input = {
  subject: "MATHEMATICS",
  budget: 300,
  preferredRegions: ["CENTRAL"],
  availabilitySlots: [{ day: "MONDAY", startTime: "15:00", endTime: "18:00" }],
};

it("validates optional departure separately from the lesson window", () => {
  for (const departureTime of [undefined, null, "00:00", "14:00", "17:59"])
    assert.equal(
      preferenceData.safeParse({
        ...input,
        availabilitySlots: [{ ...input.availabilitySlots[0], departureTime }],
      }).success,
      true,
    );
  for (const departureTime of ["", "24:00", "14:00:01", "18:00", "19:00"])
    assert.equal(
      preferenceData.safeParse({
        ...input,
        availabilitySlots: [{ ...input.availabilitySlots[0], departureTime }],
      }).success,
      false,
    );
  assert.equal(
    preferenceData.safeParse({
      ...input,
      availabilitySlots: [
        {
          day: "MONDAY",
          startTime: "18:00",
          endTime: "15:00",
          departureTime: "14:00",
        },
      ],
    }).success,
    false,
  );
});

it("requires a departure time for every weekly time once an origin is set", () => {
  const origin = { address: "Home", latitude: 1.33, longitude: 103.85 };
  const issues = (value: object) =>
    (preferenceData.safeParse(value).error?.issues ?? []).map((i) =>
      i.path.join("."),
    );
  // No origin: departure stays optional and "any weekly time" is allowed.
  assert.deepEqual(issues(input), []);
  assert.deepEqual(issues({ ...input, availabilitySlots: [] }), []);
  // Origin with "any weekly time": blocked on the origin field.
  assert.deepEqual(issues({ ...input, origin, availabilitySlots: [] }), [
    "origin",
  ]);
  // Origin with a window lacking departure: blocked on that window.
  assert.deepEqual(issues({ ...input, origin }), [
    "availabilitySlots.0.departureTime",
  ]);
  assert.deepEqual(
    issues({
      ...input,
      origin,
      availabilitySlots: [
        { ...input.availabilitySlots[0], departureTime: "14:00" },
        { day: "TUESDAY", startTime: "15:00", endTime: "18:00" },
      ],
    }),
    ["availabilitySlots.1.departureTime"],
  );
  assert.deepEqual(
    issues({
      ...input,
      origin,
      availabilitySlots: [
        { ...input.availabilitySlots[0], departureTime: "14:00" },
      ],
    }),
    [],
  );
  // Saved aggregates written before this rule are flagged for repair.
  const saved = (origin_address: string | null, departure: string | null) => ({
    origin_address,
    slots: [{ departure_time: departure }],
  });
  assert.equal(travelDepartureMissing(saved(null, null)), false);
  assert.equal(travelDepartureMissing(saved("Home", "14:00:00")), false);
  assert.equal(travelDepartureMissing(saved("Home", null)), true);
  assert.equal(
    travelDepartureMissing({ origin_address: "Home", slots: [] }),
    true,
  );
});

it("preserves existing preferences in migration and round-trips/clears departure atomically", async () => {
  const engine = new PGlite();
  const folder = new URL("../prisma/migrations/", import.meta.url);
  const migration = "20261020090000_preference_departure_time";
  const db: Database = {
    async rows<T extends Row>(sql: string, values: unknown[] = []) {
      return (
        await engine.query<T>(
          sql,
          values.map((v) =>
            Array.isArray(v)
              ? `{${v.map((x) => JSON.stringify(String(x))).join(",")}}`
              : v,
          ),
        )
      ).rows;
    },
    async transaction(work) {
      await engine.exec("BEGIN");
      try {
        const value = await work(db);
        await engine.exec("COMMIT");
        return value;
      } catch (error) {
        await engine.exec("ROLLBACK");
        throw error;
      }
    },
  };
  try {
    for (const name of (await readdir(folder)).sort())
      if (/^\d/.test(name) && name < migration)
        await engine.exec(
          await readFile(new URL(`${name}/migration.sql`, folder), "utf8"),
        );
    const account = await new AccountRepository(db).insert(
      "Departure test",
      "departure@example.test",
      "PARENT",
    );
    const parentRows = await db.rows<{ parent_id: string }>(
      "SELECT parent_id FROM parents WHERE account_id=$1",
      [account.account_id],
    );
    const parentId = parentRows[0]!.parent_id;
    const parents = new ParentRepository(db);
    const child = await parents.saveChild(parentId, {
      name: "Child",
      level: "P3",
      subjects: ["MATHEMATICS"],
    });
    // Create an authentic pre-migration row without using the new repository writer.
    const [initial] = await db.rows(
      `INSERT INTO search_preferences(child_id,subject,budget,preferred_regions,comparison_modes,ranking_priorities)
       VALUES($1,'MATHEMATICS',300,'{CENTRAL}','{PUBLIC_TRANSPORT,BUS}','{MONTHLY_FEE}') RETURNING *`,
      [child.child_id],
    );
    await db.rows(
      "INSERT INTO availability_slots(preferences_id,day,start_time,end_time) VALUES($1,'MONDAY','15:00','18:00')",
      [initial!.preferences_id],
    );
    const before = (await db.rows("SELECT * FROM availability_slots"))[0]!;
    await engine.exec(
      await readFile(new URL(`${migration}/migration.sql`, folder), "utf8"),
    );
    const after = (await db.rows("SELECT * FROM availability_slots"))[0]!;
    assert.equal(after.departure_time, null);
    const { departure_time: _departure, ...preserved } = after;
    assert.deepEqual(preserved, before);
    assert.equal(
      (await parents.preferences(child.child_id)).preferences_id,
      initial!.preferences_id,
    );
    const withDeparture = preferenceData.parse({
      ...input,
      availabilitySlots: [
        { ...input.availabilitySlots[0], departureTime: "14:15" },
      ],
    });
    const saved = await db.transaction(async () =>
      parents.savePreferences(child.child_id, withDeparture),
    );
    assert.equal(saved.slots[0]!.departure_time, "14:15:00");
    for (const invalid of ["18:00", "14:15:01", "24:00"]) {
      await assert.rejects(
        db.transaction(async () => {
          await db.rows("UPDATE availability_slots SET departure_time=$1", [
            invalid,
          ]);
        }),
      );
      assert.equal(
        (await parents.preferences(child.child_id)).slots[0]!.departure_time,
        "14:15:00",
      );
    }
    await assert.rejects(
      db.transaction(async () => {
        await parents.savePreferences(
          child.child_id,
          preferenceData.parse(input),
        );
        throw new Error("injected transaction failure");
      }),
    );
    assert.equal(
      (await parents.preferences(child.child_id)).slots[0]!.departure_time,
      "14:15:00",
    );
    const cleared = await db.transaction(async () =>
      parents.savePreferences(child.child_id, preferenceData.parse(input)),
    );
    assert.equal(cleared.slots[0]!.departure_time, null);
    assert.equal(cleared.preferences_id, initial!.preferences_id);
  } finally {
    await engine.close();
  }
});
