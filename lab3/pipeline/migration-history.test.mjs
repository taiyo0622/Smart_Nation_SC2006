import assert from "node:assert/strict";
import { test } from "node:test";
import { verifyHistory } from "./migration-history.mjs";

const old = new Map([
  ["20261001000000_initial", "CREATE TABLE example(id int);"],
]);
test("accepts unchanged history and appended migrations", () => {
  assert.deepEqual(verifyHistory(old, old), []);
  assert.deepEqual(
    verifyHistory(
      old,
      new Map([
        ...old,
        ["20261101000000_next", "ALTER TABLE example ADD COLUMN name text;"],
      ]),
    ),
    ["20261101000000_next"],
  );
});
test("blocks edits, deletions, renames and backdated migrations", () => {
  assert.throws(
    () => verifyHistory(old, new Map([["20261001000000_initial", "changed"]])),
    /edited/,
  );
  assert.throws(
    () =>
      verifyHistory(
        old,
        new Map([["20261101000000_renamed", [...old.values()][0]]]),
      ),
    /deleted/,
  );
  assert.throws(
    () =>
      verifyHistory(
        old,
        new Map([...old, ["20260901000000_backdated", "SELECT 1;"]]),
      ),
    /sort after/,
  );
  assert.throws(() => verifyHistory(old, new Map()), /No committed migrations/);
});
