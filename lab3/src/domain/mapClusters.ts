import type { Coordinate } from "./types.js";
import type { RegionBoundaryCollection } from "./regionBoundaries.js";

export interface MapBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}
export interface MapCentre {
  kind: "centre";
  id: string;
  name: string;
  address: string;
  coordinate: Coordinate;
  distanceKm: number;
  region: string | null;
}
export interface MapCluster {
  kind: "cluster";
  id: string;
  label: string;
  count: number;
  coordinate: Coordinate;
  bounds: MapBounds;
  zoom: number;
}
export type MapItem = MapCentre | MapCluster;
export interface ClusterGroup {
  item: MapItem;
  members: MapCentre[];
}

/** Outer edges belong to the polygon; holes and offshore components are retained. */
export function regionAt(
  point: Coordinate,
  collection: RegionBoundaryCollection,
): string | null {
  const inRing = (ring: number[][]): boolean => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[j]!,
        b = ring[i]!;
      const cross =
        (point.longitude - a[0]!) * (b[1]! - a[1]!) -
        (point.latitude - a[1]!) * (b[0]! - a[0]!);
      if (
        Math.abs(cross) < 1e-12 &&
        point.longitude >= Math.min(a[0]!, b[0]!) &&
        point.longitude <= Math.max(a[0]!, b[0]!) &&
        point.latitude >= Math.min(a[1]!, b[1]!) &&
        point.latitude <= Math.max(a[1]!, b[1]!)
      )
        return true;
      if (
        a[1]! > point.latitude !== b[1]! > point.latitude &&
        point.longitude <
          ((b[0]! - a[0]!) * (point.latitude - a[1]!)) / (b[1]! - a[1]!) + a[0]!
      )
        inside = !inside;
    }
    return inside;
  };
  return (
    collection.features.find((feature) =>
      feature.geometry.coordinates.some(
        (polygon) => inRing(polygon[0]!) && !polygon.slice(1).some(inRing),
      ),
    )?.properties.region ?? null
  );
}
export function boundsOf(members: MapCentre[]): MapBounds {
  const first = members[0]!.coordinate;
  const bounds = {
    west: first.longitude,
    east: first.longitude,
    south: first.latitude,
    north: first.latitude,
  };
  for (const { coordinate } of members) {
    bounds.west = Math.min(bounds.west, coordinate.longitude);
    bounds.east = Math.max(bounds.east, coordinate.longitude);
    bounds.south = Math.min(bounds.south, coordinate.latitude);
    bounds.north = Math.max(bounds.north, coordinate.latitude);
  }
  return bounds;
}
export function intersects(a: MapBounds, b: MapBounds): boolean {
  return (
    a.west <= b.east &&
    a.east >= b.west &&
    a.south <= b.north &&
    a.north >= b.south
  );
}
/** Stable world grid: viewport panning never changes group identity or count. */
export function clusterMapCentres(
  centres: MapCentre[],
  zoom: number,
): ClusterGroup[] {
  const level = Math.floor(zoom),
    size = 256 * 2 ** level,
    buckets = new Map<string, MapCentre[]>();
  for (const centre of centres) {
    const { latitude, longitude } = centre.coordinate;
    const x = Math.floor((((longitude + 180) / 360) * size) / 80);
    const sin = Math.sin((latitude * Math.PI) / 180);
    const y = Math.floor(
      ((0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size) / 80,
    );
    const region = centre.region ?? "UNKNOWN";
    const key =
      level <= 11 && centre.region
        ? `region:${region}`
        : `grid:${level}:${region}:${x}:${y}`;
    const group = buckets.get(key) ?? [];
    group.push(centre);
    buckets.set(key, group);
  }
  return [...buckets]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, members]) => {
      members.sort(
        (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
      );
      if (members.length === 1) return { item: members[0]!, members };
      const bounds = boundsOf(members);
      const item: MapCluster = {
        kind: "cluster",
        id,
        label:
          level <= 11
            ? (members[0]!.region ?? "Region unavailable")
            : "Nearby centres",
        count: members.length,
        coordinate: {
          latitude: (bounds.south + bounds.north) / 2,
          longitude: (bounds.west + bounds.east) / 2,
        },
        bounds,
        zoom: level,
      };
      return { item, members };
    });
}
