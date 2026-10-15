import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Link, MemoryRouter, Navigate } from "react-router-dom";
import {
  DiscoveryProvider,
  useDiscovery,
} from "../src/contexts/DiscoveryContext";
import { CentreMap } from "../src/components/CentreMap";
import { canonicalAppRoot } from "../server/canonicalAppRoot";
import type { IncomingMessage, ServerResponse } from "node:http";
import { BrowsePage, CentreCard } from "../src/pages/BrowsePage";
import { centreFixture } from "../../test/fixtures";

const mocks = vi.hoisted(() => ({
  fit: vi.fn(),
  view: vi.fn(),
  map: vi.fn(),
  request: vi.fn(),
  circle: vi.fn(),
  icon: vi.fn(),
  marker: vi.fn(),
}));
vi.mock("../src/contexts/AuthContext", () => ({
  useAuth: () => ({ api: { request: mocks.request } }),
}));
vi.mock("leaflet", () => {
  const layer = () => ({
    addTo: vi.fn().mockReturnThis(),
    on: vi.fn().mockReturnThis(),
    bindTooltip: vi.fn().mockReturnThis(),
    remove: vi.fn(),
    clearLayers: vi.fn(),
  });
  return {
    default: {
      map: mocks.map,
      tileLayer: layer,
      layerGroup: layer,
      circleMarker: layer,
      circle: mocks.circle,
      marker: mocks.marker.mockImplementation(layer),
      divIcon: mocks.icon,
      geoJSON: () => ({ ...layer(), getBounds: () => [] }),
    },
  };
});
let discovery: ReturnType<typeof useDiscovery>;
it("renders unnumbered pins while retaining accessible centre names", () => {
  const centre = centreFixture({ name: "Synthetic centre" });
  render(
    <DiscoveryProvider>
      <CentreMap
        point={{ latitude: 1.35, longitude: 103.8 }}
        centres={[{ centre, snapshot: null, distanceKm: 1 }]}
        livePlaces={[]}
        onCentreSelect={() => {}}
        onPlaceSelect={() => {}}
      />
    </DiscoveryProvider>,
  );
  expect(mocks.icon).toHaveBeenCalledWith(
    expect.objectContaining({
      html: '<span class="centre-pin-shape" aria-hidden="true"></span>',
    }),
  );
  expect(mocks.marker).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({
      title: "Synthetic centre",
      alt: "Synthetic centre",
    }),
  );
});
function MapProbe() {
  discovery = useDiscovery();
  return (
    <CentreMap
      point={discovery.point}
      centres={[]}
      livePlaces={[]}
      onCentreSelect={() => {}}
      onPlaceSelect={() => {}}
    />
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  mocks.map.mockReturnValue({
    fitBounds: mocks.fit,
    setView: mocks.view,
    setMaxBounds: vi.fn(),
    invalidateSize: vi.fn(),
    remove: vi.fn(),
  });
  mocks.circle.mockReturnValue({
    addTo: vi.fn().mockReturnThis(),
    remove: vi.fn(),
    getBounds: () => "circle bounds",
  });
  mocks.request.mockImplementation(async (path: string) =>
    path === "/maps/boundaries"
      ? { type: "FeatureCollection", features: [] }
      : {
          centres: [],
          livePlaces: [],
          mapCentre: { latitude: 1.3521, longitude: 103.8198 },
          providerState: "AVAILABLE",
        },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("debounces rapid radius changes into one query", async () => {
  vi.useFakeTimers();
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  act(() => discovery.setRadiusKm(7));
  act(() => discovery.setRadiusKm(9));
  act(() => discovery.setRadiusKm(11));
  expect(mocks.request).not.toHaveBeenCalled();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  expect(mocks.request).toHaveBeenCalledTimes(1);
  expect(mocks.request).toHaveBeenLastCalledWith(
    expect.stringContaining("radiusKm=11"),
  );
});

it("ignores a delayed device-location callback after clearing the search", async () => {
  let success!: PositionCallback;
  vi.stubGlobal("navigator", {
    geolocation: {
      getCurrentPosition: (callback: PositionCallback) => {
        success = callback;
      },
    },
  });
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  act(() => discovery.locateDevice());
  act(() => discovery.clear());
  act(() =>
    success({
      coords: { latitude: 1.3, longitude: 103.9 },
    } as GeolocationPosition),
  );
  expect(discovery.hasSearchLocation).toBe(false);
  expect(discovery.point).toEqual({ latitude: 1.3521, longitude: 103.8198 });
});

it("retains editable filters but removes old-area results on failure and supports retry", async () => {
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  await act(async () => discovery.search());
  mocks.request.mockRejectedValueOnce(new Error("Synthetic search failure"));
  act(() => discovery.setRadiusKm(8));
  await act(async () => discovery.search());
  expect(discovery.result).toBeNull();
  expect(discovery.radiusKm).toBe(8);
  expect(discovery.error).toBe("Synthetic search failure");
  await act(async () => discovery.search());
  expect(discovery.error).toBe("");
  expect(discovery.result).not.toBeNull();
});

it("does not let a late address lookup restore candidates after changing region", async () => {
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  act(() =>
    discovery.setFilters({
      ...discovery.filters,
      location: "Unselected query",
    }),
  );
  let finish!: (value: unknown) => void;
  mocks.request.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  let pending!: Promise<void>;
  act(() => {
    pending = discovery.locate();
  });
  act(() => discovery.setFilters({ ...discovery.filters, region: "EAST" }));
  await act(async () => {
    finish({ results: [{ address: "Old address" }] });
    await pending;
  });
  expect(discovery.addresses).toEqual([]);
  expect(discovery.filters.region).toBe("EAST");
});

it("redirects a slashless dev root before Vite handles it, preserving query parameters", () => {
  const response = { statusCode: 200, setHeader: vi.fn(), end: vi.fn() };
  const next = vi.fn();
  canonicalAppRoot(
    { method: "GET", url: "/app?code=synthetic" } as IncomingMessage,
    response as unknown as ServerResponse,
    next,
  );
  expect(response.statusCode).toBe(308);
  expect(response.setHeader).toHaveBeenCalledWith(
    "Location",
    "/app/?code=synthetic",
  );
  expect(next).not.toHaveBeenCalled();
  canonicalAppRoot(
    { method: "GET", url: "/app/auth" } as IncomingMessage,
    response as unknown as ServerResponse,
    next,
  );
  expect(next).toHaveBeenCalledOnce();
});

it("fits Singapore on initial/default search and permits the zoom needed on mobile", async () => {
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  expect(mocks.map.mock.calls[0]?.[1]).toMatchObject({ minZoom: 9 });
  expect(mocks.fit).toHaveBeenCalledWith(
    [
      [1.15, 103.59],
      [1.49, 104.12],
    ],
    { padding: [24, 24] },
  );
  await act(async () => discovery.search());
  expect(discovery.hasSearchLocation).toBe(false);
  expect(mocks.view).not.toHaveBeenCalled();
});

it("zooms for an explicit location, retains it on filter searches, and clears to country view", async () => {
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  await act(async () => discovery.search({ latitude: 1.3, longitude: 103.9 }));
  expect(discovery.hasSearchLocation).toBe(true);
  expect(mocks.fit).toHaveBeenLastCalledWith("circle bounds", {
    padding: [24, 24],
  });
  mocks.fit.mockClear();
  await act(async () => discovery.search());
  expect(mocks.fit).not.toHaveBeenCalled();
  act(() => discovery.clear());
  expect(discovery.hasSearchLocation).toBe(false);
  expect(mocks.fit).toHaveBeenCalled();
});

function mountBrowse() {
  render(
    <MemoryRouter>
      <DiscoveryProvider>
        <BrowsePage />
        <MapProbe />
      </DiscoveryProvider>
    </MemoryRouter>,
  );
}

it("shows the filtered lesson's fee rather than a cheaper unrelated offering", async () => {
  const centre = centreFixture({
    offerings: [
      {
        level: "P3",
        subject: "MATHEMATICS",
        tutoringType: "GROUP",
        hourlyRate: 80,
      },
      {
        level: "P4",
        subject: "ENGLISH",
        tutoringType: "GROUP",
        hourlyRate: 10,
      },
    ],
  });
  render(
    <MemoryRouter>
      <DiscoveryProvider>
        <MapProbe />
        <CentreCard
          number={1}
          result={{ centre, snapshot: null, distanceKm: 1 }}
        />
      </DiscoveryProvider>
    </MemoryRouter>,
  );
  act(() =>
    discovery.setFilters({
      ...discovery.filters,
      level: "P3",
      subject: "MATHEMATICS",
    }),
  );
  expect(screen.getByText("From S$80/hour")).toBeTruthy();
  expect(screen.queryByText("From S$10/hour")).toBeNull();
});

it("uses the slider radius in the request, metre circle and visible summary", async () => {
  mountBrowse();
  await waitFor(() => expect(discovery.result).not.toBeNull());
  fireEvent.change(screen.getByRole("slider", { name: "Search radius" }), {
    target: { value: "12" },
  });
  expect(discovery.radiusKm).toBe(12);
  expect(mocks.circle).toHaveBeenLastCalledWith(
    [1.3521, 103.8198],
    expect.objectContaining({
      radius: 12000,
      dashArray: "2 7",
      interactive: false,
    }),
  );
  await waitFor(() =>
    expect(mocks.request).toHaveBeenLastCalledWith(
      expect.stringContaining("radiusKm=12"),
    ),
  );
  expect(screen.getByText(/Within 12 km/)).toBeTruthy();
});

it("automatically applies region without looking up an unfinished address and restores radius mode", async () => {
  mountBrowse();
  await waitFor(() => expect(discovery.result).not.toBeNull());
  act(() =>
    discovery.setFilters({
      ...discovery.filters,
      location: "unfinished",
      region: "EAST",
    }),
  );
  expect((screen.getByRole("slider") as HTMLInputElement).disabled).toBe(true);
  expect(
    screen.getByText("Clear the region filter to use radius search."),
  ).toBeTruthy();
  await waitFor(() =>
    expect(mocks.request).toHaveBeenCalledWith(
      expect.stringMatching(/centres\?.*region=EAST/),
    ),
  );
  await act(async () => discovery.locate());
  expect(
    mocks.request.mock.calls.some(([path]) =>
      String(path).includes("/maps/search"),
    ),
  ).toBe(false);
  act(() => discovery.setFilters({ ...discovery.filters, region: "" }));
  expect((screen.getByRole("slider") as HTMLInputElement).disabled).toBe(false);
  expect(mocks.circle).toHaveBeenLastCalledWith(
    expect.anything(),
    expect.objectContaining({ radius: 5000 }),
  );
});

it("reuses an explicitly selected address when applying filters instead of looking it up again", async () => {
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  await act(async () =>
    discovery.selectAddress({
      address: "Selected synthetic address",
      postalCode: "123456",
      latitude: 1.3,
      longitude: 103.9,
    }),
  );
  act(() =>
    discovery.setFilters({ ...discovery.filters, subject: "MATHEMATICS" }),
  );
  await act(async () => discovery.locate());
  expect(
    mocks.request.mock.calls.some(([path]) =>
      String(path).includes("/maps/search"),
    ),
  ).toBe(false);
  expect(mocks.request).toHaveBeenLastCalledWith(
    expect.stringMatching(/latitude=1.3&longitude=103.9.*subject=MATHEMATICS/),
  );
});

it("clear resets radius, point and region and reloads the default query", async () => {
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  act(() => discovery.setRadiusKm(15));
  await act(async () => discovery.search({ latitude: 1.3, longitude: 103.9 }));
  act(() => discovery.setFilters({ ...discovery.filters, region: "EAST" }));
  act(() => discovery.clear());
  expect(discovery.radiusKm).toBe(5);
  expect(discovery.filters.region).toBe("");
  expect(discovery.hasSearchLocation).toBe(false);
  await waitFor(() =>
    expect(mocks.request).toHaveBeenLastCalledWith(
      "/centres?latitude=1.3521&longitude=103.8198&radiusKm=5",
    ),
  );
});

it("invalidates an old radius response immediately on scope change", async () => {
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  let finish!: (value: unknown) => void;
  mocks.request.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  let pending!: Promise<void>;
  act(() => {
    pending = discovery.search();
  });
  act(() => discovery.setRadiusKm(10));
  await act(async () => {
    finish({ centres: [{ old: true }], livePlaces: [] });
    await pending;
  });
  expect(discovery.result).toBeNull();
  await waitFor(() => expect(discovery.result?.centres).toEqual([]));
});

it("keeps root links and client redirects canonical under the trailing-slash basename", () => {
  render(
    <MemoryRouter basename="/app/" initialEntries={["/app/auth"]}>
      <Navigate to="/" replace />
      <Link to="/">Home</Link>
    </MemoryRouter>,
  );
  expect(screen.getByRole("link", { name: "Home" }).getAttribute("href")).toBe(
    "/app/",
  );
});
