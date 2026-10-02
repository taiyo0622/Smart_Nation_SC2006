import polygonClipping from "polygon-clipping";
import { z } from "zod";
import { AppError } from "./errors.js";
import { regions } from "./types.js";
import { planningAreas, regionForPlanningArea } from "./planningRegions.js";

export interface RegionBoundaryCollection {
  type: "FeatureCollection";
  source: "OneMap / URA";
  year: 2019;
  features: {
    type: "Feature";
    properties: { region: (typeof regions)[number]; planningAreas: string[] };
    geometry: {
      type: "MultiPolygon";
      coordinates: polygonClipping.MultiPolygon;
    };
  }[];
}

// Bound upstream geometry before doing expensive union work. GeoJSON uses
// longitude first; closed rings preserve holes and offshore island components.
const position = z.tuple([
  z.number().min(103.5).max(104.6),
  z.number().min(1.1).max(1.55),
]);
const ring = z
  .array(position)
  .min(4)
  .max(50000)
  .refine(
    (points) =>
      points[0]![0] === points.at(-1)![0] &&
      points[0]![1] === points.at(-1)![1],
  );
const polygon = z.array(ring).min(1).max(1000);
const geometry = z.discriminatedUnion("type", [
  z.object({ type: z.literal("Polygon"), coordinates: polygon }),
  z.object({
    type: z.literal("MultiPolygon"),
    coordinates: z.array(polygon).min(1).max(1000),
  }),
]);
const rows = z
  .array(
    z.object({
      pln_area_n: z.string().min(1).max(100),
      geojson: z.string().max(4000000),
    }),
  )
  .length(55);
export const planningBoundarySchema = z.union([
  rows,
  z.object({ SearchResults: rows }).transform((value) => value.SearchResults),
]);

/**
 * Dissolve OneMap's 55 runtime polygons into the five official region outlines.
 * Reject missing/duplicate/unknown areas rather than silently showing a partial
 * region. This module stores names only: all coordinates originate from OneMap.
 */
export function dissolveRegionBoundaries(
  raw: unknown,
): RegionBoundaryCollection {
  try {
    const areas = planningBoundarySchema.parse(raw);
    const grouped = new Map(
      regions.map((region) => [region, [] as polygonClipping.MultiPolygon[]]),
    );
    const seen = new Set<string>();
    let vertices = 0;
    for (const area of areas) {
      const region = regionForPlanningArea(area.pln_area_n);
      const canonical = area.pln_area_n
        .toUpperCase()
        .replace(/[-\s]+/g, " ")
        .trim();
      if (!region || seen.has(canonical))
        throw new Error("Incomplete boundary membership");
      seen.add(canonical);
      const shape = geometry.parse(JSON.parse(area.geojson));
      const coordinates =
        shape.type === "Polygon" ? [shape.coordinates] : shape.coordinates;
      vertices += coordinates.reduce(
        (sum, rings) =>
          sum + rings.reduce((count, points) => count + points.length, 0),
        0,
      );
      if (vertices > 500000) throw new Error("Boundary complexity limit");
      grouped.get(region)!.push(coordinates);
    }
    const features = regions.map((region) => {
      const parts = grouped.get(region)!;
      if (parts.length !== planningAreas[region].length)
        throw new Error("Incomplete region");
      const coordinates = polygonClipping.union(parts[0]!, ...parts.slice(1));
      if (!coordinates.length) throw new Error("Empty region");
      return {
        type: "Feature" as const,
        properties: { region, planningAreas: [...planningAreas[region]] },
        geometry: { type: "MultiPolygon" as const, coordinates },
      };
    });
    return {
      type: "FeatureCollection",
      source: "OneMap / URA",
      year: 2019,
      features,
    };
  } catch {
    throw new AppError(
      503,
      "ONEMAP_INVALID_BOUNDARIES",
      "Region boundaries are unavailable; retry later. Search remains available.",
    );
  }
}
