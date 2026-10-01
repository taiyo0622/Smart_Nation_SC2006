import {
  createContext,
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

interface DiscoveryContextValue {
  filters: SearchFilters;
  setFilters(filters: SearchFilters): void;
  result: DiscoveryResult | null;
  point: Coordinate;
  busy: boolean;
  error: string;
  addresses: MapAddress[];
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
