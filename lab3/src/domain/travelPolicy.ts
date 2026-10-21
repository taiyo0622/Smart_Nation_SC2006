/** Application planning policy, not a Parent preference or a live-traffic guarantee. */
export const MAX_EFFECTIVE_TRAVEL_MINUTES = 60;
export function automaticTravelBuffer(providerMinutes: number): number {
  return providerMinutes <= 20 ? 5 : providerMinutes <= 40 ? 10 : 15;
}
