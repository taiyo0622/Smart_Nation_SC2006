import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "./AuthContext";
import { ApiError } from "../api";
import type {
  CentreDetails,
  CentreProviderDetails,
  PlacesSnapshot,
} from "../types";

type ProviderState = CentreProviderDetails["providerState"] | "NOT_REQUESTED";
const Context = createContext<ReturnType<typeof useDetails> | undefined>(
  undefined,
);

/** Public route-scoped reads; shared cart/timetable/conversation state stays in its existing providers. */
export function CentreDetailsProvider({
  id,
  placeId,
  children,
}: {
  id?: string | undefined;
  placeId?: string | undefined;
  children: ReactNode;
}) {
  return (
    <State key={`${id ?? ""}:${placeId ?? ""}`} id={id} placeId={placeId}>
      {children}
    </State>
  );
}
function State({
  id,
  placeId,
  children,
}: {
  id?: string | undefined;
  placeId?: string | undefined;
  children: ReactNode;
}) {
  return (
    <Context.Provider value={useDetails(id, placeId)}>
      {children}
    </Context.Provider>
  );
}
function useDetails(id?: string, placeId?: string) {
  const { api } = useAuth();
  const [details, setDetails] = useState<CentreDetails | null>(null);
  const [snapshot, setSnapshot] = useState<PlacesSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [providerState, setProviderState] =
    useState<ProviderState>("NOT_REQUESTED");
  const [providerLoading, setProviderLoading] = useState(false);
  const [providerError, setProviderError] = useState("");
  const epoch = useRef(0),
    localFlight = useRef<AbortController | null>(null),
    providerFlight = useRef<AbortController | null>(null);

  async function retryProvider(current = epoch.current) {
    if (providerFlight.current) return;
    const flight = new AbortController();
    providerFlight.current = flight;
    setProviderLoading(true);
    setProviderError("");
    try {
      const value: CentreProviderDetails = placeId
        ? {
            snapshot: await api.request<PlacesSnapshot>(
              `/centres/places/${encodeURIComponent(placeId)}`,
              { signal: flight.signal },
            ),
            providerState: "AVAILABLE",
            retryAvailable: true,
          }
        : await api.request<CentreProviderDetails>(
            `/centres/${encodeURIComponent(id ?? "")}/provider-details`,
            { signal: flight.signal },
          );
      if (current !== epoch.current || flight.signal.aborted) return;
      setProviderState(value.providerState);
      // Failed refreshes retain the last successful, explicitly dated snapshot.
      if (value.snapshot) setSnapshot(value.snapshot);
      else if (value.providerState === "NOT_LINKED") setSnapshot(null);
    } catch (failure) {
      if (current !== epoch.current || flight.signal.aborted) return;
      if (failure instanceof ApiError && failure.status === 404 && !placeId) {
        setDetails(null);
        setSnapshot(null);
        setNotFound(true);
        setError("This centre is no longer publicly available.");
      } else {
        setProviderState(
          failure instanceof ApiError &&
            failure.code === "PLACES_NOT_CONFIGURED"
            ? "NOT_CONFIGURED"
            : "UNAVAILABLE",
        );
        setProviderError(
          "Provider information could not be refreshed. Try again when your connection is available.",
        );
      }
    } finally {
      if (current === epoch.current && !flight.signal.aborted) {
        setProviderLoading(false);
        if (placeId) setLoading(false);
      }
      if (providerFlight.current === flight) providerFlight.current = null;
    }
  }
  async function reload() {
    if (localFlight.current || (placeId && providerFlight.current)) return;
    setError("");
    setNotFound(false);
    if (placeId) {
      await retryProvider();
      return;
    }
    const current = epoch.current,
      flight = new AbortController();
    localFlight.current = flight;
    setProviderLoading(false);
    setProviderError("");
    setLoading(true);
    try {
      const value = await api.request<CentreDetails>(
        `/centres/${encodeURIComponent(id ?? "")}?includeProvider=false`,
        { signal: flight.signal },
      );
      if (current !== epoch.current || flight.signal.aborted) return;
      setDetails(value);
      setSnapshot(value.snapshot);
      setProviderState(value.centre.place_id ? "NOT_REQUESTED" : "NOT_LINKED");
      setLoading(false);
      if (value.centre.place_id) void retryProvider(current);
    } catch (failure) {
      if (current !== epoch.current || flight.signal.aborted) return;
      setNotFound(failure instanceof ApiError && failure.status === 404);
      setError(
        failure instanceof ApiError && failure.status === 404
          ? "This centre is not publicly available."
          : "Unable to load centre information. Check your connection and retry.",
      );
    } finally {
      if (current === epoch.current && !flight.signal.aborted)
        setLoading(false);
      if (localFlight.current === flight) localFlight.current = null;
    }
  }
  useEffect(() => {
    void reload();
    return () => {
      epoch.current++;
      localFlight.current?.abort();
      localFlight.current = null;
      providerFlight.current?.abort();
      providerFlight.current = null;
    };
  }, [api, id, placeId]);
  return {
    details,
    snapshot,
    loading,
    error,
    notFound,
    providerState,
    providerLoading,
    providerError,
    reload,
    retryProvider: () => retryProvider(),
    providerOnly: !!placeId,
    placeId,
  };
}
export function useCentreDetails() {
  const state = useContext(Context);
  if (!state)
    throw new Error("useCentreDetails requires CentreDetailsProvider");
  return state;
}
