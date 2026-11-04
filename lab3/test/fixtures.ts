import { randomUUID } from "node:crypto";
import type {
  ChildProfile,
  JourneyContext,
  Preferences,
  RouteOutcome,
  Region,
  Session,
  TuitionCentre,
} from "../src/domain/types.js";
import type { RoutingGateway } from "../src/gateways/ports.js";
import type { MapAddress, MapsGateway } from "../src/gateways/OneMapGateway.js";

/** Deterministic OneMap geography; never uses provider credentials or networking. */
export class TestMapsGateway implements MapsGateway {
  region: Region | null = "CENTRAL";
  constructor(
    private readonly address: MapAddress = {
      address: "Test address",
      postalCode: "238801",
      latitude: 1.3521,
      longitude: 103.8198,
    },
  ) {}
  async search() {
    return [this.address];
  }
  async planningRegion() {
    return {
      region: this.region,
      planningArea: "Synthetic area",
      source: "OneMap / URA" as const,
    };
  }
}

export function contextFixture() {
  const child: ChildProfile = {
    child_id: randomUUID(),
    parent_id: randomUUID(),
    name: "Test child",
    level: "P3",
    subjects: ["MATHEMATICS", "SCIENCE"],
  };
  const preferences: Preferences = {
    preferences_id: randomUUID(),
    child_id: child.child_id,
    subject: "MATHEMATICS",
    budget: 300,
    preferred_regions: ["CENTRAL"],
    origin_address: null,
    origin_latitude: null,
    origin_longitude: null,
    buffer_minutes: null,
    max_travel_minutes: null,
    primary_transport_mode: "PUBLIC_TRANSPORT",
    comparison_modes: ["PUBLIC_TRANSPORT", "BUS", "CAR"],
    ranking_priorities: ["MONTHLY_FEE"],
    slots: [{ day: "MONDAY", start_time: "14:00:00", end_time: "18:00:00" }],
  };
  return { child, preferences };
}
export function sessionFixture(overrides: Partial<Session> = {}): Session {
  return {
    session_id: randomUUID(),
    centre_id: randomUUID(),
    day: "MONDAY",
    start_time: "15:00:00",
    end_time: "16:00:00",
    subject: "MATHEMATICS",
    level: "P3",
    ...overrides,
  };
}
export function centreFixture(
  overrides: Partial<TuitionCentre> = {},
): TuitionCentre {
  return {
    centre_id: randomUUID(),
    place_id: null,
    owner_account_id: null,
    business_identifier: "TEST",
    name: "Test centre",
    address: "Test address",
    postal_code: "238801",
    latitude: "1.352100",
    longitude: "103.819800",
    region: "CENTRAL",
    fee_per_month: 200,
    levels_offered: ["P3"],
    subjects_offered: ["MATHEMATICS"],
    is_public: true,
    offering_source: "SYNTHETIC",
    approved: false,
    sessions: [sessionFixture()],
    ...overrides,
  };
}
export class TestRoutingGateway implements RoutingGateway {
  requests: JourneyContext[] = [];
  outcome: RouteOutcome = {
    available: true,
    minutes: 20.25,
    reason: null,
    honoursArrival: true,
    transitVehicles: ["BUS"],
  };
  reportCapabilities() {
    return {
      modes: ["PUBLIC_TRANSPORT", "BUS"],
      arrivalModes: ["PUBLIC_TRANSPORT", "BUS"],
    };
  }
  async estimateJourney(context: JourneyContext) {
    this.requests.push(context);
    return this.outcome;
  }
}
