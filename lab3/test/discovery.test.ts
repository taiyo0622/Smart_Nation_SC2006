import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DiscoveryControl } from "../src/controls/DiscoveryControl.js";
import { searchFilter } from "../src/domain/validation.js";
import type { PlacesSnapshot, TuitionCentre } from "../src/domain/types.js";
import type { CentreRepository } from "../src/repositories/CentreRepository.js";
import type { MapsGateway } from "../src/gateways/OneMapGateway.js";
import type { PlacesGateway } from "../src/gateways/ports.js";
import { GooglePlacesGateway } from "../src/gateways/GooglePlacesGateway.js";
import { centreFixture, TestPlacesGateway } from "./fixtures.js";

function fixture(
  centres: TuitionCentre[],
  live: PlacesSnapshot[] = [],
  maps?: MapsGateway,
) {
  const places: PlacesGateway = new TestPlacesGateway();
  const requests: unknown[][] = [];
  places.searchPlaces = async (...args: unknown[]) => {
    requests.push(args);
    return live;
  };
  return {
    requests,
    places,
    control: new DiscoveryControl(
      { publicCentres: async () => centres } as unknown as CentreRepository,
      places,
      maps,
    ),
  };
}
const query = (values: Record<string, unknown> = {}) =>
  searchFilter.parse(values);
const far = () =>
  centreFixture({ name: "East centre", longitude: "103.95", region: "EAST" });
const place = (longitude: number): PlacesSnapshot => ({
  placeId: String(longitude),
  name: "Live",
  address: null,
  coordinate: { latitude: 1.3521, longitude },
  postalCode: null,
  phone: null,
  openingHours: null,
  rating: null,
  reviewCount: null,
  source: "Synthetic",
  retrievedAt: new Date().toISOString(),
  attributions: [],
});

describe("Public discovery search scope", () => {
  it("includes points just inside the radius and excludes points just outside", async () => {
    const delta = (km: number) => ((km / 6371) * 180) / Math.PI;
    const f = fixture([
      centreFixture({ latitude: String(1.3521 + delta(4.999)) }),
      centreFixture({ latitude: String(1.3521 + delta(5.001)) }),
    ]);
    assert.equal(
      (await f.control.searchPublicCentres(query())).centres.length,
      1,
    );
  });
  it("passes the chosen kilometre radius to the existing Places adapter in metres", async () => {
    const originalFetch = globalThis.fetch;
    let body: { locationBias?: { circle: { radius: number } } } = {};
    globalThis.fetch = async (_url, options) => {
      body = JSON.parse(String(options?.body));
      return Response.json({ places: [] });
    };
    try {
      await new GooglePlacesGateway("synthetic-test-key").searchPlaces(
        { latitude: 1.35, longitude: 103.8 },
        undefined,
        12,
      );
      assert.equal(body.locationBias?.circle.radius, 12000);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
  it("validates radius integers and preserves omitted/default compatibility", () => {
    for (const radiusKm of [0, 21, 1.5, "NaN", "", Infinity])
      assert.equal(searchFilter.safeParse({ radiusKm }).success, false);
    assert.equal(query({ radiusKm: "20" }).radiusKm, 20);
    assert.equal(query().radiusKm, undefined);
  });
  it("applies selected/default radius to both local and live records and provider bias", async () => {
    const f = fixture([centreFixture(), far()], [place(103.96), place(104.1)]);
    const small = await f.control.searchPublicCentres(query());
    assert.equal(small.radiusKm, 5);
    assert.equal(small.centres.length, 1);
    assert.equal(small.livePlaces.length, 0);
    const wide = await f.control.searchPublicCentres(query({ radiusKm: 20 }));
    assert.equal(wide.centres.length, 2);
    assert.equal(wide.livePlaces.length, 1);
    assert.equal(f.requests.at(-1)?.[2], 20);
  });
  it("includes the entire region beyond the circle and ignores unrelated address lookup", async () => {
    const f = fixture([centreFixture(), far()], [], {
      search: async () => {
        throw new Error("Do not locate a region search");
      },
      planningRegion: async (p) => ({
        planningArea: "Synthetic",
        region: p.longitude > 103.9 ? "EAST" : "CENTRAL",
        source: "OneMap / URA",
      }),
    });
    const result = await f.control.searchPublicCentres(
      query({ region: "EAST", radiusKm: 1, location: "Unfinished query" }),
    );
    assert.equal(result.centres.length, 1);
    assert.equal(result.centres[0]?.centre.name, "East centre");
    assert.ok(result.centres[0]!.distanceKm > 5);
    assert.equal(result.searchScope, "REGION");
    assert.equal(result.radiusKm, null);
    assert.equal(result.providerState, "NOT_REQUESTED");
    assert.equal(f.requests.length, 0);
  });
  it("combines region/year/subject/fee on the same offering and excludes unknown region", async () => {
    const priced = far();
    priced.levels_offered = ["P3", "P4"];
    priced.subjects_offered = ["MATHEMATICS", "ENGLISH"];
    priced.offerings = [
      {
        level: "P3",
        subject: "MATHEMATICS",
        tutoringType: "GROUP",
        hourlyRate: 80,
      },
      {
        level: "P4",
        subject: "ENGLISH",
        tutoringType: "GROUP",
        hourlyRate: 10,
      },
    ];
    const f = fixture([
      priced,
      { ...priced, centre_id: "unknown", region: null },
    ]);
    assert.equal(
      (
        await f.control.searchPublicCentres(
          query({
            region: "EAST",
            level: "P3",
            subject: "MATHEMATICS",
            maxFee: 20,
          }),
        )
      ).centres.length,
      0,
    );
    assert.equal(
      (
        await f.control.searchPublicCentres(
          query({
            region: "EAST",
            level: "P3",
            subject: "MATHEMATICS",
            maxFee: 80,
          }),
        )
      ).centres.length,
      1,
    );
  });
  it("keeps local results when optional Places fails and excludes missing coordinates", async () => {
    const f = fixture([centreFixture(), centreFixture({ latitude: null })]);
    f.places.searchPlaces = async () => {
      throw new Error("Synthetic outage");
    };
    const result = await f.control.searchPublicCentres(query());
    assert.equal(result.centres.length, 1);
    assert.equal(result.providerState, "PLACES_UNAVAILABLE");
  });
  it("caps results honestly and orders a whole region alphabetically", async () => {
    const f = fixture(
      Array.from({ length: 52 }, (_, i) =>
        centreFixture({
          name: String(51 - i).padStart(2, "0"),
          region: "EAST",
          longitude: "103.95",
        }),
      ),
    );
    const result = await f.control.searchPublicCentres(
      query({ region: "EAST" }),
    );
    assert.equal(result.centres.length, 50);
    assert.equal(result.truncated, true);
    assert.equal(result.centres[0]?.centre.name, "00");
  });
});
