import assert from "node:assert/strict";

// Applied migrations are append-only. Comparing bytes also rejects changes to
// comments, which otherwise change Prisma's recorded migration checksum.
export function verifyHistory(previous, proposed) {
  const oldNames = [...previous.keys()].sort();
  const newNames = [...proposed.keys()].sort();
  assert.ok(newNames.length, "No committed migrations found");
  for (const name of oldNames) {
    assert.ok(proposed.has(name), `Existing migration was deleted: ${name}`);
    assert.equal(
      proposed.get(name),
      previous.get(name),
      `Existing migration was edited: ${name}`,
    );
  }
  const additions = newNames.filter((name) => !previous.has(name));
  for (const name of additions) {
    assert.ok(
      !oldNames.length || name > oldNames.at(-1),
      `New migration must sort after existing history: ${name}`,
    );
  }
  return additions;
}
