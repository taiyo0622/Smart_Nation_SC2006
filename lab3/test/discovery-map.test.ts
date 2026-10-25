import { once } from "node:events";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DiscoveryControl } from "../src/controls/DiscoveryControl.js";
import { CentreRepository } from "../src/repositories/CentreRepository.js";
import type { Database } from "../src/repositories/Database.js";
import { mapSearchFilter } from "../src/domain/validation.js";
import {
  regionAt,
  clusterMapCentres,
  type MapCentre,
} from "../src/domain/mapClusters.js";
import type { RegionBoundaryCollection } from "../src/domain/regionBoundaries.js";
import type { MapsGateway } from "../src/gateways/OneMapGateway.js";
import { centreFixture, TestPlacesGateway } from "./fixtures.js";
const polygon: RegionBoundaryCollection = {
  type: "FeatureCollection",
  source: "OneMap / URA",
  year: 2019,
  features: [
    {
      type: "Feature",
      properties: { region: "CENTRAL", planningAreas: [] },
      geometry: {
        type: "MultiPolygon",
        coordinates: [
          [
            [
              [103.7, 1.2],
              [104, 1.2],
              [104, 1.48],
              [103.7, 1.48],
              [103.7, 1.2],
            ],
            [
              [103.9, 1.3],
              [103.91, 1.3],
              [103.91, 1.31],
              [103.9, 1.31],
              [103.9, 1.3],
            ],
          ],
        ],
      },
    },
  ],
};
function fixture(count = 125, maps?: MapsGateway) {
  const centres = Array.from({ length: count }, (_, i) =>
    centreFixture({
      centre_id: `id-${String(i).padStart(4, "0")}`,
      name: `Centre ${String(i).padStart(4, "0")}`,
      region: "CENTRAL",
      latitude: "1.3521",
      longitude: "103.8198",
      postal_code: "123456",
    }),
  );
  const places = new TestPlacesGateway();
  let providerCalls = 0;
  places.searchPlaces = async () => {
    providerCalls++;
    throw new Error("Must not call Places");
  };
  const control = new DiscoveryControl(
    { publicMapCentres: async () => centres } as unknown as CentreRepository,
    places,
    maps,
  );
  return { centres, control, providerCalls: () => providerCalls };
}
const query = (v: Record<string, unknown> = {}) =>
  mapSearchFilter.parse({ radiusKm: 20, ...v });
