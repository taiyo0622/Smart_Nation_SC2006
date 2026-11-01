import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError } from "../api";
import { useAuth } from "./AuthContext";
import type { CentreDetails } from "../types";

const Context = createContext<ReturnType<typeof useDetails> | undefined>(
  undefined,
);

/** Public route-scoped local reads; provider details are not requested by the UI. */
export function CentreDetailsProvider({
  id,
  children,
}: {
  id?: string | undefined;
  children: ReactNode;
}) {
  return (
    <State key={id ?? ""} id={id}>
      {children}
    </State>
  );
}

function State({
  id,
  children,
}: {
  id?: string | undefined;
  children: ReactNode;
}) {
  return <Context.Provider value={useDetails(id)}>{children}</Context.Provider>;
}

function useDetails(id?: string) {
  const { api } = useAuth();
  const [details, setDetails] = useState<CentreDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);
  const epoch = useRef(0);
  const flight = useRef<AbortController | null>(null);

  const reload = useCallback(async () => {
    if (flight.current) return;
    const current = epoch.current;
    const request = new AbortController();
    flight.current = request;
    setError("");
    setNotFound(false);
    setLoading(true);
    try {
      const value = await api.request<CentreDetails>(
        `/centres/${encodeURIComponent(id ?? "")}?includeProvider=false`,
        { signal: request.signal },
      );
      if (current !== epoch.current || request.signal.aborted) return;
      setDetails(value);
    } catch (failure) {
      if (current !== epoch.current || request.signal.aborted) return;
      setNotFound(failure instanceof ApiError && failure.status === 404);
      setError(
        failure instanceof ApiError && failure.status === 404
          ? "This centre is not publicly available."
          : "Unable to load centre information. Check your connection and retry.",
      );
    } finally {
      if (current === epoch.current && !request.signal.aborted)
        setLoading(false);
      if (flight.current === request) flight.current = null;
    }
  }, [api, id]);

  useEffect(() => {
    void reload();
    return () => {
      epoch.current++;
      flight.current?.abort();
      flight.current = null;
    };
  }, [reload]);

  return { details, loading, error, notFound, reload };
}

export function useCentreDetails() {
  const state = useContext(Context);
  if (!state)
    throw new Error("useCentreDetails requires CentreDetailsProvider");
  return state;
}
