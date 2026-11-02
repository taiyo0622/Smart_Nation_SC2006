import { AppError } from "../domain/errors.js";
import { lowestHourlyRate } from "../domain/pricing.js";
import type { Coordinate, TuitionCentre } from "../domain/types.js";
import {
  clusterMapCentres,
  boundsOf,
  intersects,
  regionAt,
  type MapCentre,
} from "../domain/mapClusters.js";
import type { RegionBoundaryCollection } from "../domain/regionBoundaries.js";
import type { MapSearchFilter, SearchFilter } from "../domain/validation.js";
import type { CentreRepository } from "../repositories/CentreRepository.js";
import type { MapsGateway } from "../gateways/OneMapGateway.js";

export function distanceKm(a: Coordinate, b: Coordinate): number {
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude),
    dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
/** UC-03/04. Public local offerings and OneMap-backed geography. */
export class DiscoveryControl {
  /**
   * Construct DiscoveryControl with centres and optional OneMap operations.
   *
   * Retain injected collaborators so use-case orchestration can be tested independently
   * of HTTP and external providers. Construction performs no business write.
   */
  constructor(
    private readonly centres: CentreRepository,
    private readonly maps?: MapsGateway,
  ) {}

  /**
   * Search published local centres only.
   *
   * Resolve an explicit search location through OneMap and apply distance, academic,
   * region and budget filters to local data.
   */
  async searchPublicCentres(filter: SearchFilter) {
    const radiusKm = filter.radiusKm ?? 5;
    // A region search never resolves an unrelated draft address or intersects
    // that region with the previous point's radius. Keep the point for distances.
    const point =
      filter.location && !filter.region
        ? (await this.maps?.search(filter.location))?.[0]
        : { latitude: filter.latitude, longitude: filter.longitude };
    if (!point)
      throw new AppError(
        404,
        "LOCATION_NOT_FOUND",
        "No matching Singapore address found",
      );
    // Spatial/academic predicates are cheap; avoid region lookups for irrelevant records.
    const candidates = (await this.centres.publicCentres()).filter(
      (c) =>
        c.latitude !== null &&
        c.longitude !== null &&
        Number.isFinite(Number(c.latitude)) &&
        Number.isFinite(Number(c.longitude)) &&
        (filter.region ||
          distanceKm(point, {
            latitude: Number(c.latitude),
            longitude: Number(c.longitude),
          }) <= radiusKm),
    );
    // Limit concurrent OneMap region classification.
    const resolved: TuitionCentre[] = [];
    for (let i = 0; i < candidates.length; i += 5) {
      resolved.push(
        ...(await Promise.all(
          candidates.slice(i, i + 5).map((c) => this.resolveRegion(c)),
        )),
      );
    }
    const allCentres = resolved
      .filter(
        (c) =>
          !filter.keyword ||
          `${c.name ?? ""} ${c.address ?? ""}`
            .toLowerCase()
            .includes(filter.keyword.toLowerCase()),
      )
      .filter((c) => !filter.level || c.levels_offered.includes(filter.level))
      .filter(
        (c) =>
          !c.offerings?.length ||
          c.offerings.some(
            (o) =>
              (!filter.level || o.level === filter.level) &&
              (!filter.subject || o.subject === filter.subject),
          ),
      )
      .filter(
        (c) => !filter.subject || c.subjects_offered.includes(filter.subject),
      )
      .filter((c) => !filter.region || c.region === filter.region)
      .filter(
        (c) =>
          filter.maxFee === undefined ||
          (lowestHourlyRate(c, filter) !== null &&
            lowestHourlyRate(c, filter)! <= filter.maxFee),
      )
      .map((c) => ({
        centre: this.publicProjection(c),
        distanceKm:
          Math.round(
            distanceKm(point, {
              latitude: Number(c.latitude),
              longitude: Number(c.longitude),
            }) * 10,
          ) / 10,
      }))
      .sort(
        (a, b) =>
          (filter.region
            ? (a.centre.name ?? "").localeCompare(b.centre.name ?? "")
            : a.distanceKm - b.distanceKm) ||
          a.centre.centre_id.localeCompare(b.centre.centre_id),
      );
    const centres = allCentres.slice(0, 50);
    return {
      mapCentre: point,
      searchScope: filter.region ? "REGION" : "RADIUS",
      radiusKm: filter.region ? null : radiusKm,
      region: filter.region ?? null,
      truncated: allCentres.length > 50,
      centres,
      regionProviderState: resolved.some(
        (c) => c.regionState === "UNAVAILABLE" || c.regionState === "UNMAPPED",
      )
        ? "UNAVAILABLE"
        : "AVAILABLE",
      empty: !centres.length,
    };
  }

