import assert from "node:assert/strict";
import { it } from "node:test";
import { once } from "node:events";
import express from "express";
import {
  centreContactEditData,
  hourlyPublicationData,
  lessonDraftData,
  profileData,
} from "../src/domain/validation.js";
import { CentreProfileControl } from "../src/controls/CentreProfileControl.js";
import { CentreWorkspaceBoundary } from "../src/boundaries/CentreWorkspaceBoundary.js";
import { errorHandler } from "../src/boundaries/middleware.js";
import { centreFixture } from "./fixtures.js";
import type { AccountControl } from "../src/controls/AccountControl.js";
import type { CentreRegistrationControl } from "../src/controls/CentreRegistrationControl.js";
import type { Database } from "../src/repositories/Database.js";
import type { ActorContext } from "../src/domain/types.js";
const id = "11111111-1111-4111-8111-111111111111";
const centre = centreFixture({
  centre_id: id,
  owner_account_id: "owner",
  approved: true,
});
const hourly = {
  businessIdentifier: centre.business_identifier,
  name: centre.name,
  address: centre.address,
  postalCode: centre.postal_code,
  latitude: Number(centre.latitude),
  longitude: Number(centre.longitude),
  contactEmail: "centre@example.invalid",
  phoneNumber: "61234567",
  region: "CENTRAL",
  offerings: [
    {
      subject: "MATHEMATICS",
      level: "P3",
      tutoringType: "GROUP",
      hourlyRate: 35.5,
    },
  ],
  sessions: [
    {
      subject: "MATHEMATICS",
      level: "P3",
      tutoringType: "GROUP",
      day: "MONDAY",
      startTime: "16:00",
      endTime: "17:00",
    },
  ],
};
const legacy = {
  ...hourly,
  offerings: undefined,
  levelsOffered: ["P3"],
  subjectsOffered: ["MATHEMATICS"],
  feePerMonth: 200,
};
it("allows complete hourly writes and incomplete hourly drafts, rejects monthly and mixed pricing without converting legacy data", () => {
  assert.equal(hourlyPublicationData.safeParse(hourly).success, true);
  assert.equal(
    lessonDraftData.safeParse({
      offerings: [{ ...hourly.offerings[0], hourlyRate: null }],
      sessions: [],
    }).success,
    true,
  );
  for (const value of [legacy, { ...hourly, feePerMonth: 200 }])
    assert.equal(hourlyPublicationData.safeParse(value).success, false);
  for (const value of [
    { feePerMonth: 200 },
    { offerings: hourly.offerings, feePerMonth: 200 },
  ])
    assert.equal(lessonDraftData.safeParse(value).success, false);
  assert.equal(profileData.parse(legacy).feePerMonth, 200);
  assert.equal(legacy.feePerMonth, 200);
});
const actor = {
  account: { account_id: "owner", role: "TUITION_CENTRE", status: "ACTIVE" },
} as ActorContext;
function fixture() {
  const calls: string[] = [];
  const database = {
    rows: async (sql: string) => {
      calls.push(sql);
      return sql.startsWith("SELECT") ? [centre] : [];
    },
  } as unknown as Database;
  const accounts = {
    transaction: async (
      _actor: ActorContext,
      _role: string,
      work: (db: Database) => Promise<unknown>,
    ) => work(database),
    authenticate: async () => actor,
    authorise: () => {},
  } as unknown as AccountControl;
  const profiles = new CentreProfileControl(
    accounts,
    {} as CentreRegistrationControl,
  );
  return { accounts, profiles, calls };
}
it("direct centre control calls reject monthly pricing after approval/ownership checks and before writes", async () => {
  const { profiles, calls } = fixture();
  await assert.rejects(
    profiles.updatePublishedProfile(actor, id, profileData.parse(legacy)),
    /Monthly pricing/,
  );
  await assert.rejects(
    profiles.updatePublishedProfile(
      actor,
      id,
      profileData.parse({ ...hourly, feePerMonth: 200 }),
    ),
    /Monthly pricing/,
  );
  await assert.rejects(
    profiles.saveLessonDraft(actor, id, { feePerMonth: 200 }),
  );
  assert.ok(calls.length > 0);
  assert.ok(calls.every((sql) => sql.startsWith("SELECT")));
});
it("immediately updates only approved-owner contact details and preserves reviewed data, lessons and visibility", async () => {
  const writes: { sql: string; values?: unknown[] }[] = [];
  const database = {
    rows: async <T>(sql: string, values?: unknown[]) => {
      if (sql.includes("WHERE centre_id<>$1")) return [] as T[];
      if (sql.startsWith("UPDATE tuition_centres SET")) {
        writes.push(
          values === undefined ? { sql } : { sql, values },
        );        
        return [] as T[];
      }
      return [centre] as T[];
    },
  } as unknown as Database;
  const accounts = {
    transaction: async (
      _actor: ActorContext,
      _role: string,
      work: (db: Database) => Promise<unknown>,
    ) => work(database),
    authorise: () => {},
  } as unknown as AccountControl;
  const profiles = new CentreProfileControl(
    accounts,
    {} as CentreRegistrationControl,
  );
  const edit = {
    contactEmail: "updated@example.invalid",
    phoneNumber: "61234568",
    description: "Updated description",
    openingHours: { notes: "Weekdays 2–9 pm" },
  };
  await profiles.updateCentreDetails(actor, id, centreContactEditData.parse(edit));
  assert.equal(writes.length, 1);
  assert.match(
    writes[0]!.sql,
    /SET contact_email=\$2,phone_number=\$3,description=\$4,opening_hours=\$5/,
  );
  assert.doesNotMatch(
    writes[0]!.sql,
    /name\s*=|address\s*=|postal_code|latitude|longitude|region|is_public|offerings|sessions|business_identifier|authority/,
  );
  assert.deepEqual(writes[0]!.values, [
    id,
    edit.contactEmail,
    edit.phoneNumber,
    edit.description,
    JSON.stringify(edit.openingHours),
  ]);
  assert.equal(centreContactEditData.safeParse({ ...edit, name: "Tamper" }).success, false);
});
it("HTTP publication and lesson drafts reject monthly bypasses; unauthenticated writes stay forbidden", async () => {
  const { accounts, profiles } = fixture();
  let published = 0;
  profiles.updatePublishedProfile = async (_actor, _id, value) => {
    published++;
    return value as never;
  };
  const app = express();
  app.use(express.json());
  app.use(
    "/workspace",
    new CentreWorkspaceBoundary(
      accounts,
      {} as CentreRegistrationControl,
      profiles,
    ).register(),
  );
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    const send = (path: string, body: unknown, auth = true) =>
      fetch(`http://127.0.0.1:${address.port}/workspace/${id}/${path}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(auth ? { Authorization: "Bearer synthetic" } : {}),
        },
        body: JSON.stringify(body),
      });
    assert.equal((await send("profile", legacy)).status, 400);
    assert.equal(
      (await send("profile", { ...hourly, feePerMonth: 200 })).status,
      400,
    );
    assert.equal(
      (await send("lessons/draft", { feePerMonth: 200 })).status,
      400,
    );
    assert.equal(published, 0);
    assert.equal((await send("profile", hourly, false)).status, 401);
    assert.equal((await send("profile", hourly)).status, 200);
    assert.equal(published, 1);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
it("rejects secondary-only subjects on primary-level listings when publishing, but still reads older ones", () => {
  const chemistry = {
    ...hourly,
    offerings: [{ ...hourly.offerings[0]!, subject: "CHEMISTRY" }],
    sessions: [{ ...hourly.sessions[0]!, subject: "CHEMISTRY" }],
  };
  const result = hourlyPublicationData.safeParse(chemistry);
  assert.equal(result.success, false);
  assert.deepEqual(
    result.error!.issues.map((issue) => issue.path.join(".")).sort(),
    ["offerings.0.subject", "sessions.0.subject"],
  );
  assert.match(result.error!.issues[0]!.message, /Primary levels only take/);
  // Historical reads are unaffected.
  assert.equal(profileData.safeParse(chemistry).success, true);
  // Secondary levels may offer it.
  assert.equal(
    hourlyPublicationData.safeParse({
      ...chemistry,
      offerings: [{ ...chemistry.offerings[0]!, level: "S3" }],
      sessions: [{ ...chemistry.sessions[0]!, level: "S3" }],
    }).success,
    true,
  );
});
