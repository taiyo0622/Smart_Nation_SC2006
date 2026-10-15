import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  profileData,
  draftData,
  preferenceData,
  centreDetailsData,
  centreDetailsDraftData,
  lessonDraftData,
} from "../src/domain/validation.js";
import { CentreLocationControl } from "../src/controls/CentreLocationControl.js";
import { lowestHourlyRate, sessionOffering } from "../src/domain/pricing.js";
import {
  centreFixture,
  contextFixture,
  TestPlacesGateway,
  TestRoutingGateway,
} from "./fixtures.js";
import { Application } from "../src/Application.js";
import { AppError } from "../src/domain/errors.js";
import type { Database } from "../src/repositories/Database.js";
import type { MapsGateway } from "../src/gateways/OneMapGateway.js";

const offerings = [
  {
    subject: "MATHEMATICS" as const,
    level: "P3" as const,
    tutoringType: "GROUP" as const,
    hourlyRate: 35.5,
    feeComments: "Minimum 2 hours per lesson; 8 hours per month",
  },
  {
    subject: "MATHEMATICS" as const,
    level: "P3" as const,
    tutoringType: "INDIVIDUAL" as const,
    hourlyRate: 95,
  },
];
const sessions = offerings.map((o) => ({
  subject: o.subject,
  level: o.level,
  tutoringType: o.tutoringType,
  day: "MONDAY" as const,
  startTime: "16:00",
  endTime: "17:00",
}));
const profile = {
  name: "Hourly test centre",
  businessIdentifier: "TEST",
  address: "TEST ADDRESS",
  postalCode: "310008",
  latitude: 1.33,
  longitude: 103.85,
  contactEmail: "test@example.invalid",
  phoneNumber: "61234567",
  region: "CENTRAL" as const,
  offerings,
  sessions,
};
const centre = () =>
  centreFixture({
    offerings,
    fee_per_month: null,
    sessions: sessions.map((s, i) => ({
      session_id: `hourly-${i}`,
      centre_id: "test-centre",
      day: s.day,
      start_time: s.startTime,
      end_time: s.endTime,
      subject: s.subject,
      level: s.level,
      tutoring_type: s.tutoringType,
    })),
  });
