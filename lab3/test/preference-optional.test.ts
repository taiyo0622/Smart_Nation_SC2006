import assert from "node:assert/strict";
import { it } from "node:test";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { preferenceData } from "../src/domain/validation.js";

it("accepts subject-only input with explicit unrestricted defaults", () => {
  const value = preferenceData.parse({ subject: "MATHEMATICS" });
  assert.equal(value.budget, null);
  assert.deepEqual(value.availabilitySlots, []);
  assert.equal(value.preferredRegions.length, 5);
  assert.equal(value.origin, null);
  assert.ok(value.comparisonModes.includes(value.primaryTransportMode));
});
it("optional-budget migration preserves complete rows and existing constraints, supports NULL and rollback", async () => {
  const db = new PGlite();
  const folder = new URL("../prisma/migrations/", import.meta.url);
  const migration = "20261020120000_optional_preference_budget";
  try {
    for (const name of (await readdir(folder)).sort())
      if (/^\d/.test(name) && name < migration)
        await db.exec(
          await readFile(new URL(`${name}/migration.sql`, folder), "utf8"),
        );
    await db.exec(
      `INSERT INTO accounts(account_id,display_name,contact_email,role,status) VALUES('00000000-0000-4000-8000-000000000001','Optional test','optional@example.test','PARENT','INVITED')`,
    );
    await db.exec(
      `INSERT INTO parents(account_id) VALUES('00000000-0000-4000-8000-000000000001')`,
    );
    await db.exec(
      `INSERT INTO child_profiles(child_id,parent_id,name,level,subjects) SELECT '00000000-0000-4000-8000-000000000002',parent_id,'Test','P3','{MATHEMATICS}' FROM parents`,
    );
    await db.exec(
      `INSERT INTO search_preferences(child_id,subject,budget,preferred_regions,comparison_modes,ranking_priorities,budget_unit) VALUES('00000000-0000-4000-8000-000000000002','MATHEMATICS',50,'{CENTRAL}','{PUBLIC_TRANSPORT,CAR}','{MONTHLY_FEE}','HOURLY')`,
    );
    const before = (await db.query("SELECT * FROM search_preferences")).rows;
    await db.exec(
      await readFile(new URL(`${migration}/migration.sql`, folder), "utf8"),
    );
    assert.deepEqual(
      (await db.query("SELECT * FROM search_preferences")).rows,
      before,
    );
    await db.exec("BEGIN; UPDATE search_preferences SET budget=NULL");
    assert.equal(
      (
        await db.query<{ budget: number | null }>(
          "SELECT budget FROM search_preferences",
        )
      ).rows[0]!.budget,
      null,
    );
    await db.exec("ROLLBACK");
    assert.deepEqual(
      (await db.query("SELECT * FROM search_preferences")).rows,
      before,
    );
    for (const budget of [-1, 0, 2001])
      await assert.rejects(
        db.exec(`UPDATE search_preferences SET budget=${budget}`),
      );
    await db.exec("UPDATE search_preferences SET budget=NULL");
    assert.equal(
      (
        await db.query<{ budget: number | null }>(
          "SELECT budget FROM search_preferences",
        )
      ).rows[0]!.budget,
      null,
    );
    assert.equal(
      (await db.query("SELECT * FROM availability_slots")).rows.length,
      0,
    );
  } finally {
    await db.close();
  }
});
