import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DiscoveryControl } from "../src/controls/DiscoveryControl.js";
import { searchFilter } from "../src/domain/validation.js";
import type { TuitionCentre } from "../src/domain/types.js";
import type { CentreRepository } from "../src/repositories/CentreRepository.js";
import type { MapsGateway } from "../src/gateways/OneMapGateway.js";
import { centreFixture } from "./fixtures.js";

const query = (values: Record<string, unknown> = {}) => searchFilter.parse(values);
const far = () =>
  centreFixture({ name: "East centre", longitude: "103.95", region: "EAST" });

function fixture(centres: TuitionCentre[], maps?: MapsGateway) {
  return new DiscoveryControl(
    { publicCentres: async () => centres } as unknown as CentreRepository,
    maps,
  );
}

describe("database-only public centre discovery", () => {
  it("includes local centres inside the radius and excludes those outside", async () => {
    const delta = (km: number) => ((km / 6371) * 180) / Math.PI;
    const control = fixture([
      centreFixture({ latitude: String(1.3521 + delta(4.999)) }),
      centreFixture({ latitude: String(1.3521 + delta(5.001)) }),
    ]);
    const result = await control.searchPublicCentres(query());
    assert.equal(result.centres.length, 1);
    assert.equal("livePlaces" in result, false);
    assert.equal("providerState" in result, false);
  });

  it("resolves an explicit location with OneMap", async () => {
    let seen = "";
    const control = fixture([centreFixture()], {
      search: async (q) => {
        seen = q;
        return [{ latitude: 1.3521, longitude: 103.8198, address: "OneMap", postalCode: null }];
      },
      planningRegion: async () => ({
        planningArea: "Synthetic",
        region: "CENTRAL",
        source: "OneMap / URA",
      }),
    });
    const result = await control.searchPublicCentres(query({ location: "123456" }));
    assert.equal(seen, "123456");
    assert.equal(result.centres.length, 1);
  });

  it("uses whole-region scope and combines local academic/fee filters", async () => {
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
    const control = fixture([priced], {
      search: async () => { throw new Error("Region searches must not geocode an ignored location"); },
      planningRegion: async (p) => ({
        planningArea: "Synthetic",
        region: p.longitude > 103.9 ? "EAST" : "CENTRAL",
        source: "OneMap / URA",
      }),
    });
    const region = await control.searchPublicCentres(
      query({ region: "EAST", radiusKm: 1, location: "ignored" }),
    );
    assert.equal(region.searchScope, "REGION");
    assert.equal(region.radiusKm, null);
    assert.equal(region.centres.length, 1);
    const filtered = await control.searchPublicCentres(
      query({
        region: "EAST",
        level: "P3",
        subject: "MATHEMATICS",
        maxFee: 80,
      }),
    );
    assert.equal(filtered.centres.length, 1);
  });

  it("honors radius validation and caps sorted local results", async () => {
    for (const radiusKm of [0, 21, 1.5, "NaN", "", Infinity])
      assert.equal(searchFilter.safeParse({ radiusKm }).success, false);
    assert.equal(query({ radiusKm: "20" }).radiusKm, 20);
    const control = fixture(
      Array.from({ length: 52 }, (_, i) =>
        centreFixture({
          name: String(51 - i).padStart(2, "0"),
          region: "EAST",
          longitude: "103.95",
        }),
      ),
    );
    const result = await control.searchPublicCentres(query({ region: "EAST" }));
    assert.equal(result.centres.length, 50);
    assert.equal(result.truncated, true);
    assert.equal(result.centres[0]?.centre.name, "00");
  });
});
