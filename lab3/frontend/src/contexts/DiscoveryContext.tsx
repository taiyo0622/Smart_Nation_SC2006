import {
  createContext,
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

interface DiscoveryContextValue {
  filters: SearchFilters;
  setFilters(filters: SearchFilters): void;
  result: DiscoveryResult | null;
  point: Coordinate;
  busy: boolean;
  error: string;
  addresses: MapAddress[];
  boundaries: RegionBoundaryCollection | null;
  boundaryLoading: boolean;
  boundaryError: string;
  retryBoundaries(): void;
  search(point?: Coordinate): Promise<void>;
  locate(): Promise<void>;
  selectAddress(address: MapAddress): Promise<void>;
  clear(): void;
}
export interface DiscoveryProviderProps {
  children: ReactNode;
}
const defaults: SearchFilters = {
  location: "",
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
  const [filters, setFilters] = useState<SearchFilters>(defaults);
  const [result, setResult] = useState<DiscoveryResult | null>(null);
  const [point, setPoint] = useState(origin);
  const [addresses, setAddresses] = useState<MapAddress[]>([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const requestVersion = useRef(0);
  const [boundaries, setBoundaries] = useState<RegionBoundaryCollection | null>(
    null,
  );
  const [boundaryLoading, setBoundaryLoading] = useState(false);
  const [boundaryError, setBoundaryError] = useState("");
  const [boundaryAttempt, setBoundaryAttempt] = useState(0);
  const hasRegion = !!filters.region;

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

  /** Ignore stale results; failure retains previous map/results and the current draft. */
  async function search(nextPoint = point) {
    const version = ++requestVersion.current;
    setBusy(true);
    setError("");
    try {
      const query = new URLSearchParams({
        latitude: String(nextPoint.latitude),
        longitude: String(nextPoint.longitude),
      });
      for (const key of ["level", "subject", "region", "maxFee"] as const)
        if (filters[key]) query.set(key, filters[key]);
      const response = await api.request<DiscoveryResult>(`/centres?${query}`);
      if (requestVersion.current === version) {
        setResult(response);
        setPoint(nextPoint);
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
    if (!filters.location.trim()) {
      setAddresses([]);
      await search();
      return;
    }
    const version = ++requestVersion.current;
    setBusy(true);
    setError("");
    try {
      const response = await api.request<{ results: MapAddress[] }>(
        `/maps/search?q=${encodeURIComponent(filters.location)}`,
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
    setFilters({ ...filters, location: address.address });
    await search(address);
  }
  function clear() {
    ++requestVersion.current;
    setFilters(defaults);
    setAddresses([]);
    setError("");
    setBusy(false);
    setResult(null);
    setPoint(origin);
  }
  return (
    <Context.Provider
      value={{
        filters,
        setFilters,
        result,
        point,
        busy,
        error,
        addresses,
        boundaries,
        boundaryLoading,
        boundaryError,
        retryBoundaries: () => setBoundaryAttempt((attempt) => attempt + 1),
        search,
        locate,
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
