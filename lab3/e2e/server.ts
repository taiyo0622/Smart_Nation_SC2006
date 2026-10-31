import { readFile, readdir } from "node:fs/promises";
import express from "express";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import type { Database } from "../src/repositories/Database.js";
import type { Account, Row } from "../src/domain/types.js";
import type { IdentityGateway } from "../src/gateways/ports.js";
import type { MapsGateway } from "../src/gateways/OneMapGateway.js";
import { authOrigin, tokenFor, users, type TestRole } from "./identity.js";

// This entry point never loads .env or connects to the hosted database/providers.
process.env.DATABASE_URL = "";
process.env.NODE_ENV = "test";
process.env.SUPABASE_URL = authOrigin;
process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_synthetic_e2e_only";
const { createApp } = await import("../src/app.js");
const { AccountRepository } =
  await import("../src/repositories/AccountRepository.js");
const { AppError } = await import("../src/domain/errors.js");
const engine = new PGlite();
const migrations = new URL("../prisma/migrations/", import.meta.url);
for (const directory of (await readdir(migrations)).sort()) {
  if (/^\d/.test(directory))
    await engine.exec(
      await readFile(new URL(`${directory}/migration.sql`, migrations), "utf8"),
    );
}

class E2EDatabase implements Database {
  constructor(private readonly connection: PGlite | Transaction) {}
  async rows<T extends Row>(sql: string, values: unknown[] = []): Promise<T[]> {
    const parameters = values.map((value) =>
      Array.isArray(value)
        ? `{${value.map((item) => JSON.stringify(String(item))).join(",")}}`
        : value,
    );
    return (await this.connection.query<T>(sql, parameters)).rows;
  }
  async transaction<T>(work: (db: Database) => Promise<T>): Promise<T> {
    if (this.connection instanceof PGlite)
      return this.connection.transaction((tx) => work(new E2EDatabase(tx)));
    return work(this);
  }
}
const database = new E2EDatabase(engine);
const identity: IdentityGateway = {
  async authenticate(token) {
    let nonce: unknown;
    try {
      nonce = JSON.parse(
        Buffer.from(token.split(".")[1] ?? "", "base64url").toString(),
      ).nonce;
    } catch {
      /* Reject malformed synthetic tokens below. */
    }
    const role =
      typeof nonce === "string"
        ? (Object.keys(users) as TestRole[]).find(
            (key) => tokenFor(key, nonce as string) === token,
          )
        : undefined;
    if (!role)
      throw new AppError(401, "INVALID_TOKEN", "Unknown synthetic session");
    return {
      issuer: `${authOrigin}/auth/v1`,
      subject: users[role].id,
      email: users[role].email,
      emailVerified: true,
      issuedAt: new Date(),
      expiresAt: new Date(Date.now() + 3600000),
    };
  },
  async invite() {
    throw new AppError(
      503,
      "TEST_INVITATIONS_DISABLED",
      "Invitations are outside this browser suite",
    );
  },
  invitationConfigured: () => false,
  async terminateSession() {},
};
const maps: MapsGateway = {
  search: async () => [
    {
      address: "E2E public address",
      postalCode: "238801",
      latitude: 1.3521,
      longitude: 103.8198,
    },
  ],
  planningRegion: async () => ({
    region: "CENTRAL",
    planningArea: "BISHAN",
    source: "OneMap / URA",
  }),
};
const dependencies = {
  database,
  identity,
  maps,
  places: {
    searchPlaces: async () => [],
    getDetails: async () => {
      throw new AppError(
        503,
        "TEST_PROVIDER_UNAVAILABLE",
        "Synthetic provider unavailable",
      );
    },
    locate: async () => ({ latitude: 1.3521, longitude: 103.8198 }),
  },
  routing: {
    reportCapabilities: () => ({
      modes: ["PUBLIC_TRANSPORT", "CAR", "WALKING"],
      arrivalModes: ["PUBLIC_TRANSPORT"],
      configured: true,
    }),
    estimateJourney: async () => ({
      available: true,
      minutes: 20,
      reason: null,
      honoursArrival: true,
      transitVehicles: ["BUS"],
    }),
  },
};