const database: Database = {
  rows: async () => {
    throw new Error("No database expected");
  },
  transaction: async () => {
    throw new Error("No transaction expected");
  },
};
const app = new Application({
  database,
  places: new TestPlacesGateway(),
  routing: new TestRoutingGateway(),
});
describe("Subject-level hourly offerings", () => {
  it("validates details-only registration while keeping complete lesson-publication rules", () => {
    const detailsOnly = { ...profile, offerings: [], sessions: [] };
    assert.equal(centreDetailsData.safeParse(detailsOnly).success, true);
    assert.equal(profileData.safeParse(detailsOnly).success, false);
    assert.equal(
      centreDetailsData.safeParse({ name: "Incomplete" }).success,
      false,
    );
    assert.equal(draftData.safeParse({ name: "Incomplete" }).success, true);
    assert.equal(
      centreDetailsData.safeParse({ ...detailsOnly, contactEmail: "bad" })
        .success,
      false,
    );
    assert.equal(
      centreDetailsData.safeParse({ ...detailsOnly, latitude: undefined })
        .success,
      false,
    );
  });
  it("keeps new identity writes strict while projecting legacy full snapshots without modifying them", () => {
    const legacy = structuredClone(profile);
    const identity = centreDetailsData.parse(legacy);
    assert.equal(Object.hasOwn(identity, "offerings"), false);
    assert.equal(Object.hasOwn(identity, "sessions"), false);
    assert.deepEqual(legacy, profile);
    assert.equal(
      centreDetailsDraftData.safeParse({ name: "Partial" }).success,
      true,
    );
    assert.equal(
      centreDetailsDraftData.safeParse({ name: "Partial", offerings: [] })
        .success,
      false,
    );
    assert.equal(
      centreDetailsDraftData.safeParse({ name: "Partial", approved: true })
        .success,
      false,
    );
    assert.equal(
      lessonDraftData.safeParse({ offerings: [], sessions: [] }).success,
      true,
    );
    assert.equal(
      lessonDraftData.safeParse({
        offerings: [],
        name: "Bypass identity review",
      }).success,
      false,
    );
  });
  it("supports years directly and strips obsolete exam metadata without enforcing a pathway", () => {
    assert.equal(profileData.safeParse(profile).success, true);
    const jc = {
      ...profile,
      offerings: offerings.map((o) => ({
        ...o,
        level: "JC1",
      })),
      sessions: sessions.map((s) => ({ ...s, level: "JC1" })),
    };
    const parsed = profileData.parse(jc);
    assert.deepEqual(parsed.levelsOffered, ["JC1"]);
    assert.equal(Object.hasOwn(parsed.offerings![0]!, "exam"), false);
    const legacy = {
      ...jc,
      offerings: jc.offerings.map((o) => ({ ...o, exam: "PSLE" })),
    };
    const original = structuredClone(legacy);
    assert.equal(
      Object.hasOwn(profileData.parse(legacy).offerings![0]!, "exam"),
      false,
    );
    assert.equal(
      Object.hasOwn(draftData.parse(legacy).offerings![0]!, "exam"),
      false,
    );
    assert.deepEqual(
      legacy,
      original,
      "Parsing must not rewrite a historical submission",
    );
    assert.equal(
      profileData.safeParse({
        ...profile,
        offerings: offerings.map((o) => ({ ...o, exam: "PSLE" })),
      }).success,
      true,
    );
    assert.equal(
      profileData.safeParse({
        ...profile,
        offerings: offerings.map((o) => ({
          ...o,
          exam: "O_LEVEL",
          approved: true,
        })),
      }).success,
      false,
    );
    for (const level of ["P6", "S1", "S4", "S5", "JC2"]) {
      assert.equal(
        profileData.safeParse({
          ...profile,
          offerings: offerings.map((o) => ({ ...o, level })),
          sessions: sessions.map((s) => ({ ...s, level })),
        }).success,
        true,
      );
    }
  });
  it("derives academic sets from prices and validates linked format-specific lessons", () => {
    const parsed = profileData.parse(profile);
    assert.deepEqual(parsed.levelsOffered, ["P3"]);
    assert.deepEqual(parsed.subjectsOffered, ["MATHEMATICS"]);
    assert.equal(
      profileData.safeParse({ ...profile, sessions: sessions.slice(0, 1) })
        .success,
      false,
    );
    assert.equal(
      profileData.safeParse({
        ...profile,
        sessions: [{ ...sessions[0], tutoringType: undefined }],
      }).success,
      false,
    );
  });
  it("accepts incomplete private rates/times but rejects missing rates, duplicates, precision and invalid lesson times on publication", () => {
    assert.equal(
      draftData.safeParse({
        offerings: [{ ...offerings[0], hourlyRate: null }],
        sessions: [{ ...sessions[0], startTime: "", endTime: "" }],
      }).success,
      true,
    );
    for (const input of [
      { ...profile, offerings: [...offerings, offerings[0]] },
      {
        ...profile,
        offerings: [{ ...offerings[0], hourlyRate: null }, offerings[1]],
      },
      {
        ...profile,
        offerings: [{ ...offerings[0], hourlyRate: 35.555 }, offerings[1]],
      },
      {
        ...profile,
        sessions: [{ ...sessions[0], endTime: "15:00" }, sessions[1]],
      },
    ])
      assert.equal(profileData.safeParse(input).success, false);
  });
  it("uses only the same subject, level and format's rate; lowest discovery rates respect academic filters", () => {
    const c = centre();
    assert.equal(sessionOffering(c, c.sessions[0]!)?.hourlyRate, 35.5);
    assert.equal(lowestHourlyRate(c, { level: "P4" }), null);
    assert.equal(lowestHourlyRate(c), 35.5);
  });
  it("matches the affordable group lesson, reports its rate/notes, and makes no monthly conversion", async () => {
    const context = contextFixture();
    context.preferences.budget_unit = "HOURLY";
    context.preferences.budget = 50;
    const result = await app.matching.evaluateCandidate(
      context,
      centre(),
      null,
    );
    assert.equal(result.matches, true);
    assert.equal(result.session?.tutoring_type, "GROUP");
    assert.equal(result.fee, 35.5);
    assert.equal(result.feeUnit, "HOURLY");
    assert.equal(result.feeComments, offerings[0]!.feeComments);
    assert.equal(result.monthlyFee, null);
    context.preferences.budget_unit = "MONTHLY";
    const legacyBudget = await app.matching.evaluateCandidate(
      context,
      centre(),
      null,
    );
    assert.equal(legacyBudget.matches, false);
    assert.match(legacyBudget.failure!.message, /budget unit/);
  });
  it("does not borrow an affordable rate from a lesson outside availability", async () => {
    const context = contextFixture();
    context.preferences.budget_unit = "HOURLY";
    context.preferences.budget = 50;
    const c = centre();
    c.sessions[0]!.start_time = "08:00";
    c.sessions[0]!.end_time = "09:00";
    const result = await app.matching.evaluateCandidate(context, c, null);
    assert.equal(result.matches, false);
    assert.equal(result.failure?.category, "OVER_BUDGET");
  });
  it("validates hourly and legacy monthly budgets without relabelling old amounts", () => {
    const common = {
      subject: "MATHEMATICS",
      budget: 35,
      preferredRegions: ["CENTRAL"],
      availabilitySlots: [
        { day: "MONDAY", startTime: "16:00", endTime: "17:00" },
      ],
    };
    assert.equal(
      preferenceData.safeParse({ ...common, budgetUnit: "HOURLY" }).success,
      true,
    );
    assert.equal(preferenceData.safeParse(common).success, false);
    assert.equal(
      preferenceData.parse({ ...common, budget: 300 }).budgetUnit,
      "MONTHLY",
    );
  });
});
describe("OneMap centre address normalisation", () => {
  const maps: MapsGateway = {
    search: async () => [
      {
        address: "OFFICIAL TEST ADDRESS",
        postalCode: "310008",
        latitude: 1.33,
        longitude: 103.85,
      },
    ],
    planningRegion: async () => ({
      region: "NORTH_EAST",
      planningArea: "SERANGOON",
      source: "OneMap / URA",
    }),
  };
  it("normalises the selected address and overrides a user-supplied region", async () => {
    const result = await new CentreLocationControl(maps).resolve({
      ...profile,
      region: "WEST",
    });
    assert.equal(result.region, "NORTH_EAST");
    assert.equal(result.address, "OFFICIAL TEST ADDRESS");
  });
  it("rejects a forged coordinate and unresolved official region without inventing a fallback", async () => {
    await assert.rejects(
      new CentreLocationControl(maps).resolve({ ...profile, latitude: 1.4 }),
      (e: unknown) =>
        e instanceof AppError && e.code === "CENTRE_ADDRESS_UNRESOLVED",
    );
    await assert.rejects(
      new CentreLocationControl({
        ...maps,
        planningRegion: async () => ({
          region: null,
          planningArea: null,
          source: "OneMap / URA",
        }),
      }).resolve(profile),
      (e: unknown) =>
        e instanceof AppError && e.code === "CENTRE_REGION_UNAVAILABLE",
    );
  });
});
