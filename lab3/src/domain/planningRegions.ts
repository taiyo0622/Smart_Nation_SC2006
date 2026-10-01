import type { Region } from "./types.js";

/**
 * URA Master Plan planning-area membership, not locally stored geometry.
 * OneMap performs the point-in-polygon query. We only translate its returned name.
 * Sources: https://www.ura.gov.sg/-/media/Corporate/Planning/Master-Plan/MP19writtenstatement.pdf
 * https://eservice.ura.gov.sg/reis/dataDictionary (Central Region and Planning Region).
 */
export const planningAreas: Record<Region, readonly string[]> = {
  NORTH: [
    "CENTRAL WATER CATCHMENT",
    "LIM CHU KANG",
    "MANDAI",
    "SEMBAWANG",
    "SIMPANG",
    "SUNGEI KADUT",
    "WOODLANDS",
    "YISHUN",
  ],
  NORTH_EAST: [
    "ANG MO KIO",
    "HOUGANG",
    "NORTH-EASTERN ISLANDS",
    "PUNGGOL",
    "SELETAR",
    "SENGKANG",
    "SERANGOON",
  ],
  EAST: [
    "BEDOK",
    "CHANGI",
    "CHANGI BAY",
    "PASIR RIS",
    "PAYA LEBAR",
    "TAMPINES",
  ],
  WEST: [
    "BOON LAY",
    "BUKIT BATOK",
    "BUKIT PANJANG",
    "CHOA CHU KANG",
    "CLEMENTI",
    "JURONG EAST",
    "JURONG WEST",
    "PIONEER",
    "TENGAH",
    "TUAS",
    "WESTERN ISLANDS",
    "WESTERN WATER CATCHMENT",
  ],
  CENTRAL: [
    "BISHAN",
    "BUKIT MERAH",
    "BUKIT TIMAH",
    "DOWNTOWN CORE",
    "GEYLANG",
    "KALLANG",
    "MARINA EAST",
    "MARINA SOUTH",
    "MARINE PARADE",
    "MUSEUM",
    "NEWTON",
    "NOVENA",
    "ORCHARD",
    "OUTRAM",
    "QUEENSTOWN",
    "RIVER VALLEY",
    "ROCHOR",
    "SINGAPORE RIVER",
    "SOUTHERN ISLANDS",
    "STRAITS VIEW",
    "TANGLIN",
    "TOA PAYOH",
  ],
};

const normalize = (name: string) =>
  name
    .toUpperCase()
    .replace(/[-\s]+/g, " ")
    .trim();
const membership = new Map(
  Object.entries(planningAreas).flatMap(([region, names]) =>
    names.map((name) => [normalize(name), region as Region] as const),
  ),
);

/** Unknown provider names remain unknown; never invent a geographic assignment. */
export function regionForPlanningArea(name: string): Region | null {
  return membership.get(normalize(name)) ?? null;
}
