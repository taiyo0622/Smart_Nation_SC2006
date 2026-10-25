import { shouldExpandArea } from "../src/mapLocation";
import * as React from "react";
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
import { BrowsePage } from "../src/pages/BrowsePage";
import { centreFixture } from "../../test/fixtures";

const mocks = vi.hoisted(() => ({
  fit: vi.fn(),
  view: vi.fn(),
  map: vi.fn(),
  request: vi.fn(),
  circle: vi.fn(),
  icon: vi.fn(),
  marker: vi.fn(),
  resize: vi.fn(),
  events: {} as Record<string, () => void>,
  centre: { lat: 1.3521, lng: 103.8198 },
}));
vi.mock("../src/contexts/AuthContext", () => ({
  useAuth: () => ({ api: { request: mocks.request } }),
}));
vi.mock("leaflet", () => {
  const layer = () => ({
    addTo: vi.fn().mockReturnThis(),
    on: vi.fn().mockReturnThis(),
    bindTooltip: vi.fn().mockReturnThis(),
    bindPopup: vi.fn().mockReturnThis(),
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
  mocks.events = {};
  mocks.centre = { lat: 1.3521, lng: 103.8198 };
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        mocks.resize.mockImplementation(callback);
      }
      observe() {}
      disconnect() {}
    },
  );
  mocks.map.mockReturnValue({
    on: vi.fn(function (this: unknown, event: string, handler: () => void) {
      mocks.events[event] = handler;
      return this;
    }),
    off: vi.fn().mockReturnThis(),
    getCenter: () => mocks.centre,
    getZoom: () => 12,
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

it("does not request device location automatically or offer another origin chooser", async () => {
  const getCurrentPosition = vi.fn();
  vi.stubGlobal("navigator", { geolocation: { getCurrentPosition } });
  mountBrowse();
  await waitFor(() => expect(discovery.result).not.toBeNull());
  fireEvent.click(screen.getByRole("button", { name: /^Filters/ }));
  expect(screen.queryByText("Move search area (optional)")).toBeNull();
  expect(screen.queryByRole("button", { name: "Search this area" })).toBeNull();
  expect(
    screen.queryByRole("textbox", { name: "Place or Singapore postal code" }),
  ).toBeNull();
  expect(getCurrentPosition).not.toHaveBeenCalled();
  expect(discovery.hasSearchLocation).toBe(false);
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
    { padding: [24, 24], animate: false },
  );
  await act(async () => discovery.search());
  expect(discovery.hasSearchLocation).toBe(false);
  expect(mocks.view).not.toHaveBeenCalled();
});

it("zooms for explicit device location and retains its centre on searches and clearing filters", async () => {
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  await useDevice();
  expect(discovery.hasSearchLocation).toBe(true);
  expect(mocks.fit).toHaveBeenLastCalledWith("circle bounds", {
    padding: [24, 24],
    animate: false,
  });
  mocks.fit.mockClear();
  await act(async () => discovery.search());
  expect(mocks.fit).not.toHaveBeenCalled();
  act(() => discovery.clear());
  expect(discovery.hasSearchLocation).toBe(true);
  expect(discovery.point).toEqual({ latitude: 1.3, longitude: 103.9 });
  expect(mocks.fit).toHaveBeenCalled();
});

async function useDevice(latitude = 1.3, longitude = 103.9) {
  vi.stubGlobal("navigator", {
    geolocation: {
      getCurrentPosition: (success: PositionCallback) =>
        success({ coords: { latitude, longitude } } as GeolocationPosition),
    },
  });
  await act(async () => discovery.locateDevice());
}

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

it("applies keyword results to markers without repeating location cards below the map", async () => {
  const river = centreFixture({ centre_id: "river", name: "River Learning" });
  const north = centreFixture({ centre_id: "north", name: "North Learning" });
  mocks.request.mockImplementation(async (path: string) => {
    if (path === "/maps/boundaries")
      return { type: "FeatureCollection", features: [] };
    const keyword = new URLSearchParams(path.split("?")[1]).get("keyword");
    return {
      centres: (keyword === "North" ? [north] : [river, north]).map(
        (centre) => ({ centre, snapshot: null, distanceKm: 1 }),
      ),
      livePlaces: [],
      mapCentre: { latitude: 1.3521, longitude: 103.8198 },
      providerState: "NOT_REQUESTED",
      empty: false,
    };
  });
  mountBrowse();
  await act(async () => discovery.search());
  expect(mocks.marker).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ title: "River Learning" }),
  );
  mocks.marker.mockClear();
  act(() => discovery.setFilters({ ...discovery.filters, keyword: "North" }));
  await act(async () => discovery.search());
  expect(mocks.marker).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ title: "North Learning" }),
  );
  expect(mocks.marker).not.toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ title: "River Learning" }),
  );
  expect(
    screen.queryByRole("link", { name: /North Learning|River Learning/ }),
  ).toBeNull();
  expect(document.querySelector(".results-grid")).toBeNull();
  expect(screen.getByText("1 centre found")).toBeTruthy();
});

