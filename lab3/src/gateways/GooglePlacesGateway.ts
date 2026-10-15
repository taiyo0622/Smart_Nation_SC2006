import { AppError, requireCondition } from "../domain/errors.js";
import type { Coordinate, PlacesSnapshot } from "../domain/types.js";
import type { PlacesGateway } from "./ports.js";

type Place = {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: Coordinate;
  rating?: number;
  userRatingCount?: number;
  nationalPhoneNumber?: string;
  regularOpeningHours?: { weekdayDescriptions?: string[] };
  attributions?: unknown[];
  addressComponents?: { longText?: string; types?: string[] }[];
};
/** Live fields are returned transiently with attribution; ratings never enter centre updates. */
export class GooglePlacesGateway implements PlacesGateway {
  /**
   * Construct GooglePlacesGateway with apiKey.
   *
   * Retain provider configuration or delegated adapters. Credentials remain server-side
   * and external calls are made only by the operations below.
   */
  constructor(private readonly apiKey: string) {}
  /**
   * Call Places with explicit field masks and a bounded timeout.
   *
   * Reject missing configuration, choose GET/details or POST/search and keep the key
   * server-side. Translate provider failures into safe availability errors rather than
   * leaking upstream payloads.
   */
  private async request(
    path: string,
    mask: string,
    body?: unknown,
  ): Promise<Record<string, unknown>> {
    requireCondition(
      this.apiKey,
      503,
      "PLACES_NOT_CONFIGURED",
      "Live Places data is unavailable until a Google Maps key is configured",
    );
    try {
      const response = await fetch(`https://places.googleapis.com/v1/${path}`, {
        method: body ? "POST" : "GET",
        headers: {
          "X-Goog-Api-Key": this.apiKey,
          "X-Goog-FieldMask": mask,
          "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error("Provider rejected request");
      return (await response.json()) as Record<string, unknown>;
    } catch {
      throw new AppError(
        503,
        "PLACES_UNAVAILABLE",
        "Live Places data is unavailable; retry",
      );
    }
  }

  /**
   * Normalize a Places response into an attributed transient snapshot.
   *
   * Preserve unknown values as null, derive postal code from structured/address data
   * and add retrieval time/source. The control must not persist live ratings into local
   * offerings.
   */
  private snapshot(place: Place): PlacesSnapshot {
    return {
      placeId: place.id ?? "",
      name: place.displayName?.text ?? null,
      address: place.formattedAddress ?? null,
      coordinate: place.location ?? null,
      rating: place.rating ?? null,
      reviewCount: place.userRatingCount ?? null,
      phone: place.nationalPhoneNumber ?? null,
      openingHours: place.regularOpeningHours?.weekdayDescriptions ?? null,
      postalCode:
        place.addressComponents?.find((c) => c.types?.includes("postal_code"))
          ?.longText ??
        /\b\d{6}\b/.exec(place.formattedAddress ?? "")?.[0] ??
        null,
      source: "Google Places",
      retrievedAt: new Date().toISOString(),
      attributions: place.attributions ?? [],
    };
  }

  /**
   * Search Singapore listings near the requested coordinate.
   *
   * Send a bounded page size and validated discovery-radius bias with only required
   * fields. Discovery performs its own distance/academic filtering because provider
   * bias is not an eligibility guarantee.
   */
  async searchPlaces(
    point: Coordinate,
    keyword = "tuition centre",
    radiusKm = 5,
  ): Promise<PlacesSnapshot[]> {
    const data = await this.request(
      "places:searchText",
      "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.attributions",
      {
        textQuery: `${keyword} Singapore tuition centre`,
        pageSize: 20,
        locationBias: { circle: { center: point, radius: radiusKm * 1000 } },
        regionCode: "SG",
      },
    );
    return ((data.places ?? []) as Place[]).map((p) => this.snapshot(p));
  }

  /**
   * Retrieve attributed live fields for one provider place ID.
   *
   * Encode the ID into the provider path and request an explicit detail field mask. Map
   * the response through the same snapshot normalizer as search.
   */
  async getDetails(placeId: string): Promise<PlacesSnapshot> {
    const data = await this.request(
      `places/${encodeURIComponent(placeId)}`,
      "id,displayName,formattedAddress,location,rating,userRatingCount,nationalPhoneNumber,regularOpeningHours,addressComponents,attributions",
    );
    return this.snapshot(data as Place);
  }

  /**
   * Resolve a Singapore location description to coordinates.
   *
   * Request the first provider location result and fail with LOCATION_NOT_FOUND rather
   * than silently choosing an unrelated default origin.
   */
  async locate(query: string): Promise<Coordinate> {
    const data = await this.request("places:searchText", "places.location", {
      textQuery: `${query} Singapore`,
      pageSize: 1,
      regionCode: "SG",
    });
    const point = ((data.places ?? []) as Place[])[0]?.location;
    requireCondition(point, 404, "LOCATION_NOT_FOUND", "Location not found");
    return point;
  }
}
