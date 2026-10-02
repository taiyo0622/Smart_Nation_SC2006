import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import express from "express";
import { dissolveRegionBoundaries } from "../src/domain/regionBoundaries.js";
import { planningAreas } from "../src/domain/planningRegions.js";
import { OneMapGateway } from "../src/gateways/OneMapGateway.js";
import { MapController } from "../src/boundaries/MapController.js";
import { errorHandler } from "../src/boundaries/middleware.js";
import { AppError } from "../src/domain/errors.js";

/** Tiny synthetic rectangles test union behaviour; never displayed as real boundaries. */
function areas() {
  return Object.values(planningAreas).flatMap((names, regionIndex) =>
    names.map((name, index) => {
      const west = 103.6 + regionIndex * 0.1;
      const left = west + index * 0.002,
        right = west + (index + 1) * 0.002;
      return {
        pln_area_n: name,
        geojson: JSON.stringify({
          type: "Polygon",
          coordinates: [
            [
              [left, 1.3],
              [right, 1.3],
              [right, 1.31],
              [left, 1.31],
              [left, 1.3],
            ],
          ],
        }),
      };
    }),
  );
}

describe("Region boundary dissolution", () => {
  it("merges adjacent areas into five regional outlines without internal edges", () => {
    const result = dissolveRegionBoundaries({ SearchResults: areas() });
    assert.equal(result.year, 2019);
    assert.equal(result.features.length, 5);
    for (const feature of result.features) {
      assert.equal(feature.geometry.coordinates.length, 1);
      assert.equal(feature.geometry.coordinates[0]!.length, 1);
      assert.equal(feature.geometry.coordinates[0]![0]!.length, 5);
      assert.deepEqual(
        feature.properties.planningAreas,
        planningAreas[feature.properties.region],
      );
    }
  });
  it("preserves holes and disconnected offshore components", () => {
    const input = areas();
    const shape = JSON.parse(input[0]!.geojson);
    shape.coordinates.push([
      [103.6005, 1.302],
      [103.601, 1.302],
      [103.601, 1.303],
      [103.6005, 1.303],
      [103.6005, 1.302],
    ]);
    input[0]!.geojson = JSON.stringify({
      type: "MultiPolygon",
      coordinates: [
        shape.coordinates,
        [
          [
            [103.62, 1.35],
            [103.63, 1.35],
            [103.63, 1.36],
            [103.62, 1.36],
            [103.62, 1.35],
          ],
        ],
      ],
    });
    const north = dissolveRegionBoundaries(input).features[0]!;
    assert.equal(north.geometry.coordinates.length, 2);
    assert.ok(
      north.geometry.coordinates.some((polygon) => polygon.length === 2),
    );
  });
  it("rejects missing, duplicate, unknown and malformed geometry rather than showing partial regions", () => {
    const duplicate = areas();
    duplicate[1] = duplicate[0]!;
    const unknown = areas();
    unknown[0]!.pln_area_n = "UNKNOWN";
    const malformed = areas();
    malformed[0]!.geojson = "not-json";
    const outside = areas();
    outside[0]!.geojson = JSON.stringify({
      type: "Polygon",
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
        ],
      ],
    });
    for (const input of [
      areas().slice(1),
      duplicate,
      unknown,
      malformed,
      outside,
    ])
      assert.throws(
        () => dissolveRegionBoundaries(input),
        (error: unknown) =>
          error instanceof AppError &&
          error.code === "ONEMAP_INVALID_BOUNDARIES",
      );
  });
  it("shares the upstream job and caches dissolved results without exposing the token", async () => {
    let calls = 0;
    const gateway = new OneMapGateway(
      "synthetic-secret",
      async (input, options) => {
        calls++;
        assert.equal(
          String(input),
          "https://www.onemap.gov.sg/api/public/popapi/getAllPlanningarea?year=2019",
        );
        assert.equal(
          new Headers(options?.headers).get("Authorization"),
          "Bearer synthetic-secret",
        );
        return Response.json({ SearchResults: areas() });
      },
    );
    const [first, second] = await Promise.all([
      gateway.regionBoundaries(),
      gateway.regionBoundaries(),
    ]);
    assert.deepEqual(first, second);
    assert.deepEqual(await gateway.regionBoundaries(), first);
    assert.equal(calls, 1);
    assert.ok(!JSON.stringify(first).includes("synthetic-secret"));
  });
  it("does not cache upstream failures, allowing a later retry", async () => {
    let calls = 0;
    const gateway = new OneMapGateway("synthetic-secret", async () =>
      ++calls === 1
        ? new Response("private provider detail", { status: 503 })
        : Response.json(areas()),
    );
    await assert.rejects(
      gateway.regionBoundaries(),
      (error: unknown) =>
        error instanceof AppError &&
        error.code === "ONEMAP_UNAVAILABLE" &&
        !error.message.includes("private provider detail"),
    );
    assert.equal((await gateway.regionBoundaries()).features.length, 5);
    assert.equal(calls, 2);
  });
  it("serves public boundaries but rejects arbitrary upstream parameters", async () => {
    const gateway = new OneMapGateway("synthetic-secret", async () =>
      Response.json(areas()),
    );
    const app = express();
    app.use("/api/maps", new MapController(gateway).register());
    app.use(errorHandler);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const response = await fetch(`${base}/api/maps/boundaries`);
      assert.equal(response.status, 200);
      assert.equal((await response.json()).features.length, 5);
      assert.equal(
        (await fetch(`${base}/api/maps/boundaries?year=2025`)).status,
        400,
      );
    } finally {
      server.close();
      await once(server, "close");
    }
  });
});
