import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { seedUpgradeFixture } from "./migration-fixture.mjs";

test("legacy fixture survives the latest real migration and detects destructive upgrades", async () => {
  const engine = new PGlite();
  try {
    const folder = new URL("../prisma/migrations/", import.meta.url);
    const names = (await readdir(folder))
      .filter((name) => /^\d/.test(name))
      .sort();
    for (const name of names.slice(0, -1)) {
      await engine.exec(
        await readFile(new URL(`${name}/migration.sql`, folder), "utf8"),
      );
    }
    const verify = await seedUpgradeFixture(engine);
    await engine.exec(
      await readFile(new URL(`${names.at(-1)}/migration.sql`, folder), "utf8"),
    );
    await verify();
    await engine.exec(
      "ALTER TABLE child_profiles ADD COLUMN migration_probe text",
    );
    await verify();
    await assert.rejects(
      engine.exec(
        "ALTER TABLE child_profiles ADD COLUMN required_probe text NOT NULL",
      ),
      /contains null values/,
    );
    await engine.exec("DELETE FROM child_profiles");
    await assert.rejects(verify(), /changed or deleted/);
  } finally {
    await engine.close();
  }
});
