import { requireCondition } from "../domain/errors.js";
import type { MapsGateway } from "../gateways/OneMapGateway.js";
import type { DraftData } from "../domain/validation.js";

/** Resolve a submitted centre address against OneMap without granting business approval. */
export class CentreLocationControl {
  constructor(private readonly maps: MapsGateway) {}

  /**
   * Recheck a selected address and derive the official region server-side.
   * Match the selected coordinate within database precision, not the first search
   * result. The external lookup runs before a draft transaction; failure leaves the
   * draft untouched. OneMap data is location evidence only, not representative authority.
   */
  async resolve(profile: DraftData): Promise<DraftData> {
    if (
      !profile.address ||
      profile.latitude === undefined ||
      profile.longitude === undefined
    )
      return profile;
    const results = await this.maps.search(
      profile.postalCode ?? profile.address,
    );
    const point = results.find(
      (r) =>
        Math.abs(r.latitude - profile.latitude!) < 0.000002 &&
        Math.abs(r.longitude - profile.longitude!) < 0.000002 &&
        (!profile.postalCode || r.postalCode === profile.postalCode),
    );
    requireCondition(
      point,
      400,
      "CENTRE_ADDRESS_UNRESOLVED",
      "Select your centre address from OneMap before saving",
    );
    const area = await this.maps.planningRegion(point);
    requireCondition(
      area.region,
      503,
      "CENTRE_REGION_UNAVAILABLE",
      "The selected address's official region is unavailable; retry the lookup",
    );
    return {
      ...profile,
      address: point.address,
      ...(point.postalCode ? { postalCode: point.postalCode } : {}),
      latitude: point.latitude,
      longitude: point.longitude,
      region: area.region,
    };
  }
}
