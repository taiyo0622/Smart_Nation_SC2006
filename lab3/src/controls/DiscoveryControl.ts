import { AppError } from "../domain/errors.js";
import { createHash } from "node:crypto";
import type {
  Coordinate,
  PlacesSnapshot,
  TuitionCentre,
} from "../domain/types.js";
import type { SearchFilter } from "../domain/validation.js";
import type { PlacesGateway } from "../gateways/ports.js";
import type { CentreRepository } from "../repositories/CentreRepository.js";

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
  constructor(
    private readonly centres: CentreRepository,
    private readonly places: PlacesGateway,
  ) {}
  async searchPublicCentres(filter: SearchFilter) {
    const point = filter.location
      ? await this.places.locate(filter.location)
      : { latitude: filter.latitude, longitude: filter.longitude };
    let live: PlacesSnapshot[] = [];
    let providerState = "AVAILABLE";
    try {
      live = await this.places.searchPlaces(point, filter.keyword);
    } catch (error) {
      providerState =
        error instanceof AppError ? error.code : "PLACES_UNAVAILABLE";
    }
    const centres = (await this.centres.publicCentres())
      .filter(
        (c) =>
          c.latitude !== null &&
          c.longitude !== null &&
          distanceKm(point, {
            latitude: Number(c.latitude),
            longitude: Number(c.longitude),
          }) <= 5,
      )
      .filter(
        (c) =>
          !filter.keyword ||
          `${c.name ?? ""} ${c.address ?? ""}`
            .toLowerCase()
            .includes(filter.keyword.toLowerCase()),
      )
      .filter((c) => !filter.level || c.levels_offered.includes(filter.level))
      .filter(
        (c) => !filter.subject || c.subjects_offered.includes(filter.subject),
      )
      .filter((c) => !filter.region || c.region === filter.region)
      .filter(
        (c) =>
          filter.maxFee === undefined ||
          (c.fee_per_month !== null && c.fee_per_month <= filter.maxFee),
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
          a.distanceKm - b.distanceKm ||
          a.centre.centre_id.localeCompare(b.centre.centre_id),
      )
      .slice(0, 50);
    // Provider-only listings have no academic/timetable data; explicit offering filters exclude them.
    const livePlaces =
      filter.level ||
      filter.subject ||
      filter.region ||
      filter.maxFee !== undefined
        ? []
        : live
            .filter(
              (p) =>
                p.coordinate &&
                distanceKm(point, p.coordinate) <= 5 &&
                !centres.some((c) => c.centre.place_id === p.placeId),
            )
            .slice(0, 50 - centres.length);
    return {
      mapCentre: point,
      centres,
      livePlaces,
      providerState,
      retryAvailable: providerState !== "AVAILABLE",
      empty: !centres.length && !livePlaces.length,
    };
  }
  publicProjection(centre: TuitionCentre): TuitionCentre {
    const {
      owner_account_id: _owner,
      current_approved_registration_id: _registration,
      ...publicFields
    } = centre;
    return publicFields as TuitionCentre;
  }
  /** Provider-only candidates carry no invented fee, curriculum or timetable. */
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
  async snapshot(centre: TuitionCentre): Promise<PlacesSnapshot | null> {
    if (!centre.place_id) return null;
    try {
      return await this.places.getDetails(centre.place_id);
    } catch {
      return null;
    }
  }
  async loadCentreDetails(id: string) {
    const centre = await this.centres.byId(id);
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
  async loadPlaceDetails(placeId: string) {
    return this.places.getDetails(placeId);
  }
}
