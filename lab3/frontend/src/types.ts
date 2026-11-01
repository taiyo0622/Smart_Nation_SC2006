// Reuse the backend's enum values instead of maintaining a second role/region list.
export {
  regions,
  levels,
  subjects,
  days,
  modes,
  priorities,
  primarySubjects,
  isPrimaryLevel,
  subjectsForLevel,
  primarySubjectMessage,
} from "../../src/domain/types";
export type {
  Account,
  ChildProfile,
  Preferences,
  TuitionCentre,
  Region,
  Mode,
  Priority,
  Coordinate,
} from "../../src/domain/types";
import type { Coordinate, TuitionCentre } from "../../src/domain/types";
export interface MapAddress extends Coordinate {
  address: string;
  postalCode: string | null;
}
export interface RegionResult {
  planningArea: string | null;
  region: string | null;
  source: string;
}
export interface CentreResult {
  centre: TuitionCentre;
  distanceKm: number;
}
export interface DiscoveryResult {
  mapItems?: import("../../src/domain/mapClusters").MapItem[];
  totalCount?: number;
  visibleCount?: number;
  groupCount?: number | null;
  hasMore?: boolean;
  nextOffset?: number | null;
  mapCentre: Coordinate;
  searchScope?: "RADIUS" | "REGION";
  radiusKm?: number | null;
  region?: string | null;
  truncated?: boolean;
  centres: CentreResult[];
  regionProviderState: string;
  empty: boolean;
}
export interface CentreDetails {
  centre: TuitionCentre;
  approvalLabel: string;
  mapUrl: string;
  regionSource?: "PUBLISHED" | "RESOLVED";
}
export interface SearchFilters {
  location: string;
  keyword: string;
  level: string;
  subject: string;
  region: string;
  maxFee: string;
}
