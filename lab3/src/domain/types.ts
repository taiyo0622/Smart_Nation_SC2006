/** Persisted entity projections and request-scoped values (Lab 2 data dictionary). */
export const roles = ["PARENT", "TUITION_CENTRE", "SYSTEM_ADMIN"] as const;
export const statuses = ["INVITED", "ACTIVE", "SUSPENDED", "REMOVED"] as const;
export const levels = [
  "P1",
  "P2",
  "P3",
  "P4",
  "P5",
  "P6",
  "S1",
  "S2",
  "S3",
  "S4",
  "S5",
  "JC1",
  "JC2",
] as const;
export const subjects = [
  "ENGLISH",
  "MATHEMATICS",
  "SCIENCE",
  "CHINESE",
  "MALAY",
  "TAMIL",
  "ADDITIONAL_MATHEMATICS",
  "PHYSICS",
  "CHEMISTRY",
  "BIOLOGY",
  "HISTORY",
  "GEOGRAPHY",
  "LITERATURE",
] as const;
/**
 * Primary school (P1–P6) is taught English, Mathematics, Science and the mother
 * tongue languages only; the rest are secondary or JC subjects.
 */
export const primarySubjects = [
  "ENGLISH",
  "MATHEMATICS",
  "SCIENCE",
  "CHINESE",
  "MALAY",
  "TAMIL",
] as const satisfies readonly (typeof subjects)[number][];
export const isPrimaryLevel = (level: string) => /^P[1-6]$/.test(level);
/** Subjects that can be chosen for an academic level. */
export function subjectsForLevel(
  level: string,
): readonly (typeof subjects)[number][] {
  return isPrimaryLevel(level) ? primarySubjects : subjects;
}
export const primarySubjectMessage =
  "Primary levels only take English, Mathematics, Science, Chinese, Malay or Tamil.";