it("uses the slider radius in the request, metre circle and visible summary", async () => {
  mountBrowse();
  await waitFor(() => expect(discovery.result).not.toBeNull());
  fireEvent.click(screen.getByRole("button", { name: /^Filters/ }));
  const radius = screen.getByRole("slider", { name: "Search radius" });
  fireEvent.pointerDown(radius);
  fireEvent.change(radius, {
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
  expect(screen.getByRole("status", { name: "Search radius 12" })).toBeTruthy();
  expect(screen.getByRole("region", { name: "Search filters" })).toBeTruthy();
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
    screen.getByText("Clear the region filter to use your location radius."),
  ).toBeTruthy();
  await waitFor(() =>
    expect(mocks.request).toHaveBeenCalledWith(
      expect.stringMatching(/centres\/map\?.*region=EAST/),
    ),
  );
  await act(async () => discovery.search());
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

it("retains the device centre when applying keyword, subject and region filters", async () => {
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  await useDevice();
  act(() =>
    discovery.setFilters({
      ...discovery.filters,
      subject: "MATHEMATICS",
      keyword: "learning",
      region: "EAST",
    }),
  );
  await act(async () => discovery.search());
  expect(mocks.request).toHaveBeenLastCalledWith(
    expect.stringMatching(
      /latitude=1.3&longitude=103.9.*keyword=learning.*subject=MATHEMATICS.*region=EAST/,
    ),
  );
  act(() => discovery.setFilters({ ...discovery.filters, region: "" }));
  await act(async () => discovery.search());
  expect(discovery.point).toEqual({ latitude: 1.3, longitude: 103.9 });
  expect(
    mocks.request.mock.calls.some(([path]) =>
      String(path).includes("/maps/search"),
    ),
  ).toBe(false);
});

it("clear resets filters and radius while retaining the device centre", async () => {
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  act(() => discovery.setRadiusKm(15));
  await useDevice();
  act(() => discovery.setFilters({ ...discovery.filters, region: "EAST" }));
  act(() => discovery.clear());
  expect(discovery.radiusKm).toBe(5);
  expect(discovery.filters.region).toBe("");
  expect(discovery.hasSearchLocation).toBe(true);
  await waitFor(() =>
    expect(mocks.request).toHaveBeenLastCalledWith(
      "/centres/map?latitude=1.3&longitude=103.9&radiusKm=5&zoom=12",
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

it("dragging and viewport refresh cannot relocate the device-centred radius", async () => {
  mountBrowse();
  await useDevice();
  const before = discovery.point;
  mocks.request.mockClear();
  act(() =>
    discovery.updateMapView(
      {
        centre: { latitude: 1.4, longitude: 103.92 },
        zoom: 13,
        bounds: { west: 103.8, east: 104, south: 1.3, north: 1.45 },
      },
      true,
    ),
  );
  expect(discovery.point).toEqual(before);
  expect(screen.queryByRole("button", { name: "Search this area" })).toBeNull();
  await waitFor(() =>
    expect(mocks.request).toHaveBeenLastCalledWith(
      expect.stringContaining("latitude=1.3&longitude=103.9"),
    ),
  );
  expect(mocks.request).toHaveBeenLastCalledWith(
    expect.stringContaining("west=103.8"),
  );
  expect(discovery.point).toEqual(before);
});

it("zoom, programmatic framing and region mode retain the device centre", async () => {
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  await useDevice();
  act(() =>
    discovery.updateMapView(
      { centre: { latitude: 1.4, longitude: 103.92 }, zoom: 15 },
      false,
    ),
  );
  act(() => discovery.setFilters({ ...discovery.filters, region: "NORTH" }));
  await act(async () => discovery.search());
  expect(discovery.point).toEqual({ latitude: 1.3, longitude: 103.9 });
  expect(mocks.request).toHaveBeenLastCalledWith(
    expect.stringMatching(/latitude=1.3&longitude=103.9.*region=NORTH/),
  );
});

it("sends a trimmed keyword independently of address lookup and omits whitespace", async () => {
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  act(() =>
    discovery.setFilters({
      ...discovery.filters,
      keyword: "  learning  ",
      location: "unselected address",
    }),
  );
  await act(async () => discovery.search());
  expect(mocks.request).toHaveBeenLastCalledWith(
    expect.stringContaining("keyword=learning"),
  );
  expect(
    mocks.request.mock.calls.some(([path]) =>
      String(path).includes("maps/search"),
    ),
  ).toBe(false);
  act(() => discovery.setFilters({ ...discovery.filters, keyword: "   " }));
  await act(async () => discovery.search());
  expect(mocks.request).toHaveBeenLastCalledWith(
    "/centres/map?latitude=1.3521&longitude=103.8198&radiusKm=5&zoom=12",
  );
});

it("a newer device search wins over old results and retry keeps that centre", async () => {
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
  await useDevice(1.42, 103.92);
  const latest = discovery.result;
  await act(async () => {
    finish({ centres: [{ old: true }], livePlaces: [] });
    await pending;
  });
  expect(discovery.result).toBe(latest);
  mocks.request.mockRejectedValueOnce(new Error("Search unavailable"));
  await act(async () => discovery.search());
  expect(discovery.error).toBe("Search unavailable");
  await act(async () => discovery.search());
  expect(mocks.request).toHaveBeenLastCalledWith(
    expect.stringContaining("latitude=1.42&longitude=103.92"),
  );
  expect(discovery.error).toBe("");
});

it("retains a panned viewport across remount without moving the radius centre", async () => {
  function ToggleMap() {
    const [shown, setShown] = React.useState(true);
    return (
      <>
        <button onClick={() => setShown(!shown)}>Toggle map</button>
        {shown && <MapProbe />}
      </>
    );
  }
  render(
    <DiscoveryProvider>
      <ToggleMap />
    </DiscoveryProvider>,
  );
  act(() =>
    discovery.updateMapView(
      { centre: { latitude: 1.4, longitude: 103.9 }, zoom: 14 },
      true,
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Toggle map" }));
  mocks.fit.mockClear();
  fireEvent.click(screen.getByRole("button", { name: "Toggle map" }));
  expect(mocks.view).toHaveBeenLastCalledWith([1.4, 103.9], 14, {
    animate: false,
  });
  expect(mocks.fit).not.toHaveBeenCalled();
  expect(discovery.point).toEqual({ latitude: 1.3521, longitude: 103.8198 });
});

it("opens a safe marker summary with rating/distance and navigates only from View centre", () => {
  const select = vi.fn();
  const centre = centreFixture({ name: '<img src=x onerror="bad()">' });
  render(
    <DiscoveryProvider>
      <CentreMap
        point={{ latitude: 1.3521, longitude: 103.8198 }}
        centres={[
          { centre, snapshot: { rating: 4.5 } as never, distanceKm: 1.24 },
        ]}
        livePlaces={[]}
        onCentreSelect={select}
        onPlaceSelect={() => {}}
      />
    </DiscoveryProvider>,
  );
  const marker = mocks.marker.mock.results[0]!.value;
  const [summary, options] = marker.bindPopup.mock.calls[0];
  expect(summary.querySelector("img")).toBeNull();
  expect(summary.textContent).toContain(centre.name);
  expect(summary.textContent).toContain(
    "Rating 4.5 / 5 · 1.2 km straight-line",
  );
  expect(options.autoPan).toBe(true);
  expect(select).not.toHaveBeenCalled();
  summary.querySelector("button").click();
  expect(select).toHaveBeenCalledWith(centre.centre_id);
});

it("automatic Leaflet adjustments, drag and keyboard pan never move the radius centre", () => {
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  mocks.centre = { lat: 1.4, lng: 103.9 };
  act(() => mocks.events.moveend!());
  expect(discovery.point).toEqual({ latitude: 1.3521, longitude: 103.8198 });
  act(() => {
    mocks.events.zoomstart!();
    mocks.events.zoomend!();
    mocks.events.moveend!();
  });
  expect(discovery.point).toEqual({ latitude: 1.3521, longitude: 103.8198 });
  act(() => {
    mocks.events.dragstart!();
    mocks.events.moveend!();
  });
  expect(discovery.point).toEqual({ latitude: 1.3521, longitude: 103.8198 });
  act(() => discovery.clear());
  const map = screen.getByLabelText("Map of tuition centres in Singapore");
  fireEvent.keyDown(map, { key: "ArrowRight" });
  act(() => mocks.events.moveend!());
  expect(discovery.point).toEqual({ latitude: 1.3521, longitude: 103.8198 });
});

it("opens a flat centre list directly from a cluster without forced zoom or nested summaries", async () => {
  const cluster = {
    kind: "cluster" as const,
    id: "grid:12:CENTRAL:1:2",
    label: "CENTRAL",
    count: 125,
    coordinate: { latitude: 1.35, longitude: 103.82 },
    bounds: { west: 103.8, east: 103.84, south: 1.3, north: 1.4 },
    zoom: 12,
  };
  mocks.request.mockImplementation(async (path: string) =>
    path === "/maps/boundaries"
      ? { type: "FeatureCollection", features: [] }
      : path.includes("group=")
        ? {
            mapItems: [
              {
                kind: "centre",
                id: "chosen",
                name: "Chosen centre",
                address: "Test address",
                coordinate: cluster.coordinate,
                distanceKm: 1,
                region: "CENTRAL",
              },
            ],
            groupCount: 125,
            hasMore: true,
          }
        : {
            centres: [],
            livePlaces: [],
            mapItems: [cluster],
            totalCount: 125,
            visibleCount: 125,
            mapCentre: { latitude: 1.3521, longitude: 103.8198 },
            providerState: "NOT_REQUESTED",
          },
  );
  mountBrowse();
  await act(async () => discovery.search());
  expect(screen.getByText("125 centres found")).toBeTruthy();
  const marker = mocks.marker.mock.results
    .map((r) => r.value)
    .find((m) => m.on.mock.calls.some((c: unknown[]) => c[0] === "click"));
  const before = discovery.point,
    preventDefault = vi.fn();
  mocks.view.mockClear();
  await act(async () =>
    marker.on.mock.calls.find((c: unknown[]) => c[0] === "keydown")[1]({
      originalEvent: { key: "Enter", preventDefault },
    }),
  );
  expect(preventDefault).toHaveBeenCalled();
  expect(mocks.view).not.toHaveBeenCalled();
  expect(discovery.point).toEqual(before);
  expect(discovery.point).toEqual({ latitude: 1.3521, longitude: 103.8198 });
  expect(
    screen.getByRole("link", { name: /Chosen centre/ }).getAttribute("href"),
  ).toBe("/centres/chosen");
  expect(document.querySelector(".discovery-cluster-panel details")).toBeNull();
});

it("pages cluster members through context and discards late membership after filtering", async () => {
  mountBrowse();
  await act(async () => discovery.search());
  const group = {
    kind: "cluster" as const,
    id: "grid:18:CENTRAL:1:2",
    label: "Nearby centres",
    count: 45,
    coordinate: { latitude: 1.35, longitude: 103.82 },
    bounds: { west: 103.82, east: 103.82, south: 1.35, north: 1.35 },
    zoom: 18,
  };
  const pending: Array<(value: unknown) => void> = [];
  mocks.request.mockImplementation((path: string) =>
    path.includes("group=")
      ? new Promise((resolve) => pending.push(resolve))
      : Promise.resolve({
          centres: [],
          livePlaces: [],
          mapItems: [],
          totalCount: 0,
          mapCentre: discovery.point,
          providerState: "NOT_REQUESTED",
        }),
  );
  let first!: Promise<void>;
  act(() => {
    first = discovery.loadCluster(group);
  });
  let second!: Promise<void>;
  act(() => {
    second = discovery.loadCluster(group, 20);
  });
  await act(async () => {
    pending[1]!({
      mapItems: [
        {
          kind: "centre",
          id: "second",
          name: "Second",
          address: "A",
          coordinate: group.coordinate,
          distanceKm: 1,
          region: "CENTRAL",
        },
      ],
      groupCount: 45,
      hasMore: true,
    });
    await second;
  });
  await act(async () => {
    pending[0]!({ mapItems: [], groupCount: 45, hasMore: true });
    await first;
  });
  expect(discovery.clusterSelection?.items[0]?.id).toBe("second");
  expect(discovery.clusterSelection?.offset).toBe(20);
  let third!: Promise<void>;
  act(() => {
    third = discovery.loadCluster(group, 40);
  });
  act(() =>
    discovery.setFilters({ ...discovery.filters, keyword: "different" }),
  );
  await act(async () => {
    pending[2]!({ mapItems: [], groupCount: 45, hasMore: false });
    await third;
  });
  expect(discovery.clusterSelection).toBeNull();
});

it("submitting centre keywords never resolves a draft search-area address", async () => {
  mountBrowse();
  await act(async () => discovery.search());
  fireEvent.click(screen.getByRole("button", { name: /^Filters/ }));
  fireEvent.change(screen.getByRole("textbox", { name: /^Centre search/ }), {
    target: { value: "River" },
  });
  act(() =>
    discovery.setFilters({
      ...discovery.filters,
      location: "Unsubmitted OneMap address",
    }),
  );
  mocks.request.mockClear();
  fireEvent.submit(
    screen.getByRole("button", { name: "Search centres" }).closest("form")!,
  );
  await waitFor(() => expect(mocks.request).toHaveBeenCalled());
  expect(
    mocks.request.mock.calls.every(
      ([path]) => !path.startsWith("/maps/search"),
    ),
  ).toBe(true);
  expect(mocks.request).toHaveBeenCalledWith(
    expect.stringContaining("keyword=River"),
  );
});

it("refreshes viewport bounds on resize without changing origin or creating a pan prompt", () => {
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  const before = discovery.point,
    instance = mocks.map.mock.results[0]!.value;
  instance.getBounds = () => ({
    getWest: () => 103.7,
    getEast: () => 103.9,
    getSouth: () => 1.2,
    getNorth: () => 1.4,
  });
  act(() => mocks.resize());
  expect(discovery.mapView?.bounds).toEqual({
    west: 103.7,
    east: 103.9,
    south: 1.2,
    north: 1.4,
  });
  expect(discovery.point).toEqual(before);
  expect(discovery.point).toEqual({ latitude: 1.3521, longitude: 103.8198 });
});

it("closes the chooser with Escape and restores keyboard focus to its trigger", async () => {
  mountBrowse();
  render(<button>Open test group</button>);
  await act(async () => discovery.search());
  const trigger = screen.getByRole("button", { name: "Open test group" });
  trigger.focus();
  mocks.request.mockResolvedValue({
    mapItems: [],
    groupCount: 2,
    hasMore: false,
  });
  await act(async () =>
    discovery.loadCluster({
      kind: "cluster",
      id: "test",
      label: "Nearby centres",
      count: 2,
      coordinate: discovery.point,
      bounds: { west: 103.8, east: 103.8, south: 1.3, north: 1.3 },
      zoom: 18,
    }),
  );
  const close = screen.getByRole("button", { name: "Close" });
  expect(document.activeElement).toBe(close);
  fireEvent.keyDown(close, { key: "Escape" });
  expect(discovery.clusterSelection).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it("expands dispersed two-centre regions once and skips tightly packed regions", () => {
  const region = {
    kind: "cluster" as const,
    id: "region:CENTRAL",
    label: "CENTRAL",
    count: 72,
    coordinate: { latitude: 1.35, longitude: 103.82 },
    bounds: { west: 103.8, east: 103.84, south: 1.3, north: 1.4 },
    zoom: 9,
  };
  expect(shouldExpandArea(region)).toBe(true);
  expect(
    shouldExpandArea({ ...region, id: "grid:12:CENTRAL:1:2", zoom: 12 }),
  ).toBe(false);
  expect(shouldExpandArea({ ...region, count: 2 })).toBe(true);
  expect(
    shouldExpandArea({ ...region, id: "grid:9:UNKNOWN:1:2", count: 2 }),
  ).toBe(true);
  expect(shouldExpandArea({ ...region, count: 1 })).toBe(false);
  expect(
    shouldExpandArea({
      ...region,
      bounds: { west: 103.82, east: 103.82, south: 1.35, north: 1.35 },
    }),
  ).toBe(false);
});

it("retains the existing centre after denied, unsupported or invalid device location", async () => {
  render(
    <DiscoveryProvider>
      <MapProbe />
    </DiscoveryProvider>,
  );
  await useDevice();
  vi.stubGlobal("navigator", {
    geolocation: {
      getCurrentPosition: (
        _success: PositionCallback,
        failure: PositionErrorCallback,
      ) => failure({ code: 1 } as GeolocationPositionError),
    },
  });
  await act(async () => discovery.locateDevice());
  expect(discovery.point).toEqual({ latitude: 1.3, longitude: 103.9 });
  expect(discovery.error).toContain("permission denied");
  await useDevice(50, 0);
  expect(discovery.point).toEqual({ latitude: 1.3, longitude: 103.9 });
  await useDevice(NaN, 103.8);
  expect(discovery.point).toEqual({ latitude: 1.3, longitude: 103.9 });
  vi.stubGlobal("navigator", {});
  await act(async () => discovery.locateDevice());
  expect(discovery.error).toContain("does not support location");
  expect(discovery.point).toEqual({ latitude: 1.3, longitude: 103.9 });
});
