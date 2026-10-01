import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError } from "../api";
import { useAuth } from "./AuthContext";
import { useChildren } from "./ChildContext";
import { regions, type Preferences, type MapAddress } from "../types";
import type { PreferenceData } from "../../../src/domain/validation";

export type PreferenceDraft = PreferenceData;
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
}
const Context = createContext<PreferenceContextValue | undefined>(undefined);
const defaults = (subject = "MATHEMATICS"): PreferenceDraft => ({
  subject: subject as PreferenceDraft["subject"],
  budget: 450,
  preferredRegions: [...regions],
  availabilitySlots: [{ day: "TUESDAY", startTime: "16:00", endTime: "18:00" }],
  origin: null,
  primaryTransportMode: "PUBLIC_TRANSPORT",
  comparisonModes: ["PUBLIC_TRANSPORT", "CAR", "BUS"],
  rankingPriorities: ["RATING", "MONTHLY_FEE"],
});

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
  const [originQuery, setOriginQuery] = useState(""),
    [originResults, setOriginResults] = useState<MapAddress[]>([]);
  const version = useRef(0);
  useEffect(() => {
    const current = ++version.current;
    updateDraft(defaults(selected?.subjects[0]));
    setOriginQuery("");
    setOriginResults([]);
    setLoaded(false);
    setDirty(false);
    setError("");
    setMessage("");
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
        updateDraft({
          subject: saved.subject as PreferenceDraft["subject"],
          budget: Number(saved.budget),
          preferredRegions:
            saved.preferred_regions as PreferenceDraft["preferredRegions"],
          availabilitySlots: saved.slots.map((slot) => ({
            day: slot.day as PreferenceDraft["availabilitySlots"][number]["day"],
            startTime: slot.start_time.slice(0, 5),
            endTime: slot.end_time.slice(0, 5),
          })),
          origin:
            saved.origin_address &&
            saved.origin_latitude &&
            saved.origin_longitude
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
        });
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
    };
  }, [
    api,
    selected?.child_id,
    selected?.subjects.join(","),
    account?.account_id,
  ]);

  function setDraft(value: PreferenceDraft) {
    updateDraft(value);
    setDirty(true);
    setMessage("");
  }
  /** Save the complete aggregate; server validation owns budget/time/ownership rules. */
  async function save(): Promise<boolean> {
    if (!selected) return false;
    const current = version.current;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api.request(
        `/children/${selected.child_id}/preferences`,
        { method: "PUT", body: JSON.stringify(draft) },
        true,
      );
      if (current !== version.current) return false;
      setDirty(false);
      setMessage("Preferences saved.");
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
    setDraft({
      ...draft,
      origin: {
        address: address.address,
        latitude: address.latitude,
        longitude: address.longitude,
        bufferMinutes: draft.origin?.bufferMinutes ?? 10,
        maxTravelMinutes: draft.origin?.maxTravelMinutes ?? 45,
      },
    });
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
