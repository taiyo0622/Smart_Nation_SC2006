import type {
  Coordinate,
  IdentityAssertion,
  JourneyContext,
  PlacesSnapshot,
  RouteOutcome,
} from "../domain/types.js";

export interface IdentityRemovalTarget {
  issuer: string | null;
  subject: string | null;
  invitedSubject: string | null;
}

/** External boundaries are replaceable; controls never use provider-specific payloads. */
export interface IdentityGateway {
  authenticate(token: string): Promise<IdentityAssertion>;
  invite(email: string): Promise<{ subject: string }>;
  invitationConfigured?(): boolean;
  assertIdentityRemoval?(target: IdentityRemovalTarget): void;
  removeIdentity?(target: IdentityRemovalTarget): Promise<void>;
  terminateSession(token: string): Promise<void>;
}
export interface PlacesGateway {
  searchPlaces(
    coordinate: Coordinate,
    keyword?: string,
    radiusKm?: number,
  ): Promise<PlacesSnapshot[]>;
  getDetails(placeId: string): Promise<PlacesSnapshot>;
  locate(query: string): Promise<Coordinate>;
}
export interface RoutingGateway {
  estimateJourney(context: JourneyContext): Promise<RouteOutcome>;
  reportCapabilities(): {
    modes: string[];
    arrivalModes: string[];
    departureModes?: string[];
    approximateModes?: string[];
    provider?: string;
    configured?: boolean;
  };
}
