import type { Coordinate } from "./types";

/** Display-only straight-line distance; never a route or travel estimate. */
export function straightLineKm(a: Coordinate, b: Coordinate): number {
  const rad = (value: number) => (value * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}
export interface DiscoveryMapView {
  centre: Coordinate;
  zoom: number;
  bounds?: import("../../src/domain/mapClusters").MapBounds;
}
export function validMapPoint(point: Coordinate): boolean {
  return (
    Number.isFinite(point.latitude) &&
    Number.isFinite(point.longitude) &&
    point.latitude >= 1.14 &&
    point.latitude <= 1.5 &&
    point.longitude >= 103.5 &&
    point.longitude <= 104.5
  );
}

/** One optional intermediate step for coarse groups; local groups open the list. */
export function shouldExpandArea(
  cluster: import("../../src/domain/mapClusters").MapCluster,
): boolean {
  return (
    cluster.zoom <= 11 &&
    cluster.count > 1 &&
    straightLineKm(
      { latitude: cluster.bounds.south, longitude: cluster.bounds.west },
      { latitude: cluster.bounds.north, longitude: cluster.bounds.east },
    ) > 0.25
  );
}
