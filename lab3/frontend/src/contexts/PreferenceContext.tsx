import { automaticTravelBuffer } from "../../../src/domain/travelPolicy";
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
import type {
  SavedTravelContext,
  LessonSchedule,
} from "../../../src/domain/shortlistContext";
import { ApiError } from "../api";
import { useAuth } from "./AuthContext";
import { useChildren } from "./ChildContext";
import type { MatchResult, SearchContext } from "../../../src/domain/types";
import { regions, type Preferences, type MapAddress } from "../types";
import {
  preferenceData,
  type PreferenceData,
} from "../../../src/domain/validation";

export type PreferenceDraft = PreferenceData;
export interface MatchingResponse extends SearchContext {
  resultSetId: string;
  matches: MatchResult[];
  nonMatches: MatchResult[];
  counts: { matches: number; nonMatches: number };
  rankingPriorities: string[];
  providerState: string;
  suggestion: string | null;
  candidateScope: "SINGAPORE_PUBLIC_CENTRES";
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
  fieldErrors: Record<string, string>;
  discard(): void;
  useCurrentOrigin(): void;
  save(): Promise<boolean>;
  originQuery: string;
  originLabel(
    address: string,
    latitude?: string | number | null,
    longitude?: string | number | null,
  ): string;
  setOriginQuery(query: string): void;
  originResults: MapAddress[];
  lookupOrigin(): Promise<void>;
  chooseOrigin(address: MapAddress): void;
  removeOrigin(): void;
  result: MatchingResponse | null;
  matchBusy: boolean;
  matchError: string;
  preferenceAction: "required" | "invalid" | null;
  stale: boolean;
  rankingPending: boolean;
  ensureMatches(fresh?: boolean): Promise<void>;
  retryRanking(): Promise<void>;
  retryLoad(): void;
  captureTravelContext(
    sessionId: string,
    centreId: string,
    schedule?: LessonSchedule,
  ): SavedTravelContext | undefined;
  /** The child currently being searched for ("Searching for"), used to pre-tag saves. */
  searchChild?: { childId: string; level: string } | null;
  /** The selected child's saved (not draft) search settings, once loaded. */
  saved?: PreferenceDraft | null;
}
const deviceLabel = (address: string) =>
  /^Current location(?:\s*\(\s*-?[\d.]+\s*,\s*-?[\d.]+\s*\))?$/i.test(
    address.trim(),
  );
const originKey = (
  latitude: string | number | null | undefined,
  longitude: string | number | null | undefined,
) => `${Number(latitude)},${Number(longitude)}`;
const Context = createContext<PreferenceContextValue | undefined>(undefined);
const defaults = (subject = "MATHEMATICS"): PreferenceDraft => ({
  subject: subject as PreferenceDraft["subject"],
  budget: null,
  budgetUnit: "HOURLY",
  preferredRegions: [...regions],
  availabilitySlots: [],
  origin: null,
  primaryTransportMode: "PUBLIC_TRANSPORT",
  comparisonModes: ["PUBLIC_TRANSPORT", "CAR", "WALKING"],
  rankingPriorities: ["MONTHLY_FEE"],
});

