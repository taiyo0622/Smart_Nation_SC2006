import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError } from "../api";
import { useAuth } from "./AuthContext";
import { useChildren } from "./ChildContext";
import { useDiscovery } from "./DiscoveryContext";
import type { MatchResult } from "../../../src/domain/types";
import { regions, type Preferences, type MapAddress } from "../types";
import type { PreferenceData } from "../../../src/domain/validation";

export type PreferenceDraft = PreferenceData;
export interface MatchingResponse {
  resultSetId: string;
  matches: MatchResult[];
  nonMatches: MatchResult[];
  counts: { matches: number; nonMatches: number };
  rankingPriorities: string[];
  providerState: string;
}
export interface PreferenceProviderProps {
  children: ReactNode;
}
interface PreferenceContextValue {
  draft: PreferenceDraft;
  setDraft(draft: PreferenceDraft): void;
  busy: boolean;
  error: string;
  message: string;
  loaded: boolean;
  dirty: boolean;
  save(): Promise<boolean>;
  originQuery: string;
  setOriginQuery(query: string): void;
  originResults: MapAddress[];
  lookupOrigin(): Promise<void>;
  chooseOrigin(address: MapAddress): void;
  removeOrigin(): void;
  result: MatchingResponse | null;
  matchBusy: boolean;
  matchError: string;
  stale: boolean;
  rankingPending: boolean;
  ensureMatches(fresh?: boolean): Promise<void>;
  retryRanking(): Promise<void>;
  retryLoad(): void;
}
const Context = createContext<PreferenceContextValue | undefined>(undefined);
const defaults = (subject = "MATHEMATICS"): PreferenceDraft => ({
  subject: subject as PreferenceDraft["subject"],
  budget: 50,
  budgetUnit: "HOURLY",
  preferredRegions: [...regions],
  availabilitySlots: [{ day: "TUESDAY", startTime: "16:00", endTime: "18:00" }],
  origin: null,
  primaryTransportMode: "PUBLIC_TRANSPORT",
  comparisonModes: ["PUBLIC_TRANSPORT", "CAR", "BUS"],
  rankingPriorities: ["MONTHLY_FEE"],
});

/** Compare eligibility only: presentation priorities must never force classification. */
function eligibility(value: PreferenceDraft) {
  const { rankingPriorities: _priorities, ...inputs } = value;
  return JSON.stringify(inputs);
}
const copy = (value: PreferenceDraft): PreferenceDraft =>
  structuredClone(value);

