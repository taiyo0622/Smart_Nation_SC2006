import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DiscoveryProvider,
  useDiscovery,
} from "../src/contexts/DiscoveryContext";
import { matchingFixture } from "../dev-preview/matching.fixture";
import { matchingFoundUsing } from "../src/shortlistProvenance";
const env = vi.hoisted(() => ({ api: { request: vi.fn() } }));
vi.mock("../src/contexts/AuthContext", () => ({ useAuth: () => env }));
let discovery: ReturnType<typeof useDiscovery>;
function Probe() {
  discovery = useDiscovery();
  return null;
}
beforeEach(() => {
  env.api.request.mockReset().mockImplementation(async (path: string) => {
    const query = new URLSearchParams(path.split("?")[1]);
    return {
      mapCentre: {
        latitude: Number(query.get("latitude")),
        longitude: Number(query.get("longitude")),
      },
      searchScope: query.get("region") ? "REGION" : "RADIUS",
      radiusKm: Number(query.get("radiusKm")),
      centres: [],
      livePlaces: [],
      providerState: "UNAVAILABLE",
      regionProviderState: "UNAVAILABLE",
      empty: true,
    };
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("Found using captures actual result snapshots", () => {
  it("copies matching fields and outcome independently of later child/preferences mutations", () => {
    const response = matchingFixture();
    const snapshot = matchingFoundUsing(response, response.matches[0]!)!;
    response.child.name = "Different child";
    response.preferences.budget = 999;
    response.preferences.slots = [];
    response.rankingPriorities = ["MONTHLY_FEE"];
    expect(snapshot).toMatchObject({
      source: "MATCHING",
      child: { name: "Synthetic child", level: "P4" },
      budget: { amount: 50, unit: "HOURLY" },
      availability: [{ day: "TUESDAY", startTime: "15:00", endTime: "18:00" }],
      ranking: ["TRAVEL_TIME", "MONTHLY_FEE"],
      wasMatch: true,
    });
    const nonMatch = matchingFixture();
    expect(matchingFoundUsing(nonMatch, nonMatch.nonMatches[0]!)).toMatchObject(
      { wasMatch: false, reason: "No lesson fits an available time slot" },
    );
  });
  it("retains the applied discovery snapshot while an address query is edited without selection", async () => {
    render(
      <DiscoveryProvider>
        <Probe />
      </DiscoveryProvider>,
    );
    await waitFor(() =>
      expect(discovery.resultContext?.source).toBe("DISCOVERY"),
    );
    await act(async () => {
      discovery.setFilters({
        ...discovery.filters,
        subject: "MATHEMATICS",
        level: "P4",
        maxFee: "50",
      });
      await discovery.search();
    });
    expect(discovery.resultContext).toMatchObject({
      source: "DISCOVERY",
      level: "P4",
      subject: "MATHEMATICS",
      maxHourlyFee: 50,
      scope: { kind: "RADIUS", radiusKm: 5 },
      locationLabel: null,
    });
    const applied = structuredClone(discovery.resultContext);
    act(() =>
      discovery.setFilters({
        ...discovery.filters,
        location: "Unselected typed address",
      }),
    );
    expect(discovery.resultContext).toEqual(applied);
    expect(discovery.result).not.toBeNull();
  });
  it("captures the device point and switches to region scope without address/radius labels", async () => {
    render(
      <DiscoveryProvider>
        <Probe />
      </DiscoveryProvider>,
    );
    await waitFor(() => expect(discovery.resultContext).not.toBeNull());
    vi.stubGlobal("navigator", {
      geolocation: {
        getCurrentPosition: (success: PositionCallback) =>
          success({
            coords: { latitude: 1.44, longitude: 103.82 },
          } as GeolocationPosition),
      },
    });
    await act(async () => discovery.locateDevice());
    expect(discovery.resultContext).toMatchObject({
      source: "DISCOVERY",
      scope: { kind: "RADIUS", latitude: 1.44, longitude: 103.82 },
      locationLabel: null,
    });
    await act(async () => {
      discovery.setFilters({ ...discovery.filters, region: "NORTH" });
      await discovery.search();
    });
    expect(discovery.resultContext).toMatchObject({
      source: "DISCOVERY",
      scope: { kind: "REGION", region: "NORTH" },
      locationLabel: null,
    });
  });
});

it("retains omitted price/time filters in historical search snapshots", () => {
  const response = matchingFixture();
  response.preferences.budget = null;
  response.preferences.slots = [];
  const snapshot = matchingFoundUsing(response, response.matches[0]!)!;
  expect(snapshot).toMatchObject({
    source: "MATCHING",
    budget: { amount: null },
    availability: [],
  });
});