function draftFromSaved(saved: Preferences): PreferenceDraft {
  return {
    subject: saved.subject as PreferenceDraft["subject"],
    budget: saved.budget === null ? null : Number(saved.budget),
    budgetUnit: saved.budget_unit ?? "MONTHLY",
    preferredRegions:
      saved.preferred_regions as PreferenceDraft["preferredRegions"],
    availabilitySlots: saved.slots.map((slot) => ({
      day: slot.day as PreferenceDraft["availabilitySlots"][number]["day"],
      startTime: slot.start_time.slice(0, 5),
      endTime: slot.end_time.slice(0, 5),
      departureTime: slot.departure_time?.slice(0, 5) ?? null,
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
    // Ratings need Google Places, which is not configured, so Rating ranking is
    // hidden. Older saved RATING entries are dropped from the editable draft.
    rankingPriorities: (() => {
      const kept = saved.ranking_priorities.filter(
        (priority) => priority !== "RATING",
      );
      return kept.length ? kept : (["MONTHLY_FEE"] as typeof kept);
    })(),
  };
}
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
    { selected } = useChildren();
  const [draft, updateDraft] = useState<PreferenceDraft>(defaults());
  const [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false),
    [dirty, setDirty] = useState(false);
  const [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [originQuery, updateOriginQuery] = useState(""),
    [originResults, setOriginResults] = useState<MapAddress[]>([]);
  const version = useRef(0);
  const originRequest = useRef(0);
  const serverFieldErrors = useRef<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [validationActive, setValidationActive] = useState(false);
  function issues(value: PreferenceDraft) {
    const parsed = preferenceData.safeParse(value);
    const fields: Record<string, string> = {};
    if (!parsed.success)
      for (const issue of parsed.error.issues)
        fields[issue.path.join(".")] =
          (
            {
              preferredRegions: "Choose at least one preferred region.",
              availabilitySlots: "Add at least one weekly time slot.",
              comparisonModes:
                "Choose two to four distinct modes, including the primary mode.",
              rankingPriorities: "Choose at least one ranking priority.",
            } as Record<string, string>
          )[issue.path.join(".")] ?? issue.message;
    if (selected && !selected.subjects.includes(value.subject))
      fields.subject = "Choose a subject from this child's profile";
    return fields;
  }
  const savedDraft = useRef<PreferenceDraft | null>(null);
  const explicitPriorities = useRef(false);
  const [result, setResult] = useState<MatchingResponse | null>(null);
  const resultRef = useRef<MatchingResponse | null>(null);
  const resultExpiresAt = useRef(0);
  const [matchBusy, setMatchBusy] = useState(false);
  const [matchError, setMatchError] = useState("");
  const [preferenceAction, setPreferenceAction] = useState<
    "required" | "invalid" | null
  >(null);
  const [stale, setStale] = useState(false);
  const [rankingPending, setRankingPending] = useState(false);
  const matchVersion = useRef(0);
  const flight = useRef<number | null>(null);
  const [matchEpoch, setMatchEpoch] = useState(0);
  const [loadAttempt, setLoadAttempt] = useState(0);
  // Update the scope during render so a late response cannot commit before effects reset state.
  const preferenceScope = `${account?.account_id}:${account?.role}:${account?.status}:${selected?.child_id}:${selected?.subjects.join(",")}`;
  const scope = `${preferenceScope}:${JSON.stringify(selected)}`;
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const preferenceScopeRef = useRef(preferenceScope);
  preferenceScopeRef.current = preferenceScope;
  const loadedScope = useRef<string | null>(null);

  const [originLabels, setOriginLabels] = useState<Record<string, string>>({});
  const labelRequests = useRef(new Set<string>());
  useLayoutEffect(() => {
    setOriginLabels({});
    labelRequests.current.clear();
  }, [preferenceScope]);
  useEffect(() => {
    const requestScope = preferenceScope;
    const requestVersion = version.current;
    const candidates = [
      draft.origin
        ? {
            address: draft.origin.address,
            latitude: draft.origin.latitude,
            longitude: draft.origin.longitude,
          }
        : null,
      result?.preferences.origin_address
        ? {
            address: result.preferences.origin_address,
            latitude: result.preferences.origin_latitude,
            longitude: result.preferences.origin_longitude,
          }
        : null,
    ];
    for (const candidate of candidates) {
      if (
        !candidate ||
        !deviceLabel(candidate.address) ||
        candidate.latitude == null ||
        candidate.longitude == null
      )
        continue;
      const latitude = Number(candidate.latitude),
        longitude = Number(candidate.longitude);
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < 1.14 ||
        latitude > 1.5 ||
        longitude < 103.5 ||
        longitude > 104.5
      )
        continue;
      const key = originKey(latitude, longitude);
      if (labelRequests.current.has(key)) continue;
      labelRequests.current.add(key);
      void api
        .request<{ address: string | null }>("/maps/reverse", {
          method: "POST",
          body: JSON.stringify({ latitude, longitude }),
        })
        .then((value) => {
          if (
            requestScope !== preferenceScopeRef.current ||
            requestVersion !== version.current ||
            !value.address
          )
            return;
          setOriginLabels((labels) => ({
            ...labels,
            [key]: `Current location near ${value.address}`,
          }));
        })
        .catch(() => {});
    }
  }, [
    api,
    preferenceScope,
    draft.origin?.address,
    draft.origin?.latitude,
    draft.origin?.longitude,
    result,
  ]);
  function originLabel(
    address: string,
    latitude?: string | number | null,
    longitude?: string | number | null,
  ): string {
    return deviceLabel(address)
      ? (originLabels[originKey(latitude, longitude)] ?? "Current location")
      : address;
  }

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
    ++originRequest.current;
    setFieldErrors({});
    serverFieldErrors.current = {};
    setValidationActive(false);
    updateDraft(defaults(selected?.subjects[0]));
    updateOriginQuery("");
    setOriginResults([]);
    setLoaded(false);
    setDirty(false);
    setError("");
    setMessage("");
    setBusy(false);
    setPreferenceAction(null);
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
        const restored = draftFromSaved(saved);
        if (!selected.subjects.includes(saved.subject))
          restored.subject = selected.subjects[0] as PreferenceDraft["subject"];
        savedDraft.current = copy(restored);
        if (restored.primaryTransportMode === "BUS") {
          restored.primaryTransportMode = "PUBLIC_TRANSPORT";
          if (!restored.comparisonModes.includes("PUBLIC_TRANSPORT"))
            restored.comparisonModes = [
              ...restored.comparisonModes,
              "PUBLIC_TRANSPORT",
            ];
          setDirty(true);
          setMessage(
            "Bus is now included in Public Transport. Save to update your transport preference.",
          );
        }
        updateDraft(restored);
        loadedScope.current = preferenceScope;
        explicitPriorities.current = true;
        updateOriginQuery(saved.origin_address ?? "");
        const invalid = issues(restored);
        if (Object.keys(invalid).length || restored.subject !== saved.subject) {
          savedDraft.current = null;
          setPreferenceAction("invalid");
          setMessage("Review and save these preferences before matching.");
          setFieldErrors(invalid);
          setValidationActive(true);
          setDirty(true);
        }
        setLoaded(true);
      })
      .catch((failure) => {
        if (current !== version.current) return;
        if (
          failure instanceof ApiError &&
          ["PREFERENCES_REQUIRED", "PREFERENCES_INVALID"].includes(failure.code)
        ) {
          setPreferenceAction(
            failure.code === "PREFERENCES_REQUIRED" ? "required" : "invalid",
          );
          setLoaded(true);
          loadedScope.current = preferenceScope;
          setMessage(
            "Choose a subject to start. Add only the filters you need, then save.",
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
      ++originRequest.current;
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
    if (validationActive) {
      for (const path of Object.keys(serverFieldErrors.current)) {
        const at = (source: unknown) =>
          path
            .split(".")
            .reduce<unknown>(
              (item, key) =>
                item && typeof item === "object"
                  ? (item as Record<string, unknown>)[key]
                  : undefined,
              source,
            );
        if (JSON.stringify(at(value)) !== JSON.stringify(at(draft)))
          delete serverFieldErrors.current[path];
      }
      const nextErrors = { ...serverFieldErrors.current, ...issues(value) };
      setFieldErrors(nextErrors);
      if (!Object.keys(nextErrors).length)
        setError((current) =>
          current === "Check the highlighted preference fields." ? "" : current,
        );
    }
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
        Omit<
          MatchingResponse,
          "providerState" | "child" | "preferences" | "candidateScope"
        >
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
      if (
        failure instanceof ApiError &&
        ["PREFERENCES_REQUIRED", "PREFERENCES_INVALID"].includes(failure.code)
      )
        setPreferenceAction(
          failure.code === "PREFERENCES_REQUIRED" ? "required" : "invalid",
        );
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
        preferenceAction !== null ||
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
          `/children/${selected.child_id}/matches`,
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
        ) {
          if (
            failure instanceof ApiError &&
            ["PREFERENCES_REQUIRED", "PREFERENCES_INVALID"].includes(
              failure.code,
            )
          )
            setPreferenceAction(
              failure.code === "PREFERENCES_REQUIRED" ? "required" : "invalid",
            );
          setMatchError(
            failure instanceof Error ? failure.message : "Matching failed",
          );
        }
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
      preferenceAction,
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
    const errors = issues(draft);
    setValidationActive(true);
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setError("Check the highlighted preference fields.");
      return false;
    }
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
      setPreferenceAction(null);
      setDirty(false);
      serverFieldErrors.current = {};
      setFieldErrors({});
      setMessage("Preferences saved.");
      if (!orderingOnly || preferenceAction !== null) {
        invalidateMatches();
      } else if (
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
      if (current === version.current) {
        if (failure instanceof ApiError && failure.fields.length) {
          serverFieldErrors.current = Object.fromEntries(
            failure.fields.map((field) => [field.path, field.message]),
          );
          setFieldErrors(serverFieldErrors.current);
        }
        setError(
          failure instanceof ApiError && failure.fields.length
            ? "Check the highlighted preference fields."
            : failure instanceof Error
              ? failure.message
              : "Save failed; your draft is retained",
        );
      }
      return false;
    } finally {
      if (current === version.current) setBusy(false);
    }
  }
  async function lookupOrigin() {
    const current = version.current;
    const request = ++originRequest.current;
    setBusy(true);
    setError("");
    try {
      const response = await api.request<{ results: MapAddress[] }>(
        `/maps/search?q=${encodeURIComponent(originQuery)}`,
      );
      if (current === version.current && request === originRequest.current) {
        setOriginResults(response.results);
        if (!response.results.length)
          setError(
            "No origin found; try another Singapore address or postal code.",
          );
      }
    } catch (failure) {
      if (current === version.current && request === originRequest.current)
        setError(
          failure instanceof Error ? failure.message : "Address lookup failed",
        );
    } finally {
      if (current === version.current && request === originRequest.current)
        setBusy(false);
    }
  }
  function chooseOrigin(address: MapAddress) {
    ++originRequest.current;
    setBusy(false);
    setOriginResults([]);
    updateOriginQuery(address.address);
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
          bufferMinutes: 0,
          maxTravelMinutes: 60,
        },
      },
      false,
    );
  }
  /** Origin removal is a draft edit, with the required non-empty priority fallback. */
  function removeOrigin() {
    ++originRequest.current;
    setBusy(false);
    const remaining =
      draft.rankingPriorities?.filter((value) => value !== "TRAVEL_TIME") ?? [];
    updateOriginQuery("");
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
  function setOriginQuery(query: string) {
    ++originRequest.current;
    setBusy(false);
    updateOriginQuery(query);
    setOriginResults([]);
  }
  function discard() {
    ++originRequest.current;
    setBusy(false);
    const restored = copy(
      savedDraft.current ?? defaults(selected?.subjects[0]),
    );
    updateDraft(restored);
    updateOriginQuery(restored.origin?.address ?? "");
    setOriginResults([]);
    setDirty(false);
    setFieldErrors({});
    serverFieldErrors.current = {};
    setValidationActive(false);
    setError("");
    setMessage("");
    explicitPriorities.current = savedDraft.current !== null;
  }
  function useCurrentOrigin() {
    const current = version.current;
    const request = ++originRequest.current;
    const isCurrent = () =>
      current === version.current && request === originRequest.current;
    setOriginResults([]);
    setError("");
    if (!navigator.geolocation) {
      setError("Location is unavailable. Enter an origin address instead.");
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!isCurrent()) return;
        const { latitude, longitude } = position.coords;
        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          latitude < 1.14 ||
          latitude > 1.5 ||
          longitude < 103.5 ||
          longitude > 104.5
        ) {
          setError("Choose an origin in Singapore.");
          setBusy(false);
        } else {
          void api
            .request<{ address: string | null }>("/maps/reverse", {
              method: "POST",
              body: JSON.stringify({ latitude, longitude }),
            })
            .then((result) => {
              if (!isCurrent()) return;
              chooseOrigin({
                address: result.address
                  ? `Current location near ${result.address}`
                  : "Current location",
                latitude,
                longitude,
                postalCode: null,
              });
            })
            .catch(() => {
              if (!isCurrent()) return;
              chooseOrigin({
                address: "Current location",
                latitude,
                longitude,
                postalCode: null,
              });
            })
            .finally(() => {
              if (isCurrent()) setBusy(false);
            });
        }
      },
      () => {
        if (!isCurrent()) return;
        setBusy(false);
        setError(
          "Location unavailable or permission denied. Enter an origin address instead.",
        );
      },
      { timeout: 10000 },
    );
  }
  function captureTravelContext(
    sessionId: string,
    centreId: string,
    schedule?: LessonSchedule,
  ): SavedTravelContext | undefined {
    const saved = savedDraft.current;
    if (!saved || loadedScope.current !== preferenceScopeRef.current) return;
    const match =
      !stale && Date.now() < resultExpiresAt.current
        ? [
            ...(resultRef.current?.matches ?? []),
            ...(resultRef.current?.nonMatches ?? []),
          ].find(
            (m) =>
              m.centre.centre_id === centreId &&
              m.session?.session_id === sessionId,
          )
        : undefined;
    const estimate = match?.travel;
    const origin = saved.origin;
    const usable =
      (!schedule ||
        (match?.session?.day === schedule.day &&
          match.session.start_time.slice(0, 5) ===
            schedule.start_time.slice(0, 5) &&
          match.session.end_time.slice(0, 5) ===
            schedule.end_time.slice(0, 5))) &&
      estimate?.available &&
      estimate.providerMinutes != null &&
      estimate.effectiveMinutes != null &&
      origin &&
      estimate.origin.latitude === origin.latitude &&
      estimate.origin.longitude === origin.longitude &&
      estimate.mode === saved.primaryTransportMode &&
      estimate.bufferMinutes ===
        automaticTravelBuffer(estimate.providerMinutes);
    // Departure is no longer entered; record the recommended leave-by time instead.
    const leaveBy =
      usable && estimate.leaveBy
        ? new Date(estimate.leaveBy).toLocaleTimeString("en-GB", {
            timeZone: "Asia/Singapore",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          })
        : null;
    return {
      capturedAt: new Date().toISOString(),
      origin: origin
        ? {
            address: origin.address,
            latitude: origin.latitude,
            longitude: origin.longitude,
          }
        : null,
      mode: saved.primaryTransportMode,
      departureTime: null,
      leaveBy,
      estimate: usable
        ? {
            requestedAt: estimate.requestedAt,
            providerMinutes: estimate.providerMinutes!,
            bufferMinutes: estimate.bufferMinutes,
            effectiveMinutes: estimate.effectiveMinutes!,
            timingBasis: estimate.timingBasis ?? null,
            readyAt: estimate.readyAt ?? null,
          }
        : null,
    };
  }
  return (
    <Context.Provider
      value={{
        draft,
        setDraft,
        busy,
        loaded,
        dirty,
        fieldErrors,
        discard,
        useCurrentOrigin,
        error,
        message,
        save,
        originQuery,
        originLabel,
        setOriginQuery,
        originResults,
        lookupOrigin,
        chooseOrigin,
        removeOrigin,
        result,
        matchBusy,
        matchError,
        preferenceAction,
        stale,
        rankingPending,
        ensureMatches,
        retryRanking,
        captureTravelContext,
        searchChild: selected
          ? { childId: selected.child_id, level: selected.level }
          : null,
        saved:
          loaded && loadedScope.current === preferenceScope
            ? savedDraft.current
            : null,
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
/** Like usePreferences, but null outside the provider (e.g. shell-only screens). */
export function useOptionalPreferences(): PreferenceContextValue | null {
  return useContext(Context) ?? null;
}
