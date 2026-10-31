import assert from "node:assert/strict";

export async function seedUpgradeFixture(database) {
  const {
    rows: [account],
  } = await database.query(
    "INSERT INTO accounts(display_name,contact_email,role,status,identity_issuer,identity_subject) VALUES('Migration fixture','migration@example.test','PARENT','ACTIVE','https://identity.pipeline.invalid','migration-fixture') RETURNING account_id",
  );
  const {
    rows: [parent],
  } = await database.query(
    "INSERT INTO parents(account_id) VALUES($1) RETURNING parent_id",
    [account.account_id],
  );
  await database.query(
    "INSERT INTO child_profiles(parent_id,name,level,subjects) VALUES($1,'Migration child','P3','{MATHEMATICS}')",
    [parent.parent_id],
  );
  const snapshot = async () =>
    (
      await database.query(
        "SELECT a.account_id,a.display_name,a.contact_email,a.role,a.status,a.identity_issuer,a.identity_subject,p.parent_id,c.child_id,c.name,c.level,c.subjects FROM accounts a JOIN parents p USING(account_id) JOIN child_profiles c USING(parent_id) WHERE a.account_id=$1 ORDER BY c.child_id",
        [account.account_id],
      )
    ).rows;
  const before = await snapshot();
  assert.equal(before.length, 1, "Legacy fixture was not created");
  return async () =>
    assert.deepEqual(
      await snapshot(),
      before,
      "Migration changed or deleted the legacy Parent fixture",
    );
}