describe("Database-centre map aggregation", () => {
  it("counts beyond the old cap without member identities or private fields", async () => {
    const f = fixture();
    const result = await f.control.searchMap(query());
    assert.equal(result.totalCount, 125);
    assert.equal(result.mapItems.length, 1);
    assert.equal(result.mapItems[0]!.kind, "cluster");
    assert.equal(result.visibleCount, 125);
    assert.equal(result.truncated, false);
    assert.equal(f.providerCalls(), 0);
    for (const field of ["owner_account_id", "sessions", "id-0001"])
      assert.ok(!JSON.stringify(result).includes(field));
  });
  it("pages dense groups without duplicates and retains full counts", async () => {
    const f = fixture(45);
    const overview = await f.control.searchMap(query({ zoom: 18 }));
    const group = overview.mapItems[0]!;
    const ids = new Set<string>();
    for (const offset of [0, 20, 40]) {
      const result = await f.control.searchMap(
        query({ zoom: 18, group: group.id, offset }),
      );
      assert.equal(result.groupCount, 45);
      assert.equal(result.hasMore, offset < 40);
      for (const item of result.mapItems) {
        assert.equal(item.kind, "centre");
        assert.ok(!ids.has(item.id));
        ids.add(item.id);
      }
      assert.equal(result.mapItems.length, offset === 40 ? 5 : 20);
    }
    assert.equal(ids.size, 45);
  });
  it("matches centre names, addresses and postal codes before grouping without provider search", async () => {
    const f = fixture(3);
    f.centres[0]!.name = "River Learning";
    f.centres[1]!.address = "River Road";
    assert.equal(
      (await f.control.searchMap(query({ keyword: "River" }))).totalCount,
      2,
    );
    assert.equal(
      (await f.control.searchMap(query({ keyword: "123456" }))).totalCount,
      3,
    );
    assert.equal(
      (await f.control.searchMap(query({ keyword: "not present" }))).empty,
      true,
    );
    assert.equal(f.providerCalls(), 0);
  });
  it("preserves radius, whole-region and same-offering fee/academic constraints", async () => {
    const f = fixture(3);
    f.centres[0]!.longitude = "104.05";
    f.centres[1]!.offerings = [
      {
        level: "P3",
        subject: "MATHEMATICS",
        tutoringType: "GROUP",
        hourlyRate: 90,
      },
      {
        level: "P4",
        subject: "ENGLISH",
        tutoringType: "GROUP",
        hourlyRate: 10,
      },
    ];
    f.centres[2]!.offerings = [
      {
        level: "P3",
        subject: "MATHEMATICS",
        tutoringType: "GROUP",
        hourlyRate: 40,
      },
    ];
    f.centres[1]!.levels_offered = ["P3", "P4"];
    f.centres[1]!.subjects_offered = ["MATHEMATICS", "ENGLISH"];
    assert.equal(
      (await f.control.searchMap(query({ radiusKm: 1 }))).totalCount,
      2,
    );
    assert.equal(
      (await f.control.searchMap(query({ radiusKm: 1, region: "CENTRAL" })))
        .totalCount,
      3,
    );
    assert.equal(
      (
        await f.control.searchMap(
          query({ level: "P3", subject: "MATHEMATICS", maxFee: 50 }),
        )
      ).totalCount,
      1,
    );
  });
  it("limits viewport representation without changing scope count", async () => {
    const r = await fixture().control.searchMap(
      query({ west: 104.1, east: 104.2, south: 1.2, north: 1.3 }),
    );
    assert.equal(r.totalCount, 125);
    assert.equal(r.visibleCount, 0);
    assert.deepEqual(r.mapItems, []);
    assert.equal(r.empty, false);
  });
  it("classifies cached geometry locally, respecting holes and polygon edges", async () => {
    let reads = 0;
    const f = fixture(75, {
      regionBoundaries: async () => {
        reads++;
        return polygon;
      },
      planningRegion: async () => {
        throw new Error("Must not use per-point API");
      },
    } as unknown as MapsGateway);
    const r = await f.control.searchMap(query());
    assert.equal(reads, 1);
    assert.equal(r.totalCount, 75);
    assert.equal(r.regionProviderState, "AVAILABLE");
    assert.equal(
      regionAt({ latitude: 1.305, longitude: 103.905 }, polygon),
      null,
    );
    assert.equal(
      regionAt({ latitude: 1.2, longitude: 103.7 }, polygon),
      "CENTRAL",
    );
  });
  it("keeps unfiltered centres on boundary failure while excluding unverifiable regional matches", async () => {
    const f = fixture(3, {
      regionBoundaries: async () => {
        throw new Error("offline");
      },
    } as unknown as MapsGateway);
    const r = await f.control.searchMap(query());
    assert.equal(r.totalCount, 3);
    assert.equal(r.regionProviderState, "UNAVAILABLE");
    assert.equal(
      (await f.control.searchMap(query({ region: "CENTRAL" }))).totalCount,
      0,
    );
  });
  it("groups stably across input ordering and separates distant members at street zoom", () => {
    const members: MapCentre[] = Array.from({ length: 4 }, (_, i) => ({
      kind: "centre",
      id: String(i),
      name: String(i),
      address: "a",
      coordinate: { latitude: 1.3 + i * 0.01, longitude: 103.8 },
      distanceKm: 1,
      region: "CENTRAL",
    }));
    const groups = clusterMapCentres(members, 9);
    assert.equal(groups.length, 1);
    assert.deepEqual(clusterMapCentres([...members].reverse(), 9), groups);
    assert.equal(clusterMapCentres(members, 18).length, 4);
  });
  it("rejects malformed bounds/zoom/paging, address lookup and unknown fields", () => {
    for (const bad of [
      { zoom: 19 },
      { zoom: 9.5 },
      { offset: -1 },
      { offset: 1.2 },
      { west: 104 },
      { west: 104, east: 103, south: 1.2, north: 1.4 },
      { location: "address" },
      { extra: "x" },
    ])
      assert.equal(mapSearchFilter.safeParse(bad).success, false);
  });
  it("reports expired groups rather than returning unrelated records", async () => {
    await assert.rejects(
      fixture(3).control.searchMap(query({ group: "unknown" })),
      /group has changed/,
    );
  });
  it("uses a public repository read without collecting lesson Sessions", async () => {
    let sql = "";
    const repo = new CentreRepository({
      rows: async (q: string) => {
        sql = q;
        return [];
      },
    } as unknown as Database);
    await repo.publicMapCentres();
    assert.match(sql, /WHERE c\.is_public/);
    assert.doesNotMatch(sql, /FROM sessions/);
  });
});

