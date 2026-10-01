import assert from "node:assert/strict";
import { once } from "node:events";
import { describe, it } from "node:test";
import type { AddressInfo } from "node:net";
import {
  OneMapGateway,
  type MapsGateway,
} from "../src/gateways/OneMapGateway.js";
import {
  planningAreas,
  regionForPlanningArea,
} from "../src/domain/planningRegions.js";
import { preferenceData, searchFilter } from "../src/domain/validation.js";
import { AppError } from "../src/domain/errors.js";
import { Application } from "../src/Application.js";
import { createApp } from "../src/app.js";
import { publicAuthConfig } from "../src/config/publicConfig.js";
import {
  centreFixture,
  contextFixture,
  TestPlacesGateway,
  TestRoutingGateway,
} from "./fixtures.js";
import type { Database } from "../src/repositories/Database.js";

describe("Official planning regions", () => {
  it("maps all 55 areas uniquely and normalizes OneMap spelling", () => {
    const names = Object.values(planningAreas).flat();
    assert.equal(names.length, 55);
    assert.equal(new Set(names).size, 55);
    for (const [region, areas] of Object.entries(planningAreas))
      for (const area of areas)
        assert.equal(regionForPlanningArea(area), region);
    assert.equal(regionForPlanningArea("north eastern islands"), "NORTH_EAST");
    assert.equal(regionForPlanningArea(" queenstown "), "CENTRAL");
    assert.equal(regionForPlanningArea("SOUTH"), null);
    assert.equal(regionForPlanningArea("UNKNOWN"), null);
  });
  it("accepts North-East and rejects the unofficial South preference/filter", () => {
    const preference = {
      subject: "MATHEMATICS",
      budget: 450,
      preferredRegions: ["NORTH_EAST"],
      availabilitySlots: [
        { day: "TUESDAY", startTime: "16:00", endTime: "18:00" },
      ],
    };
    assert.equal(preferenceData.safeParse(preference).success, true);
    assert.equal(
      preferenceData.safeParse({ ...preference, preferredRegions: ["SOUTH"] })
        .success,
      false,
    );
    assert.equal(
      searchFilter.safeParse({ region: "NORTH_EAST" }).success,
      true,
    );
    assert.equal(searchFilter.safeParse({ region: "SOUTH" }).success, false);
  });
});

describe("OneMap adapter", () => {
  it("sends the token only to the fixed upstream host and caches stripped planning data", async () => {
    let calls = 0;
    const request: typeof fetch = async (input, init) => {
      calls++;
      const url = new URL(String(input));
      assert.equal(url.origin, "https://www.onemap.gov.sg");
      assert.equal(url.pathname, "/api/public/popapi/getPlanningarea");
      assert.equal(url.searchParams.get("year"), "2019");
      assert.equal(url.searchParams.get("latitude"), "1.3");
      assert.equal(url.toString().includes("secret-test-token"), false);
      assert.equal(
        new Headers(init?.headers).get("Authorization"),
        "Bearer secret-test-token",
      );
      return Response.json([
        {
          pln_area_n: "QUEENSTOWN",
          geojson: "geometry is intentionally discarded",
        },
      ]);
    };
    const gateway = new OneMapGateway("Bearer secret-test-token", request);
    const point = { latitude: 1.3, longitude: 103.8 };
    const result = await gateway.planningRegion(point);
    assert.deepEqual(result, {
      planningArea: "QUEENSTOWN",
      region: "CENTRAL",
      source: "OneMap / URA",
    });
    assert.deepEqual(await gateway.planningRegion(point), result);
    assert.equal(calls, 1);
    assert.equal(JSON.stringify(result).includes("geometry"), false);
  });
  it("normalizes address candidates and excludes non-Singapore coordinates", async () => {
    const gateway = new OneMapGateway("test-token", async (input) => {
      const url = new URL(String(input));
      assert.equal(url.searchParams.get("searchVal"), "310008");
      assert.equal(url.searchParams.get("returnGeom"), "Y");
      return Response.json({
        results: [
          {
            ADDRESS: "PUBLIC TEST ADDRESS",
            POSTAL: "310008",
            LATITUDE: "1.33",
            LONGITUDE: "103.85",
            X: "discard",
          },
          { ADDRESS: "OUTSIDE SINGAPORE", LATITUDE: "0", LONGITUDE: "0" },
        ],
      });
    });
    assert.deepEqual(await gateway.search("310008"), [
      {
        address: "PUBLIC TEST ADDRESS",
        postalCode: "310008",
        latitude: 1.33,
        longitude: 103.85,
      },
    ]);
  });
  it("returns safe errors for missing/expired tokens, malformed data and network outages", async () => {
    for (const [gateway, code] of [
      [
        new OneMapGateway("", async () => {
          throw new Error("must not call");
        }),
        "ONEMAP_NOT_CONFIGURED",
      ],
      [
        new OneMapGateway(
          "secret",
          async () =>
            new Response("secret upstream diagnostics", { status: 401 }),
        ),
        "ONEMAP_TOKEN_REJECTED",
      ],
      [
        new OneMapGateway("secret", async () => Response.json({ wrong: true })),
        "ONEMAP_INVALID_RESPONSE",
      ],
      [
        new OneMapGateway("secret", async () => {
          throw new Error("secret network diagnostics");
        }),
        "ONEMAP_UNAVAILABLE",
      ],
    ] as const) {
      await assert.rejects(
        () => gateway.search("310008"),
        (error) =>
          error instanceof AppError &&
          error.code === code &&
          !error.message.includes("secret"),
      );
    }
    assert.deepEqual(
      await new OneMapGateway("test", async () =>
        Response.json([]),
      ).planningRegion({ latitude: 1.3, longitude: 103.8 }),
      { planningArea: null, region: null, source: "OneMap / URA" },
    );
  });
});