async function reset() {
  const tables = (
    await engine.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname='public'",
    )
  ).rows;
  await engine.exec(
    `TRUNCATE ${tables.map((t) => `"${t.tablename.replaceAll('"', '""')}"`).join(",")} CASCADE`,
  );
  const accounts = {} as Record<TestRole, Account>;
  await database.transaction(async (db) => {
    for (const role of Object.keys(users) as TestRole[]) {
      const assertion = await identity.authenticate(tokenFor(role));
      accounts[role] = await new AccountRepository(db).insert(
        users[role].name,
        users[role].email,
        users[role].role,
        assertion,
      );
    }
  });
  const [parent] = await database.rows<{ parent_id: string }>(
    "SELECT parent_id FROM parents WHERE account_id=$1",
    [accounts.parent.account_id],
  );
  const [child] = await database.rows<{ child_id: string }>(
    "INSERT INTO child_profiles(parent_id,name,level,subjects) VALUES($1,'E2E Learner','P3','{MATHEMATICS}') RETURNING child_id",
    [parent!.parent_id],
  );
  const centres: string[] = [];
  const sessions: string[] = [];
  for (const [index, name] of [
    "E2E Learning Studio",
    "E2E Maths Academy",
  ].entries()) {
    const offering = [
      {
        subject: "MATHEMATICS",
        level: "P3",
        tutoringType: "GROUP",
        hourlyRate: 30 + index * 15,
      },
    ];
    const [centre] = await database.rows<{ centre_id: string }>(
      `INSERT INTO tuition_centres(owner_account_id,name,business_identifier,address,postal_code,latitude,longitude,contact_email,phone_number,region,levels_offered,subjects_offered,offerings,offering_source,is_public,published_at) VALUES($1,$2,$3,'E2E public address','238801',1.3521,103.8198,'centre@example.test','61234567','CENTRAL','{P3}','{MATHEMATICS}',$4::jsonb,'SYNTHETIC',true,now()) RETURNING centre_id`,
      [
        accounts.centre.account_id,
        name,
        `E2E-${index}`,
        JSON.stringify(offering),
      ],
    );
    centres.push(centre!.centre_id);
    const [registration] = await database.rows<{ registration_id: string }>(
      `INSERT INTO centre_registrations(centre_id,applicant_account_id,initiated_by_account_id,application_type,submitted_profile,representative_name,authority_evidence,status,version,decided_by_account_id,decided_at,decision_reason) VALUES($1,$2,$2,'NEW_CENTRE','{}','E2E Representative','Synthetic authority','APPROVED',1,$3,now(),'Synthetic approval') RETURNING registration_id`,
      [
        centre!.centre_id,
        accounts.centre.account_id,
        accounts.admin.account_id,
      ],
    );
    await database.rows(
      "UPDATE tuition_centres SET current_approved_registration_id=$2 WHERE centre_id=$1",
      [centre!.centre_id, registration!.registration_id],
    );
    const [session] = await database.rows<{ session_id: string }>(
      "INSERT INTO sessions(centre_id,day,start_time,end_time,subject,level,tutoring_type) VALUES($1,'MONDAY','15:00','16:00','MATHEMATICS','P3','GROUP') RETURNING session_id",
      [centre!.centre_id],
    );
    sessions.push(session!.session_id);
  }
  return {
    accounts,
    childId: child!.child_id,
    centreId: centres[0]!,
    centreIds: centres,
    sessionIds: sessions,
  };
}
let fixture = await reset();
let application = createApp(dependencies);
const harness = express();
// Reset endpoints exist only in this standalone loopback test server, never src/app.ts.
harness.post("/__e2e/reset", async (_req, res, next) => {
  try {
    fixture = await reset();
    application = createApp(dependencies);
    res.json(fixture);
  } catch (error) {
    next(error);
  }
});
harness.get("/__e2e/ready", (_req, res) => res.json({ mode: "isolated-e2e" }));
harness.use((req, res, next) => application(req, res, next));
const port = Number(process.env.E2E_PORT ?? 4179);
const server = harness.listen(port, "127.0.0.1", () =>
  console.log(`Isolated E2E application: http://127.0.0.1:${port}/app/`),
);
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    server.close(() => {
      void engine.close().then(() => process.exit(0));
    });
  });
