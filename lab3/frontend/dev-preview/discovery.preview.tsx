import {
  clusterMapCentres,
  boundsOf,
  intersects,
  type MapCentre,
} from "../../src/domain/mapClusters";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Routes, Route, Link } from "react-router-dom";
import { AuthPreviewContext } from "../src/contexts/AuthContext";
import {
  DiscoveryProvider,
  useDiscovery,
} from "../src/contexts/DiscoveryContext";
import { BrowsePage } from "../src/pages/BrowsePage";
import { straightLineKm } from "../src/mapLocation";
import "../src/styles.css";

function ViewportReadout() {
  const [size, setSize] = useState("");
  const { point, hasSearchLocation } = useDiscovery();
  useEffect(() => {
    const read = () =>
      setSize(
        `${window.innerWidth}px viewport · ${document.documentElement.clientWidth}/${document.documentElement.scrollWidth}px content`,
      );
    const observer = new ResizeObserver(read);
    observer.observe(document.body);
    read();
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <p aria-label="Preview width check">{size}</p>
      <p aria-label="Synthetic search centre">
        {hasSearchLocation ? "Device" : "Reference"} centre: {point.latitude},{" "}
        {point.longitude}
      </p>
    </>
  );
}
const state = new URLSearchParams(location.search).get("state");
const device = new URLSearchParams(location.search).get("device");
if (device === "success" || device === "denied") {
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition(
        success: PositionCallback,
        failure: PositionErrorCallback,
      ) {
        if (device === "denied")
          failure({ code: 1 } as GeolocationPositionError);
        else
          success({
            coords: { latitude: 1.3345, longitude: 103.849 },
          } as GeolocationPosition);
      },
    },
  });
}
const people = Array.from({ length: 72 }, (_, i) => ({
  id: `synthetic-${i}`,
  name:
    i < 45
      ? `River Learning ${String(i + 1).padStart(2, "0")}`
      : `Nearby Learning ${i + 1}`,
  address: "Fictional centre address",
  region: "CENTRAL",
  coordinate: {
    latitude: i < 45 ? 1.3521 : 1.3521 + (i - 44) * 0.001,
    longitude: 103.8198,
  },
  distanceKm: 0,
  kind: "centre" as const,
}));
// Representative coordinates only; these fictional records never enter a database.
const areaSamples = [
  {
    kind: "centre" as const,
    id: "sample-toa-payoh",
    name: "Toa Payoh sample centre",
    address: "Fictional Toa Payoh test listing",
    region: "CENTRAL",
    coordinate: { latitude: 1.3345, longitude: 103.849 },
    distanceKm: 0,
  },
  {
    kind: "centre" as const,
    id: "sample-tiong-bahru",
    name: "Tiong Bahru sample centre",
    address: "Fictional Tiong Bahru test listing",
    region: "CENTRAL",
    coordinate: { latitude: 1.286, longitude: 103.827 },
    distanceKm: 0,
  },
];
const api = {
  async request(path: string) {
    if (path.startsWith("/maps/boundaries"))
      return { type: "FeatureCollection", features: [] };
    if (!path.startsWith("/centres/map?"))
      throw new Error("Synthetic preview route unavailable");
    if (state === "error")
      throw new Error("Synthetic search unavailable. Retry or adjust filters.");
    const q = new URLSearchParams(path.split("?")[1]);
    const point = {
      latitude: Number(q.get("latitude")),
      longitude: Number(q.get("longitude")),
    };
    const radius = Number(q.get("radiusKm")),
      zoom = Number(q.get("zoom"));
    const keyword = (q.get("keyword") ?? "").toLowerCase();
    const eligible: MapCentre[] =
      state === "empty"
        ? []
        : (state === "two-areas" ? areaSamples : people)
            .filter(
              (p) =>
                (!keyword ||
                  `${p.name} ${p.address}`.toLowerCase().includes(keyword)) &&
                (!q.get("region") || q.get("region") === p.region) &&
                (q.get("region") ||
                  straightLineKm(point, p.coordinate) <= radius),
            )
            .map((p) => ({
              ...p,
              distanceKm: straightLineKm(point, p.coordinate),
            }));
    const groups = clusterMapCentres(eligible, zoom);
    const viewport = {
      west: Number(q.get("west") ?? 103.5),
      east: Number(q.get("east") ?? 104.5),
      south: Number(q.get("south") ?? 1.14),
      north: Number(q.get("north") ?? 1.5),
    };
    const visible = groups.filter((g) =>
      intersects(boundsOf(g.members), viewport),
    );
    const selected = groups.find((g) => g.item.id === q.get("group"));
    const offset = Number(q.get("offset") ?? 0);
    return {
      mapCentre: point,
      radiusKm: radius,
      searchScope: q.get("region") ? "REGION" : "RADIUS",
      centres: [],
      livePlaces: [],
      providerState: "NOT_REQUESTED",
      regionProviderState: "AVAILABLE",
      totalCount: eligible.length,
      visibleCount: visible.reduce((n, g) => n + g.members.length, 0),
      mapItems: selected
        ? selected.members.slice(offset, offset + 20)
        : visible.map((g) => g.item),
      groupCount: selected?.members.length ?? null,
      hasMore: !!selected && offset + 20 < selected.members.length,
      truncated: false,
      empty: eligible.length === 0,
    };
  },
};
const width = Number(new URLSearchParams(location.search).get("width"));
createRoot(document.getElementById("root")!).render(
  width ? (
    <iframe
      title="Responsive discovery preview"
      src="./discovery.html?embedded=1"
      style={{ width, height: 900, border: 0, display: "block" }}
    />
  ) : (
    <AuthPreviewContext.Provider
      value={{ api, account: null, loading: false } as never}
    >
      <MemoryRouter>
        <DiscoveryProvider>
          <main className="main-container explorer-container">
            <ViewportReadout />
            <p>
              Synthetic discovery preview · fictional listings · no database,
              account or routing requests.{" "}
              {device
                ? "Device location is simulated."
                : "Public map tiles may load."}
            </p>
            <Routes>
              <Route path="/" element={<BrowsePage />} />
              <Route
                path="/centres/:id"
                element={
                  <>
                    <h1>Centre details preview</h1>
                    <Link to="/">Back to discovery</Link>
                  </>
                }
              />
            </Routes>
          </main>
        </DiscoveryProvider>
      </MemoryRouter>
    </AuthPreviewContext.Provider>
  ),
);