/** Own the selected child's preference draft across Preferences/Results navigation. */
export function PreferenceProvider({ children }: PreferenceProviderProps) {
  const { api, account } = useAuth(),
    { selected } = useChildren(),
    { point } = useDiscovery();
  const [draft, updateDraft] = useState<PreferenceDraft>(defaults());
  const [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false),
    [dirty, setDirty] = useState(false);
  const [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [originQuery, setOriginQuery] = useState(""),
    [originResults, setOriginResults] = useState<MapAddress[]>([]);
  const version = useRef(0);
  const savedDraft = useRef<PreferenceDraft | null>(null);
  const explicitPriorities = useRef(false);
  const [result, setResult] = useState<MatchingResponse | null>(null);
  const resultRef = useRef<MatchingResponse | null>(null);
  const resultExpiresAt = useRef(0);
  const [matchBusy, setMatchBusy] = useState(false);
  const [matchError, setMatchError] = useState("");
  const [stale, setStale] = useState(false);
  const [rankingPending, setRankingPending] = useState(false);
  const matchVersion = useRef(0);
  const flight = useRef<number | null>(null);
  const [matchEpoch, setMatchEpoch] = useState(0);
  const [loadAttempt, setLoadAttempt] = useState(0);
  // Update the scope during render so a late response cannot commit before effects reset state.
  const preferenceScope = `${account?.account_id}:${account?.role}:${account?.status}:${selected?.child_id}:${selected?.subjects.join(",")}`;
  const scope = `${preferenceScope}:${JSON.stringify(selected)}:${point.latitude}:${point.longitude}`;
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const preferenceScopeRef = useRef(preferenceScope);
  preferenceScopeRef.current = preferenceScope;
  const loadedScope = useRef<string | null>(null);

  /** Clear classifications and supersede any matching/ranking request. */
  const invalidateMatches = useCallback(() => {
    ++matchVersion.current;
    setMatchEpoch((value) => value + 1);
    flight.current = null;
    resultRef.current = null;
    setResult(null);
    setMatchBusy(false);
    setMatchError("");
    setStale(false);
    setRankingPending(false);
  }, []);

  useLayoutEffect(invalidateMatches, [scope, invalidateMatches]);

  /** Cache lifetime is not extended by navigation or ranking; expiry needs explicit recovery. */
  const expireMatches = useCallback(() => {
    ++matchVersion.current;
    flight.current = null;
    setMatchBusy(false);
    setStale(true);
    setRankingPending(false);
    setMatchError(
      "These results have expired. Find matches again using your saved preferences.",
    );
  }, []);
  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(
      expireMatches,
      Math.max(0, resultExpiresAt.current - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [result, expireMatches]);

  useLayoutEffect(() => {
    const current = ++version.current;
    updateDraft(defaults(selected?.subjects[0]));
    setOriginQuery("");
    setOriginResults([]);
    setLoaded(false);
    setDirty(false);
    setError("");
    setMessage("");
    setBusy(false);
    savedDraft.current = null;
    loadedScope.current = null;
    explicitPriorities.current = false;
    if (!selected || account?.role !== "PARENT") return;
    setBusy(true);
    void api
      .request<Preferences>(
        `/children/${selected.child_id}/preferences`,
        {},
        true,
      )
      .then((saved) => {
        if (current !== version.current) return;
        const restored: PreferenceDraft = {
          subject: saved.subject as PreferenceDraft["subject"],
          budget: Number(saved.budget),
          budgetUnit: saved.budget_unit ?? "MONTHLY",
          preferredRegions:
            saved.preferred_regions as PreferenceDraft["preferredRegions"],
          availabilitySlots: saved.slots.map((slot) => ({
            day: slot.day as PreferenceDraft["availabilitySlots"][number]["day"],
            startTime: slot.start_time.slice(0, 5),
            endTime: slot.end_time.slice(0, 5),
          })),
          origin:
            saved.origin_address &&
            saved.origin_latitude != null &&
            saved.origin_longitude != null
              ? {
                  address: saved.origin_address,
                  latitude: Number(saved.origin_latitude),
                  longitude: Number(saved.origin_longitude),
                  bufferMinutes: saved.buffer_minutes ?? 0,
                  maxTravelMinutes: saved.max_travel_minutes ?? 45,
                }
              : null,
          primaryTransportMode: saved.primary_transport_mode,
          comparisonModes: saved.comparison_modes,
          rankingPriorities: saved.ranking_priorities,
        };
        updateDraft(restored);
        savedDraft.current = copy(restored);
        loadedScope.current = preferenceScope;
        explicitPriorities.current = true;
        setOriginQuery(saved.origin_address ?? "");
        setLoaded(true);
      })
      .catch((failure) => {
        if (current !== version.current) return;
        if (
          failure instanceof ApiError &&
          failure.code === "PREFERENCES_REQUIRED"
        ) {
          setLoaded(true);
          loadedScope.current = preferenceScope;
          setMessage(
            "Start with these suggested values, then save your preferences.",
          );
        } else
          setError(
            failure instanceof Error
              ? failure.message
              : "Unable to load preferences",
          );
      })
      .finally(() => {
        if (current === version.current) setBusy(false);
      });
    return () => {
      ++version.current;
      ++matchVersion.current;
      flight.current = null;
    };
  }, [
    api,
    selected?.child_id,
    selected?.subjects.join(","),
    account?.account_id,
    account?.role,
    account?.status,
    loadAttempt,
  ]);

  /** Record deliberate priority edits separately from automatically suggested defaults. */
  function setDraft(value: PreferenceDraft, explicit = true) {
    if (
      explicit &&
      JSON.stringify(value.rankingPriorities) !==
        JSON.stringify(draft.rankingPriorities)
    )
      explicitPriorities.current = true;
    updateDraft(value);
    setDirty(true);
    setMessage("");
  }
  /** Reorder a cached set only; stale or failed requests never silently rematch. */
  async function retryRanking(): Promise<void> {
    const cached = resultRef.current;
    if (!selected || !cached || flight.current !== null) return;
    const request = ++matchVersion.current;
    const requestScope = scopeRef.current;
    flight.current = request;
    setMatchBusy(true);
    setMatchError("");
    setRankingPending(true);
    try {
      const ordered = await api.request<
        Omit<MatchingResponse, "providerState">
      >(
        `/children/${selected.child_id}/matches/rank`,
        {
          method: "POST",
          body: JSON.stringify({ resultSetId: cached.resultSetId }),
        },
        true,
      );
      if (request !== matchVersion.current || requestScope !== scopeRef.current)
        return;
      const next = { ...cached, ...ordered };
      resultRef.current = next;
      setResult(next);
      setRankingPending(false);
    } catch (failure) {
      if (request !== matchVersion.current || requestScope !== scopeRef.current)
        return;
      if (failure instanceof ApiError && failure.code === "RESULTS_STALE") {
        setStale(true);
        setRankingPending(false);
      }
      setMatchError(
        failure instanceof Error
          ? failure.message
          : "Ranking failed; retry ranking.",
      );
    } finally {
      if (
        request === matchVersion.current &&
        requestScope === scopeRef.current
      ) {
        flight.current = null;
        setMatchBusy(false);
      }
    }
  }

  /** Reuse a current set on navigation; explicit recovery opts into new classification. */
  const ensureMatches = useCallback(
    async (fresh = false): Promise<void> => {
      if (
        !selected ||
        account?.role !== "PARENT" ||
        !loaded ||
        loadedScope.current !== preferenceScope ||
        flight.current !== null
      )
        return;
      if (
        !fresh &&
        !stale &&
        resultRef.current &&
        Date.now() >= resultExpiresAt.current
      ) {
        expireMatches();
        return;
      }
      if (
        !fresh &&
        (resultRef.current || matchError || stale || rankingPending)
      )
        return;
      const request = ++matchVersion.current;
      const requestScope = scope;
      const expiresAt = Date.now() + 10 * 60_000;
      flight.current = request;
      resultRef.current = null;
      setResult(null);
      setMatchBusy(true);
      setMatchError("");
      setStale(false);
      setRankingPending(false);
      try {
        const next = await api.request<MatchingResponse>(
          `/children/${selected.child_id}/matches?latitude=${point.latitude}&longitude=${point.longitude}`,
          {},
          true,
        );
        if (
          request !== matchVersion.current ||
          requestScope !== scopeRef.current
        )
          return;
        resultRef.current = next;
        resultExpiresAt.current = expiresAt;
        setResult(next);
      } catch (failure) {
        if (
          request === matchVersion.current &&
          requestScope === scopeRef.current
        )
          setMatchError(
            failure instanceof Error ? failure.message : "Matching failed",
          );
      } finally {
        if (
          request === matchVersion.current &&
          requestScope === scopeRef.current
        ) {
          flight.current = null;
          setMatchBusy(false);
        }
      }
    },
    [
      api,
      scope,
      loaded,
      matchError,
      stale,
      rankingPending,
      matchEpoch,
      expireMatches,
    ],
  );

  /** Persist only the changed contract; retain successful saves even if cached ranking fails. */
  async function save(): Promise<boolean> {
    if (!selected || !loaded || loadedScope.current !== preferenceScope || busy)
      return false;
    const current = version.current;
    const next = copy(draft);
    const previous = savedDraft.current;
    const orderingOnly =
      !!previous && eligibility(previous) === eligibility(next);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (!previous || JSON.stringify(previous) !== JSON.stringify(next))
        await api.request(
          `/children/${selected.child_id}/preferences${orderingOnly ? "/priorities" : ""}`,
          {
            method: orderingOnly ? "PATCH" : "PUT",
            body: JSON.stringify(
              orderingOnly
                ? { rankingPriorities: next.rankingPriorities }
                : next,
            ),
          },
          true,
        );
      if (
        current !== version.current ||
        preferenceScope !== preferenceScopeRef.current
      )
        return false;
      savedDraft.current = next;
      setDirty(false);
      setMessage("Preferences saved.");
      if (!orderingOnly) invalidateMatches();
      else if (
        previous &&
        JSON.stringify(previous.rankingPriorities) !==
          JSON.stringify(next.rankingPriorities)
      ) {
        // Supersede an older search/rank response before applying the newly saved priorities.
        ++matchVersion.current;
        flight.current = null;
        setMatchBusy(false);
        if (resultRef.current && !stale) await retryRanking();
        else if (!resultRef.current) invalidateMatches();
      }
      return true;
    } catch (failure) {
      if (current === version.current)
        setError(
          failure instanceof Error
            ? failure.message
            : "Save failed; your draft is retained",
        );
      return false;
    } finally {
      if (current === version.current) setBusy(false);
    }
  }
  async function lookupOrigin() {
    const current = version.current;
    setBusy(true);
    setError("");
    try {
      const response = await api.request<{ results: MapAddress[] }>(
        `/maps/search?q=${encodeURIComponent(originQuery)}`,
      );
      if (current === version.current) {
        setOriginResults(response.results);
        if (!response.results.length)
          setError(
            "No origin found; try another Singapore address or postal code.",
          );
      }
    } catch (failure) {
      if (current === version.current)
        setError(
          failure instanceof Error ? failure.message : "Address lookup failed",
        );
    } finally {
      if (current === version.current) setBusy(false);
    }
  }
  function chooseOrigin(address: MapAddress) {
    setOriginResults([]);
    setOriginQuery(address.address);
    setDraft(
      {
        ...draft,
        rankingPriorities: explicitPriorities.current
          ? draft.rankingPriorities
          : ["TRAVEL_TIME", "MONTHLY_FEE"],
        origin: {
          address: address.address,
          latitude: address.latitude,
          longitude: address.longitude,
          bufferMinutes: draft.origin?.bufferMinutes ?? 10,
          maxTravelMinutes: draft.origin?.maxTravelMinutes ?? 45,
        },
      },
      false,
    );
  }
  /** Origin removal is a draft edit, with the required non-empty priority fallback. */
  function removeOrigin() {
    const remaining =
      draft.rankingPriorities?.filter((value) => value !== "TRAVEL_TIME") ?? [];
    setOriginQuery("");
    setOriginResults([]);
    setDraft(
      {
        ...draft,
        origin: null,
        rankingPriorities: remaining.length ? remaining : ["MONTHLY_FEE"],
      },
      false,
    );
  }
  return (
    <Context.Provider
      value={{
        draft,
        setDraft,
        busy,
        loaded,
        dirty,
        error,
        message,
        save,
        originQuery,
        setOriginQuery,
        originResults,
        lookupOrigin,
        chooseOrigin,
        removeOrigin,
        result,
        matchBusy,
        matchError,
        stale,
        rankingPending,
        ensureMatches,
        retryRanking,
        retryLoad: () => setLoadAttempt((value) => value + 1),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function usePreferences(): PreferenceContextValue {
  const value = useContext(Context);
  if (!value)
    throw new Error("usePreferences must be inside PreferenceProvider");
  return value;
}
