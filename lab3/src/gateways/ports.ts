import type {
  Coordinate,
  IdentityAssertion,
  JourneyContext,
  PlacesSnapshot,
  RouteOutcome,
} from "../domain/types.js";

/** External boundaries are replaceable; controls never use provider-specific payloads. */
export interface IdentityGateway {
  authenticate(token: string): Promise<IdentityAssertion>;
  invite(email: string): Promise<{ subject: string }>;
  terminateSession(token: string): Promise<void>;
}
/** Passwords are forwarded to the provider only; never stored in the application database. */
export interface PasswordIdentityGateway extends IdentityGateway {
  signInWithPassword(
    email: string,
    password: string,
  ): Promise<{ accessToken: string; expiresIn: number }>;
  signUp(email: string, password: string): Promise<void>;
}
export interface PlacesGateway {
  searchPlaces(
    coordinate: Coordinate,
    keyword?: string,
  ): Promise<PlacesSnapshot[]>;
  getDetails(placeId: string): Promise<PlacesSnapshot>;
  locate(query: string): Promise<Coordinate>;
}
export interface RoutingGateway {
  estimateJourney(context: JourneyContext): Promise<RouteOutcome>;
  reportCapabilities(): { modes: string[]; arrivalModes: string[] };
}
