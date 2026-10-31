import { MatchingControl } from "../src/controls/MatchingControl.js";
import type { DiscoveryControl } from "../src/controls/DiscoveryControl.js";
import type { PreferenceControl } from "../src/controls/PreferenceControl.js";
import { TravelControl } from "../src/controls/TravelControl.js";
import type { CentreRepository } from "../src/repositories/CentreRepository.js";
import type {
  ActorContext,
  PlacesSnapshot,
  TuitionCentre,
} from "../src/domain/types.js";
import {
  centreFixture,
  contextFixture,
  TestRoutingGateway,
} from "./fixtures.js";

/** Isolated class fixture: no database, HTTP listener, credentials or live providers. */
export function matchingFixture() {
  const context = contextFixture();
  const centres = [centreFixture({ centre_id: "centre-a" })];
  const actor = { account: { account_id: "parent-a" } } as ActorContext;
  const routing = new TestRoutingGateway();
  const discovery = {
    resolveRegion: async (centre: TuitionCentre) => centre,
    publicProjection: (centre: TuitionCentre) => structuredClone(centre),
    snapshot: async (_centre: TuitionCentre): Promise<PlacesSnapshot | null> =>
      null,
  };
  const repository = { publicCentres: async () => structuredClone(centres) };
  const travel = new TravelControl(routing);
  const matching = new MatchingControl(
    {
      context: async () => structuredClone(context),
    } as unknown as PreferenceControl,
    repository as unknown as CentreRepository,
    discovery as unknown as DiscoveryControl,
    travel,
  );
  return {
    matching,
    context,
    centres,
    actor,
    routing,
    travel,
    discovery,
    repository,
  };
}
