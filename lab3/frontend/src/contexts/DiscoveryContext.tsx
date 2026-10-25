import type { MapCluster, MapCentre } from "../../../src/domain/mapClusters";
import {
  foundUsingData,
  type FoundUsingSnapshot,
} from "../../../src/domain/shortlistContext";
import {
  createContext,
  useCallback,
  useEffect,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "./AuthContext";
import type {
  Coordinate,
  DiscoveryResult,
  MapAddress,
  SearchFilters,
} from "../types";
import type { RegionBoundaryCollection } from "../../../src/domain/regionBoundaries";

import {
  straightLineKm,
  validMapPoint,
  type DiscoveryMapView,
} from "../mapLocation";

interface ClusterSelection {
  label: string;
  group: MapCluster;
  items: MapCentre[];
  total: number;
  offset: number;
  hasMore: boolean;
  loading: boolean;
  error: string;
}
interface DiscoveryContextValue {
  clusterSelection: ClusterSelection | null;
  loadCluster(group: MapCluster, offset?: number): Promise<void>;
  closeCluster(): void;
  mapView: DiscoveryMapView | null;
  pendingMapPoint: Coordinate | null;
  frameVersion: number;
  updateMapView(view: DiscoveryMapView, panned: boolean): void;
  searchMapArea(): Promise<void>;
  filters: SearchFilters;
  setFilters(filters: SearchFilters): void;
  result: DiscoveryResult | null;
  resultContext: FoundUsingSnapshot | null;
  point: Coordinate;
  hasSearchLocation: boolean;
  radiusKm: number;
  setRadiusKm(value: number): void;
  busy: boolean;
  error: string;
  addresses: MapAddress[];
  boundaries: RegionBoundaryCollection | null;
  boundaryLoading: boolean;
  boundaryError: string;
  retryBoundaries(): void;
  search(point?: Coordinate): Promise<void>;
  locate(): Promise<void>;
  locateDevice(): void;
  selectAddress(address: MapAddress): Promise<void>;
  clear(): void;
}
export interface DiscoveryProviderProps {
  children: ReactNode;
}
const defaults: SearchFilters = {
  location: "",
  keyword: "",
  level: "",
  subject: "",
  region: "",
  maxFee: "",
};
const origin: Coordinate = { latitude: 1.3521, longitude: 103.8198 };
const Context = createContext<DiscoveryContextValue | undefined>(undefined);

/** Keep guest filters/map position alive when navigating to details or account access. */
export function DiscoveryProvider({ children }: DiscoveryProviderProps) {
  const { api } = useAuth();
  const apiRef = useRef(api);
  apiRef.current = api;
  const [clusterSelection, setClusterSelection] =
    useState<ClusterSelection | null>(null);
  const memberVersion = useRef(0);
  const lastMapQuery = useRef("");
  const closeCluster = useCallback(() => {
    ++memberVersion.current;
    setClusterSelection(null);
  }, []);
  const loadCluster = useCallback(async (group: MapCluster, offset = 0) => {
    const version = ++memberVersion.current;
    setClusterSelection({
      label: group.label,
      group,
      items: [],
      total: group.count,
      offset,
      hasMore: false,
      loading: true,
      error: "",
    });
    const query = new URLSearchParams(lastMapQuery.current);
    query.set("group", group.id);
    query.set("zoom", String(group.zoom));
    query.set("offset", String(offset));
    try {
      const response = await apiRef.current.request<DiscoveryResult>(
        `/centres/map?${query}`,
      );
      if (version !== memberVersion.current) return;
      setClusterSelection({
        label: group.label,
        group,
        items: (response.mapItems ?? []).filter(
          (item): item is MapCentre => item.kind === "centre",
        ),
        total: response.groupCount ?? 0,
        offset,
        hasMore: !!response.hasMore,
        loading: false,
        error: "",
      });
    } catch (error) {
      if (version === memberVersion.current)
        setClusterSelection({
          label: group.label,
          group,
          items: [],
          total: group.count,
          offset,
          hasMore: false,
          loading: false,
          error:
            error instanceof Error
              ? error.message
              : "Centres unavailable. Retry.",
        });
    }
  }, []);
  const [mapView, setMapView] = useState<DiscoveryMapView | null>(null);
  const mapViewRef = useRef<DiscoveryMapView | null>(null);
  const [pendingMapPoint, setPendingMapPoint] = useState<Coordinate | null>(
    null,
  );
  const [frameVersion, setFrameVersion] = useState(0);
  const [filters, updateFilters] = useState<SearchFilters>(defaults);
  const filterRef = useRef(defaults);
  const pointRef = useRef(origin);
  const selectedAddress = useRef("");
  const [radiusKm, updateRadius] = useState(5);
  const radiusRef = useRef(5);
  const [resetVersion, setResetVersion] = useState(0);
  const [resultContext, setResultContext] = useState<FoundUsingSnapshot | null>(
    null,
  );
  const [result, setResult] = useState<DiscoveryResult | null>(null);
  const [point, setPoint] = useState(origin);
  const [hasSearchLocation, setHasSearchLocation] = useState(false);
  const [addresses, setAddresses] = useState<MapAddress[]>([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const requestVersion = useRef(0);
  const searchTimer = useRef<number | null>(null);
  const [boundaries, setBoundaries] = useState<RegionBoundaryCollection | null>(
    null,
  );
  const [boundaryLoading, setBoundaryLoading] = useState(false);
  const [boundaryError, setBoundaryError] = useState("");
  const [boundaryAttempt, setBoundaryAttempt] = useState(0);
  const hasRegion = !!filters.region;

  const updateMapView = useCallback(
    (view: DiscoveryMapView, panned: boolean) => {
      if (!validMapPoint(view.centre) || !Number.isFinite(view.zoom)) return;
      if (panned && !filterRef.current.region)
        setPendingMapPoint(
          straightLineKm(view.centre, pointRef.current) >= 0.05
            ? view.centre
            : null,
        );
      if (JSON.stringify(mapViewRef.current) === JSON.stringify(view)) return;
      const previous = mapViewRef.current;
      if (panned || (previous && previous.zoom !== view.zoom)) closeCluster();
      mapViewRef.current = view;
      setMapView(view);
    },
    [],
  );
  async function searchMapArea() {
    const view = mapViewRef.current;
    if (filterRef.current.region || !view || !validMapPoint(view.centre))
      return;
    setFilters({ ...filterRef.current, location: "" });
    selectedAddress.current = "";
    setPendingMapPoint(null);
    await search(view.centre, true);
  }

  /** Invalidate in-flight reads immediately, not after the debounce fires.
   * Address typing is only a query draft; other fields change the search scope. */
  function setFilters(next: SearchFilters) {
    closeCluster();
    const previous = filterRef.current;
    filterRef.current = next;
    updateFilters(next);
    if (next.region !== previous.region) setPendingMapPoint(null);
    if (next.location !== previous.location) {
      selectedAddress.current = "";
      setAddresses([]);
    }
    ++requestVersion.current;
    setBusy(false);
    setError("");
    if (
      ["keyword", "level", "subject", "region", "maxFee"].some(
        (key) =>
          next[key as keyof SearchFilters] !==
          previous[key as keyof SearchFilters],
      )
    ) {
      setResult(null);
      setBusy(true);
    }
  }

  /** Match API limits and retain the chosen radius when region mode disables it. */
  function setRadiusKm(value: number) {
    if (
      !Number.isInteger(value) ||
      value < 1 ||
      value > 20 ||
      value === radiusRef.current ||
      filterRef.current.region
    )
      return;
    closeCluster();
    setPendingMapPoint(null);
    radiusRef.current = value;
    updateRadius(value);
    ++requestVersion.current;
    setResult(null);
    setBusy(true);
    setError("");
  }

  /** Search on mount and automatically apply non-address controls. A short
   * debounce coalesces slider/fee edits; cleanup prevents abandoned requests. */
  useEffect(() => {
    setBusy(true);
    const timer = window.setTimeout(
      () => void search(undefined, true, true),
      300,
    );
    searchTimer.current = timer;
    return () => {
      window.clearTimeout(timer);
      ++requestVersion.current;
    };
  }, [
    filters.keyword,
    filters.level,
    filters.subject,
    filters.region,
    filters.maxFee,
    radiusKm,
    resetVersion,
    mapView?.zoom,
    mapView?.bounds?.west,
    mapView?.bounds?.east,
    mapView?.bounds?.south,
    mapView?.bounds?.north,
  ]);

  /**
   * Fetch runtime geometry only when a region is selected; retain the five-region
   * response in context across navigation. Overlay failure never blocks discovery.
   * Discard late responses after clearing filters/unmounting, and allow explicit retry.
   */
  useEffect(() => {
    if (!hasRegion) {
      setBoundaryLoading(false);
      return;
    }
    if (boundaries) return;
    let alive = true;
    setBoundaryLoading(true);
    setBoundaryError("");
    void (async () => {
      try {
        const response =
          await api.request<RegionBoundaryCollection>("/maps/boundaries");
        if (alive) setBoundaries(response);
      } catch (failure) {
        if (alive)
          setBoundaryError(
            failure instanceof Error
              ? failure.message
              : "Region highlight unavailable; retry.",
          );
      } finally {
        if (alive) setBoundaryLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [api, hasRegion, boundaries, boundaryAttempt]);

  /** Use the latest context snapshot, even for same-event address selection.
   * Remove old results before fetching; a late response never changes newer scope. */
  async function search(
    requestedPoint?: Coordinate,
    preserveView = false,
    detailOnly = false,
  ) {
    if (searchTimer.current !== null) {
      window.clearTimeout(searchTimer.current);
      searchTimer.current = null;
    }
    const nextPoint = requestedPoint ?? pointRef.current;
    const currentFilters = structuredClone(filterRef.current);
    const requestedRadius = radiusRef.current;
    const locationLabel =
      currentFilters.location === selectedAddress.current
        ? currentFilters.location || null
        : null;
    if (requestedPoint) {
      pointRef.current = requestedPoint;
      setPoint(requestedPoint);
      setHasSearchLocation(true);
      setPendingMapPoint(null);
      if (!preserveView) setFrameVersion((version) => version + 1);
    }
    const version = ++requestVersion.current;
    setBusy(true);
    setError("");
    if (!detailOnly) setResult(null);
    setAddresses([]);
    try {
      const query = new URLSearchParams({
        latitude: String(nextPoint.latitude),
        longitude: String(nextPoint.longitude),
        radiusKm: String(requestedRadius),
      });
      for (const key of [
        "keyword",
        "level",
        "subject",
        "region",
        "maxFee",
      ] as const) {
        const value = currentFilters[key].trim();
        if (value) query.set(key, value);
      }
      const view = mapViewRef.current;
      query.set(
        "zoom",
        String(Math.max(9, Math.min(18, Math.floor(view?.zoom ?? 9)))),
      );
      if (view?.bounds)
        for (const [key, value] of Object.entries(view.bounds))
          query.set(key, String(value));
      const response = await api.request<DiscoveryResult>(
        `/centres/map?${query}`,
      );
      if (requestVersion.current === version) {
        lastMapQuery.current = query.toString();
        const applied = foundUsingData.safeParse({
          source: "DISCOVERY",
          level: currentFilters.level || null,
          subject: currentFilters.subject || null,
          region: currentFilters.region || null,
          maxHourlyFee: currentFilters.maxFee
            ? Number(currentFilters.maxFee)
            : null,
          scope: currentFilters.region
            ? { kind: "REGION", region: currentFilters.region }
            : {
                kind: "RADIUS",
                ...(response.mapCentre ?? nextPoint),
                radiusKm: response.radiusKm ?? requestedRadius,
              },
          locationLabel: currentFilters.region ? null : locationLabel,
        });
        setResultContext(applied.success ? applied.data : null);
        setResult(response);
      }
    } catch (failure) {
      if (requestVersion.current === version)
        setError(
          failure instanceof Error ? failure.message : "Search unavailable",
        );
    } finally {
      if (requestVersion.current === version) setBusy(false);
    }
  }
  async function locate() {
    if (searchTimer.current !== null) window.clearTimeout(searchTimer.current);
    const current = filterRef.current;
    if (
      current.region ||
      !current.location.trim() ||
      current.location === selectedAddress.current
    ) {
      setAddresses([]);
      await search();
      return;
    }
    const version = ++requestVersion.current;
    setBusy(true);
    setError("");
    try {
      const response = await api.request<{ results: MapAddress[] }>(
        `/maps/search?q=${encodeURIComponent(current.location)}`,
      );
      if (version !== requestVersion.current) return;
      setAddresses(response.results);
      if (!response.results.length)
        setError(
          "No address found. Try a Singapore postal code or another place name.",
        );
    } catch (failure) {
      if (version !== requestVersion.current) return;
      setError(
        failure instanceof Error
          ? failure.message
          : "Address search unavailable",
      );
    } finally {
      if (version === requestVersion.current) setBusy(false);
    }
  }
  async function selectAddress(address: MapAddress) {
    setAddresses([]);
    setFilters({ ...filterRef.current, location: address.address });
    selectedAddress.current = address.address;
    await search(address);
  }

  /** Only an explicit click requests device permission. Scope changes/clear
   * invalidate a delayed permission callback so it cannot restore an old search. */
  function locateDevice() {
    if (searchTimer.current !== null) window.clearTimeout(searchTimer.current);
    const version = ++requestVersion.current;
    setError("");
    if (!navigator.geolocation) {
      setError(
        "Your browser does not support location. Search an address instead.",
      );
      setBusy(false);
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (version !== requestVersion.current) return;
        const next = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        if (
          next.latitude < 1.14 ||
          next.latitude > 1.5 ||
          next.longitude < 103.5 ||
          next.longitude > 104.5
        ) {
          setError("Please choose a location in Singapore.");
          setBusy(false);
          return;
        }
        setFilters({ ...filterRef.current, location: "" });
        void search(next);
      },
      () => {
        if (version !== requestVersion.current) return;
        setError(
          "Location unavailable or permission denied. Search an address instead.",
        );
        setBusy(false);
      },
      { timeout: 10000 },
    );
  }
  function clear() {
    closeCluster();
    setPendingMapPoint(null);
    setFrameVersion((version) => version + 1);
    ++requestVersion.current;
    setFilters(defaults);
    filterRef.current = defaults;
    pointRef.current = origin;
    selectedAddress.current = "";
    radiusRef.current = 5;
    updateRadius(5);
    setResetVersion((version) => version + 1);
    setAddresses([]);
    setError("");
    setBusy(false);
    setResult(null);
    setPoint(origin);
    setHasSearchLocation(false);
  }
  return (
    <Context.Provider
      value={{
        clusterSelection,
        loadCluster,
        closeCluster,
        mapView,
        pendingMapPoint,
        frameVersion,
        updateMapView,
        searchMapArea,
        filters,
        setFilters,
        result,
        resultContext,
        point,
        hasSearchLocation,
        radiusKm,
        setRadiusKm,
        busy,
        error,
        addresses,
        boundaries,
        boundaryLoading,
        boundaryError,
        retryBoundaries: () => setBoundaryAttempt((attempt) => attempt + 1),
        search,
        locate,
        locateDevice,
        selectAddress,
        clear,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useDiscovery(): DiscoveryContextValue {
  const value = useContext(Context);
  if (!value) throw new Error("useDiscovery must be inside DiscoveryProvider");
  return value;
}