it("coarsens oversized viewports without dropping eligible records", async () => {
  const centres = Array.from({ length: 700 }, (_, i) =>
    centreFixture({
      centre_id: String(i),
      latitude: String(1.25 + Math.floor(i / 35) * 0.008),
      longitude: String(103.7 + (i % 35) * 0.008),
      region: "CENTRAL",
    }),
  );
  const control = new DiscoveryControl(
    { publicMapCentres: async () => centres } as unknown as CentreRepository,
    new TestPlacesGateway(),
  );
  const result = await control.searchMap(
    query({ zoom: 18, region: "CENTRAL" }),
  );
  assert.equal(result.totalCount, 700);
  assert.ok(result.mapItems.length <= 200);
  assert.equal(
    result.mapItems.reduce(
      (sum, item) => sum + (item.kind === "cluster" ? item.count : 1),
      0,
    ),
    700,
  );
});

it("serves the map route before centre-ID parsing and validates public map requests", async () => {
  const { default: express } = await import("express");
  const { DiscoveryBoundary } =
    await import("../src/boundaries/DiscoveryBoundary.js");
  const { errorHandler } = await import("../src/boundaries/middleware.js");
  const app = express(),
    f = fixture(45);
  app.use("/api/centres", new DiscoveryBoundary(f.control).register());
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const base = `http://127.0.0.1:${(server.address() as import("node:net").AddressInfo).port}/api/centres/map`;
    const response = await fetch(`${base}?zoom=18&radiusKm=20`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.totalCount, 45);
    assert.equal((await fetch(`${base}?location=address`)).status, 400);
    assert.equal((await fetch(`${base}?west=104`)).status, 400);
    const group = encodeURIComponent(body.mapItems[0].id);
    assert.equal(
      (await fetch(`${base}?zoom=18&group=${group}&offset=60`)).status,
      409,
    );
    const page = await fetch(`${base}?zoom=18&group=${group}&offset=20`);
    assert.equal(page.status, 200);
    assert.equal((await page.json()).mapItems.length, 20);
  } finally {
    server.close();
    await once(server, "close");
  }
});

it("separates representative Toa Payoh and Tiong Bahru locations even with only two centres", async () => {
  const candidates = [
    centreFixture({
      centre_id: "sample-toa-payoh",
      name: "Toa Payoh sample",
      latitude: "1.3345",
      longitude: "103.849",
      region: "CENTRAL",
    }),
    centreFixture({
      centre_id: "sample-tiong-bahru",
      name: "Tiong Bahru sample",
      latitude: "1.286",
      longitude: "103.827",
      region: "CENTRAL",
    }),
  ];
  const control = new DiscoveryControl(
    { publicMapCentres: async () => candidates } as unknown as CentreRepository,
    new TestPlacesGateway(),
  );
  const overview = await control.searchMap(query({ zoom: 9 }));
  assert.equal(overview.mapItems.length, 1);
  assert.equal(overview.totalCount, 2);
  for (const zoom of [12, 14]) {
    const local = await control.searchMap(query({ zoom }));
    assert.equal(local.mapItems.length, 2);
    assert.ok(local.mapItems.every((item) => item.kind === "centre"));
    assert.equal(local.totalCount, 2);
  }
});