/** URA planning regions; North-East replaces the earlier mockup's unofficial South. */
export const regions = [
  "NORTH",
  "NORTH_EAST",
  "EAST",
  "WEST",
  "CENTRAL",
] as const;
export type Region = (typeof regions)[number];
export const days = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
] as const;
export const modes = ["CAR", "BUS", "PUBLIC_TRANSPORT", "WALKING"] as const;
export const priorities = ["TRAVEL_TIME", "RATING", "MONTHLY_FEE"] as const;
export type Role = (typeof roles)[number];
export type Status = (typeof statuses)[number];
export type Mode = (typeof modes)[number];
export type Priority = (typeof priorities)[number];
export type Row = Record<string, unknown>;
export interface Account extends Row {
  account_id: string;
  identity_issuer: string | null;
  identity_subject: string | null;
  display_name: string;
  contact_email: string;
  role: Role;
  status: Status;
  access_revoked_before: Date | null;
}
export interface ActorContext {
  account: Account;
  token: string;
  issuedAt: Date;
  expiresAt: Date;
}
export interface ChildProfile extends Row {
  child_id: string;
  parent_id: string;
  name: string;
  level: string;
  subjects: string[];
}
export interface AvailabilitySlot extends Row {
  day: string;
  start_time: string;
  end_time: string;
  departure_time?: string | null;
}
export interface Preferences extends Row {
  budget_unit?: "HOURLY" | "MONTHLY";
  preferences_id: string;
  child_id: string;
  subject: string;
  budget: number | null;
  preferred_regions: string[];
  origin_address: string | null;
  origin_latitude: string | null;
  origin_longitude: string | null;
  buffer_minutes: number | null;
  max_travel_minutes: number | null;
  primary_transport_mode: Mode;
  comparison_modes: Mode[];
  ranking_priorities: Priority[];
  slots: AvailabilitySlot[];
}
export interface Session extends AvailabilitySlot {
  is_active?: boolean;
  tutoring_type?: "GROUP" | "INDIVIDUAL" | null;
  session_id: string;
  centre_id: string;
  subject: string;
  level: string;
}
export interface TuitionCentre extends Row {
  phone_number?: string | null;
  opening_hours?: unknown;
  published_at?: string | Date | null;
  updated_at?: string | Date | null;
  offerings?: CentreOffering[];
  centre_id: string;
  place_id: string | null;
  owner_account_id: string | null;
  business_identifier: string | null;
  name: string | null;
  address: string | null;
  postal_code: string | null;
  latitude: string | null;
  longitude: string | null;
  region: string | null;
  fee_per_month: number | null;
  levels_offered: string[];
  subjects_offered: string[];
  is_public: boolean;
  offering_source: string;
  approved: boolean;
  sessions: Session[];
}
/** Published pricing belongs to one subject, academic level and tutoring format. */
export interface CentreOffering {
  subject: (typeof subjects)[number];
  level: (typeof levels)[number];
  tutoringType: "GROUP" | "INDIVIDUAL";
  hourlyRate: number | null;
  feeComments?: string | undefined;
}
export interface IdentityAssertion {
  issuer: string;
  subject: string;
  email: string;
  emailVerified: boolean;
  issuedAt: Date;
  expiresAt: Date;
}
export interface Coordinate {
  latitude: number;
  longitude: number;
}
export interface PlacesSnapshot {
  placeId: string;
  name: string | null;
  address: string | null;
  coordinate: Coordinate | null;
  rating: number | null;
  reviewCount: number | null;
  phone: string | null;
  openingHours: string[] | null;
  postalCode: string | null;
  source: string;
  retrievedAt: string;
  attributions: unknown[];
}
/** Transient, public provider read; absence of linkage is not an outage. */
export interface CentreProviderDetails {
  snapshot: PlacesSnapshot | null;
  providerState: "AVAILABLE" | "NOT_LINKED" | "NOT_CONFIGURED" | "UNAVAILABLE";
  retryAvailable: boolean;
}
export interface JourneyContext {
  origin: Coordinate;
  destination: Coordinate;
  mode: Mode;
  arrivalTime: string;
  departureTime?: string;
  arrivalDeadline?: string;
  automaticBuffer?: boolean;
}
export interface RouteOutcome {
  available: boolean;
  minutes: number | null;
  reason: string | null;
  honoursArrival: boolean;
  transitVehicles: string[];
  timingBasis?: "DEPARTURE_TIMETABLE" | "GENERIC_ESTIMATE";
  departureTime?: string;
  estimatedArrivalTime?: string;
  provider?: string;
}
export interface TravelEstimate extends RouteOutcome {
  readyAt?: string;
  /** Latest departure that still arrives by the buffered lesson deadline. */
  leaveBy?: string;
  /** Start of the parent's free time when it, not the journey limit, sets the earliest departure. */
  freeFrom?: string;
  arrivalDeadline?: string;
  arrivalFeasible?: boolean;
  maxTravelMinutes?: number | null;
  centreId: string;
  sessionId: string;
  mode: Mode;
  origin: Coordinate;
  arrivalTime: string;
  requestedAt: string;
  status:
    | "AVAILABLE"
    | "UNSUPPORTED_MODE"
    | "UNSUPPORTED_TIMING"
    | "NO_ROUTE"
    | "TIMED_OUT"
    | "PROVIDER_ERROR";
  bufferMinutes: number;
  providerMinutes: number | null;
  effectiveMinutes: number | null;
}
export interface SearchContext {
  child: ChildProfile;
  preferences: Preferences;
}
export interface FailureReason {
  category: string;
  message: string;
  minutesOver?: number;
  /** Within the journey limit, but they are not free early enough to arrive on time. */
  late?: boolean;
}
export interface MatchResult {
  fee?: number | null;
  feeUnit?: "HOURLY" | "MONTHLY";
  feeComments?: string | null;
  centre: TuitionCentre;
  snapshot: PlacesSnapshot | null;
  matches: boolean;
  failure: FailureReason | null;
  session: Session | null;
  availability: AvailabilitySlot | null;
  travel: TravelEstimate | null;
  rating: number | null;
  monthlyFee: number | null;
  effectiveMinutes: number | null;
}