describe("Boundary-derived matching", () => {
  const database: Database = {
    rows: async () => {
      throw new Error("Unexpected database access");
    },
    transaction: async () => {
      throw new Error("Unexpected database access");
    },
  };
  const maps: MapsGateway = {
    search: async () => [],
    planningRegion: async () => ({
      planningArea: "HOUGANG",
      region: "NORTH_EAST",
      source: "OneMap / URA",
    }),
  };
  it("uses the official region rather than a manually supplied centre label", async () => {
    const app = new Application({
      database,
      places: new TestPlacesGateway(),
      routing: new TestRoutingGateway(),
      maps,
    });
    const context = contextFixture();
    context.preferences.preferred_regions = ["NORTH_EAST"];
    const result = await app.matching.evaluateCandidate(
      context,
      centreFixture({ region: "WEST" }),
      null,
    );
    assert.equal(result.centre.region, "NORTH_EAST");
    assert.equal(result.matches, true);
  });
  it("does not trust the stored label when boundary lookup is unavailable", async () => {
    const app = new Application({
      database,
      places: new TestPlacesGateway(),
      routing: new TestRoutingGateway(),
      maps: {
        ...maps,
        planningRegion: async () => {
          throw new Error("offline");
        },
      },
    });
    const result = await app.matching.evaluateCandidate(
      contextFixture(),
      centreFixture({ region: "CENTRAL" }),
      null,
    );
    assert.equal(result.matches, false);
    assert.equal(result.centre.region, null);
    assert.match(result.failure?.message ?? "", /region is unavailable/);
  });
  it("validates proxy input and returns names/regions without geometry", async () => {
    const app = createApp({ database, places: new TestPlacesGateway(), maps });
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      assert.equal((await fetch(`${base}/api/maps/search?q=x`)).status, 400);
      assert.equal(
        (await fetch(`${base}/api/maps/region?latitude=0&longitude=0`)).status,
        400,
      );
      assert.equal(
        (
          await fetch(
            `${base}/api/maps/region?latitude=1.3&longitude=103.8&token=bad`,
          )
        ).status,
        400,
      );
      assert.deepEqual(
        await (
          await fetch(`${base}/api/maps/region?latitude=1.3&longitude=103.8`)
        ).json(),
        {
          planningArea: "HOUGANG",
          region: "NORTH_EAST",
          source: "OneMap / URA",
        },
      );
    } finally {
      server.close();
      await once(server, "close");
    }
  });
});

describe("Public Auth configuration", () => {
  it("never publishes an accidentally configured service-role/secret key", () => {
    const previous = {
      url: process.env.SUPABASE_URL,
      key: process.env.SUPABASE_PUBLISHABLE_KEY,
      anon: process.env.SUPABASE_ANON_KEY,
    };
    try {
      process.env.SUPABASE_URL = "https://example.supabase.co";
      for (const key of [
        "sb_secret_test",
        `header.${Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url")}.signature`,
      ]) {
        process.env.SUPABASE_PUBLISHABLE_KEY = key;
        assert.deepEqual(publicAuthConfig(), {
          supabaseUrl: "",
          supabasePublishableKey: "",
        });
      }
      process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
      assert.equal(
        publicAuthConfig().supabasePublishableKey,
        "sb_publishable_test",
      );
    } finally {
      for (const [key, value] of Object.entries({
        SUPABASE_URL: previous.url,
        SUPABASE_PUBLISHABLE_KEY: previous.key,
        SUPABASE_ANON_KEY: previous.anon,
      })) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