  /** Database-only map aggregation; external address/Places search is never invoked. */
  async searchMap(filter: MapSearchFilter) {
    const point = { latitude: filter.latitude, longitude: filter.longitude };
    const keyword = filter.keyword?.trim().toLowerCase();
    const radiusKm = filter.radiusKm ?? 5;
    const candidates = (await this.centres.publicMapCentres()).filter((c) => {
      if (c.latitude === null || c.longitude === null) return false;
      const coordinate = {
        latitude: Number(c.latitude),
        longitude: Number(c.longitude),
      };
      if (
        !Number.isFinite(coordinate.latitude) ||
        !Number.isFinite(coordinate.longitude) ||
        coordinate.latitude < 1.14 ||
        coordinate.latitude > 1.5 ||
        coordinate.longitude < 103.5 ||
        coordinate.longitude > 104.5
      )
        return false;
      return (
        (!keyword ||
          `${c.name ?? ""} ${c.address ?? ""} ${c.postal_code ?? ""}`
            .toLowerCase()
            .includes(keyword)) &&
        (!!filter.region || distanceKm(point, coordinate) <= radiusKm) &&
        (!filter.level || c.levels_offered.includes(filter.level)) &&
        (!filter.subject || c.subjects_offered.includes(filter.subject)) &&
        (!c.offerings?.length ||
          c.offerings.some(
            (o) =>
              (!filter.level || o.level === filter.level) &&
              (!filter.subject || o.subject === filter.subject),
          )) &&
        (filter.maxFee === undefined ||
          (lowestHourlyRate(c, filter) !== null &&
            lowestHourlyRate(c, filter)! <= filter.maxFee))
      );
    });
    let boundaries: RegionBoundaryCollection | null = null;
    // One cached geometry read, never one API request per marker.
    if (candidates.length && this.maps?.regionBoundaries) {
      try {
        boundaries = await this.maps.regionBoundaries();
      } catch {
        /* Explicit unknown-region fallback below. */
      }
    }
    const members: MapCentre[] = candidates.map((c) => {
      const coordinate = {
        latitude: Number(c.latitude),
        longitude: Number(c.longitude),
      };
      return {
        kind: "centre",
        id: c.centre_id,
        name: c.name ?? "Tuition centre",
        address: c.address ?? "Address unavailable",
        coordinate,
        distanceKm: Math.round(distanceKm(point, coordinate) * 10) / 10,
        region: this.maps
          ? boundaries
            ? regionAt(coordinate, boundaries)
            : null
          : c.region,
      };
    });
    const eligible = members.filter(
      (c) => !filter.region || c.region === filter.region,
    );
    let effectiveZoom = filter.zoom;
    let groups = clusterMapCentres(eligible, effectiveZoom);
    const viewport = {
      west: filter.west ?? 103.5,
      east: filter.east ?? 104.5,
      south: filter.south ?? 1.14,
      north: filter.north ?? 1.5,
    };
    let visible = groups.filter((g) =>
      intersects(boundsOf(g.members), viewport),
    );
    // Even an unusually large/high-resolution viewport must not become an unbounded record dump.
    while (!filter.group && visible.length > 200 && effectiveZoom > 9) {
      groups = clusterMapCentres(eligible, --effectiveZoom);
      visible = groups.filter((g) => intersects(boundsOf(g.members), viewport));
    }
    const selected = filter.group
      ? groups.find(
          (g) => g.item.kind === "cluster" && g.item.id === filter.group,
        )
      : undefined;
    if (filter.group && !selected)
      throw new AppError(
        404,
        "MAP_GROUP_CHANGED",
        "This group has changed. Close it and refresh the map.",
      );
    if (
      selected &&
      filter.offset > 0 &&
      filter.offset >= selected.members.length
    )
      throw new AppError(
        409,
        "MAP_PAGE_CHANGED",
        "These centres have changed. Close the chooser and open the group again.",
      );
    const page = selected?.members.slice(filter.offset, filter.offset + 20);
    return {
      mapCentre: point,
      searchScope: filter.region ? "REGION" : "RADIUS",
      radiusKm: filter.region ? null : radiusKm,
      region: filter.region ?? null,
      centres: [],
      regionProviderState: members.some((m) => !m.region)
        ? "UNAVAILABLE"
        : "AVAILABLE",
      totalCount: eligible.length,
      visibleCount: visible.reduce((n, g) => n + g.members.length, 0),
      mapItems: page ?? visible.map((g) => g.item),
      groupCount: selected?.members.length ?? null,
      hasMore: !!selected && filter.offset + 20 < selected.members.length,
      nextOffset:
        selected && filter.offset + 20 < selected.members.length
          ? filter.offset + 20
          : null,
      truncated: false,
      empty: eligible.length === 0,
    };
  }

  /**
   * Derive the searchable region from OneMap boundaries, not an editable centre label.
   * A OneMap failure leaves the region unavailable, so region-filtered searches do
   * not incorrectly pass. Without a configured gateway, retain the published region.
   */
  async resolveRegion(centre: TuitionCentre): Promise<TuitionCentre> {
    if (!this.maps) return centre;
    if (centre.latitude === null || centre.longitude === null)
      return { ...centre, region: null, regionState: "UNAVAILABLE" };
    try {
      const area = await this.maps.planningRegion({
        latitude: Number(centre.latitude),
        longitude: Number(centre.longitude),
      });
      return {
        ...centre,
        region: area.region,
        planningArea: area.planningArea,
        regionState: area.region ? "AVAILABLE" : "UNMAPPED",
      };
    } catch {
      return { ...centre, region: null, regionState: "UNAVAILABLE" };
    }
  }

  /**
   * Remove internal ownership and review linkage from public results.
   *
   * Retain published offerings while excluding owner_account_id and
   * current_approved_registration_id. Reuse this projection in discovery, matching and
   * comparison responses.
   */
  publicProjection(centre: TuitionCentre): TuitionCentre {
    const {
      owner_account_id: _owner,
      current_approved_registration_id: _registration,
      ...publicFields
    } = centre;
    return publicFields as TuitionCentre;
  }

  /** Return a public local-centre projection without provider lookups. */
  async loadCentreDetails(id: string) {
    const centre = await this.centres.byId(id);
    return {
      centre: this.publicProjection(centre),
      regionSource: "PUBLISHED",
      approvalLabel: centre.approved
        ? "Approved centre - registration reviewed"
        : "Not approved on this platform",
      offeringSource: centre.offering_source,
      mapUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${centre.name ?? ""} ${centre.address ?? ""}`)}`,
    };
  }

}
