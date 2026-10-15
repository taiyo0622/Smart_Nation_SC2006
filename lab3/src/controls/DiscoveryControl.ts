import { AppError } from "../domain/errors.js";
import { lowestHourlyRate } from "../domain/pricing.js";
import { createHash } from "node:crypto";
import type {
  Coordinate,
  PlacesSnapshot,
  TuitionCentre,
} from "../domain/types.js";
import type { SearchFilter } from "../domain/validation.js";
import type { PlacesGateway } from "../gateways/ports.js";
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
/** UC-03/04. Public local offerings plus attributed, transient live provider fields. */
export class DiscoveryControl {
  /**
   * Construct DiscoveryControl with centres, places.
   *
   * Retain injected collaborators so use-case orchestration can be tested independently
   * of HTTP and external providers. Construction performs no business write.
   */
  constructor(
    private readonly centres: CentreRepository,
    private readonly places: PlacesGateway,
    private readonly maps?: MapsGateway,
  ) {}

  /**
   * Combine public local centres with transient live Places listings.
   *
   * Resolve the map centre, tolerate search-provider failure and apply
   * distance/academic/region/budget filters to local data. Provider-only listings are
   * excluded from academic filters rather than receiving invented curriculum or fees.
   */
  async searchPublicCentres(filter: SearchFilter) {
    const radiusKm = filter.radiusKm ?? 5;
    // A region search never resolves an unrelated draft address or intersects
    // that region with the previous point's radius. Keep the point for distances.
    const point =
      filter.location && !filter.region
        ? this.maps
          ? (await this.maps.search(filter.location))[0]
          : await this.places.locate(filter.location)
        : { latitude: filter.latitude, longitude: filter.longitude };
    if (!point)
      throw new AppError(
        404,
        "LOCATION_NOT_FOUND",
        "No matching Singapore address found",
      );
    let live: PlacesSnapshot[] = [];
    let providerState = filter.region ? "NOT_REQUESTED" : "AVAILABLE";
    if (!filter.region) {
      try {
        live = await this.places.searchPlaces(point, filter.keyword, radiusKm);
      } catch (error) {
        providerState =
          error instanceof AppError ? error.code : "PLACES_UNAVAILABLE";
      }
    }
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
    // Limit provider concurrency; gateways reuse successful point lookups for 24 hours.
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
        snapshot: live.find((p) => p.placeId === c.place_id) ?? null,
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
    // Provider-only listings have no academic/timetable data; explicit offering filters exclude them.
    const eligibleLive =
      filter.level ||
      filter.subject ||
      filter.region ||
      filter.maxFee !== undefined
        ? []
        : live
            .filter(
              (p) =>
                p.coordinate &&
                distanceKm(point, p.coordinate) <= radiusKm &&
                !allCentres.some((c) => c.centre.place_id === p.placeId),
            )
            .sort(
              (a, b) =>
                distanceKm(point, a.coordinate!) -
                  distanceKm(point, b.coordinate!) ||
                a.placeId.localeCompare(b.placeId),
            );
    const livePlaces = eligibleLive.slice(0, 50 - centres.length);
    return {
      mapCentre: point,
      searchScope: filter.region ? "REGION" : "RADIUS",
      radiusKm: filter.region ? null : radiusKm,
      region: filter.region ?? null,
      truncated: allCentres.length + eligibleLive.length > 50,
      centres,
      livePlaces,
      providerState,
      regionProviderState: resolved.some(
        (c) => c.regionState === "UNAVAILABLE" || c.regionState === "UNMAPPED",
      )
        ? "UNAVAILABLE"
        : "AVAILABLE",
      retryAvailable:
        providerState !== "AVAILABLE" && providerState !== "NOT_REQUESTED",
      empty: !centres.length && !livePlaces.length,
    };
  }

  /**
   * Derive the searchable region from OneMap boundaries, not an editable centre label.
   * A provider failure leaves the region unavailable, so region-filtered searches do
   * not incorrectly pass. Injected legacy test adapters retain their fixture regions.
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

  /**
   * Represent an unsaved provider-only listing for matching.
   *
   * Derive a stable synthetic identifier from the provider place ID and leave unknown
   * academic/fee/session fields empty. This creates no database record and does not
   * invent platform approval.
   */
  providerCandidate(snapshot: PlacesSnapshot): TuitionCentre {
    const hash = createHash("sha256")
      .update(`places:${snapshot.placeId}`)
      .digest("hex");
    const id = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
    return {
      centre_id: id,
      place_id: snapshot.placeId,
      owner_account_id: null,
      business_identifier: null,
      name: snapshot.name,
      address: snapshot.address,
      postal_code: snapshot.postalCode,
      latitude: snapshot.coordinate
        ? String(snapshot.coordinate.latitude)
        : null,
      longitude: snapshot.coordinate
        ? String(snapshot.coordinate.longitude)
        : null,
      region: null,
      fee_per_month: null,
      levels_offered: [],
      subjects_offered: [],
      is_public: true,
      offering_source: "PROVIDER_ONLY",
      approved: false,
      sessions: [],
    };
  }

  /**
   * Fetch optional live details without blocking local centre display.
   *
   * Skip centres without a provider reference; return null on provider failure. Live
   * ratings and attributions remain response-only data.
   */
  async snapshot(centre: TuitionCentre): Promise<PlacesSnapshot | null> {
    if (!centre.place_id) return null;
    try {
      return await this.places.getDetails(centre.place_id);
    } catch {
      return null;
    }
  }

  /**
   * Build the public centre-details view from published and live data.
   *
   * Require a publicly visible local centre, project away private linkage and attach
   * optional live data, approval label and map link. Provider outage is represented
   * explicitly rather than hiding local offerings.
   */
  async loadCentreDetails(id: string) {
    const centre = await this.resolveRegion(await this.centres.byId(id));
    const snapshot = await this.snapshot(centre);
    return {
      centre: this.publicProjection(centre),
      snapshot,
      providerState: snapshot ? "AVAILABLE" : "UNAVAILABLE",
      approvalLabel: centre.approved
        ? "Approved centre - registration reviewed"
        : "Not approved on this platform",
      offeringSource: centre.offering_source,
      mapUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${centre.name ?? ""} ${centre.address ?? ""}`)}`,
    };
  }

  /**
   * Load live details for a provider listing.
   *
   * Delegate provider validation, timeout handling and attribution to the gateway; this
   * read does not import the listing into PostgreSQL.
   */
  async loadPlaceDetails(placeId: string) {
    return this.places.getDetails(placeId);
  }
}
