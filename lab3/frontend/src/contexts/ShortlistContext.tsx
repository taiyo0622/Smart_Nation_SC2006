import type {
  FoundUsingSnapshot,
  FoundUsingContext,
} from "../../../src/domain/shortlistContext";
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
import { useAuth } from "./AuthContext";
import { SHORTLIST_LIMIT } from "../../../src/domain/shortlist";
import { days, type TuitionCentre } from "../types";
import type { ShortlistControl } from "../../../src/controls/ShortlistControl";

type WireResponse = Awaited<ReturnType<ShortlistControl["list"]>>;
export type ShortlistEntry = Omit<
  WireResponse["entries"][number],
  "addedAt" | "foundContexts"
> & {
  addedAt: string;
  pendingDetails?: boolean;
  foundContexts?: FoundUsingContext[];
};
export type ShortlistResponse = Omit<WireResponse, "entries"> & {
  entries: ShortlistEntry[];
};
interface Value {
  entries: ShortlistEntry[];
  loaded: boolean;
  loading: boolean;
  busy: boolean;
  error: string;
  actionError: string;
  message: string;
  subjectFilter: string;
  dayFilter: string;
  setSubjectFilter(value: string): void;
  setDayFilter(value: string): void;
  clearFilters(): void;
  subjectOptions: string[];
  dayOptions: string[];
  visibleEntries: ShortlistEntry[];
  reload(): Promise<void>;
  savedId(centreId?: string, placeId?: string): string | undefined;
  toggle(
    centreId?: string,
    placeId?: string,
    context?: FoundUsingSnapshot,
  ): Promise<void>;
  addContext(
    centreId: string | undefined,
    placeId: string | undefined,
    context: FoundUsingSnapshot,
  ): Promise<void>;
  notes: Record<string, string>;
  setNote(key: string, value: string): void;
}
const Context = createContext<Value | undefined>(undefined);

/** Key by the actor so no private membership is rendered for a different account. */
export function ShortlistProvider({ children }: { children: ReactNode }) {
  const { account } = useAuth();
  return (
    <ScopedProvider
      key={`${account?.account_id}:${account?.role}:${account?.status}`}
    >
      {children}
    </ScopedProvider>
  );
}
function ScopedProvider({ children }: { children: ReactNode }) {
  const { api, account } = useAuth();
  const active = account?.role === "PARENT" && account.status === "ACTIVE";
  const [notes, setNotes] = useState<Record<string, string>>({});
  const setNote = (key: string, value: string) =>
    setNotes((current) => ({ ...current, [key]: value }));
  const [entries, setEntries] = useState<ShortlistEntry[]>([]);
  const [loaded, setLoaded] = useState(false),
    [loading, setLoading] = useState(active);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [actionError, setActionError] = useState(""),
    [message, setMessage] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [dayFilter, setDayFilter] = useState("");
  const alive = useRef(true),
    listVersion = useRef(0),
    writing = useRef(false),
    reading = useRef(false);
  const placeReferences = useRef(new Map<string, string>());
  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      reading.current = false;
      ++listVersion.current;
    };
  }, []);
  const reload = useCallback(async () => {
    if (!active || writing.current || reading.current) return;
    reading.current = true;
    const version = ++listVersion.current;
    setLoading(true);
    setError("");
    try {
      const data = await api.request<ShortlistResponse>("/shortlist", {}, true);
      if (!alive.current || version !== listVersion.current) return;
      setEntries(data.entries);
      setLoaded(true);
      setActionError("");
      // Retain place mappings for confirmed writes whose details have not reloaded yet.
      for (const entry of data.entries)
        if (entry.centre?.place_id)
          placeReferences.current.set(entry.centre.place_id, entry.centreId);
    } catch (failure) {
      if (alive.current && version === listVersion.current)
        setError(
          failure instanceof Error
            ? failure.message
            : "Unable to load saved centres. Retry.",
        );
    } finally {
      if (alive.current && version === listVersion.current) {
        reading.current = false;
        setLoading(false);
      }
    }
  }, [active, api]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const subjectsFor = (centre: TuitionCentre) => [
    ...new Set([
      ...centre.subjects_offered,
      ...(centre.offerings ?? []).map((offering) => offering.subject),
      ...centre.sessions.map((session) => session.subject),
    ]),
  ];
  const subjectOptions = [
    ...new Set(
      entries.flatMap((entry) =>
        entry.centre
          ? dayFilter
            ? entry.centre.sessions
                .filter((session) => session.day === dayFilter)
                .map((session) => session.subject)
            : subjectsFor(entry.centre)
          : [],
      ),
    ),
  ].sort();
  const knownDays = new Set(
    entries.flatMap(
      (entry) =>
        entry.centre?.sessions
          .filter(
            (session) => !subjectFilter || session.subject === subjectFilter,
          )
          .map((session) => session.day) ?? [],
    ),
  );
  const dayOptions = days.filter((day) => knownDays.has(day));
  const visibleEntries = entries.filter((entry) => {
    if (!subjectFilter && !dayFilter) return true;
    if (!entry.centre) return false;
    if (dayFilter)
      return entry.centre.sessions.some(
        (session) =>
          session.day === dayFilter &&
          (!subjectFilter || session.subject === subjectFilter),
      );
    return subjectsFor(entry.centre).includes(subjectFilter);
  });
  useEffect(() => {
    if (!loaded || loading) return;
    if (subjectFilter && !subjectOptions.includes(subjectFilter))
      setSubjectFilter("");
    if (dayFilter && !dayOptions.includes(dayFilter as (typeof days)[number]))
      setDayFilter("");
  }, [
    loaded,
    loading,
    subjectFilter,
    dayFilter,
    subjectOptions.join(","),
    dayOptions.join(","),
  ]);
  function clearFilters() {
    setSubjectFilter("");
    setDayFilter("");
  }
  function savedId(centreId?: string, placeId?: string) {
    return (
      entries.find(
        (entry) =>
          entry.centreId === centreId ||
          (!!placeId && entry.centre?.place_id === placeId),
      )?.centreId ??
      (placeId &&
      entries.some(
        (entry) => entry.centreId === placeReferences.current.get(placeId),
      )
        ? placeReferences.current.get(placeId)
        : undefined)
    );
  }
  async function write(
    centreId?: string,
    placeId?: string,
    context?: FoundUsingSnapshot,
    appendContext = false,
  ) {
    if (
      !active ||
      !loaded ||
      loading ||
      writing.current ||
      (!centreId && !placeId)
    )
      return;
    const saved = savedId(centreId, placeId);
    const removing = !!saved && !appendContext;
    if (!saved && entries.length >= SHORTLIST_LIMIT) {
      setActionError(
        "Your shortlist is full. Remove a saved centre before adding another.",
      );
      return;
    }
    writing.current = true;
    ++listVersion.current;
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      const result = await api.request<{
        centreId?: string;
        foundContexts?: FoundUsingContext[];
        contextAdded?: boolean;
      }>(
        saved
          ? `/shortlist/${encodeURIComponent(saved)}`
          : centreId
            ? `/shortlist/${encodeURIComponent(centreId)}`
            : `/shortlist/places/${encodeURIComponent(placeId!)}`,
        {
          method: removing ? "DELETE" : "PUT",
          ...(!removing && context
            ? { body: JSON.stringify({ foundUsing: context }) }
            : {}),
        },
        true,
      );
      if (!alive.current) return;
      if (removing)
        setEntries((current) =>
          current.filter((entry) => entry.centreId !== saved),
        );
      else {
        const id = result?.centreId ?? saved ?? centreId!;
        if (placeId) placeReferences.current.set(placeId, id);
        setEntries((current) =>
          current.some((entry) => entry.centreId === id)
            ? current.map((entry) =>
                entry.centreId === id && result?.foundContexts
                  ? { ...entry, foundContexts: result.foundContexts }
                  : entry,
              )
            : [
                ...current,
                {
                  centreId: id,
                  centre: null,
                  matching: null,
                  foundContexts: result?.foundContexts ?? [],
                  addedAt: new Date().toISOString(),
                  pendingDetails: true,
                },
              ],
        );
      }
      setMessage(
        removing
          ? "Centre removed from your shortlist."
          : saved
            ? ""
            : "Centre saved to your shortlist.",
      );
      writing.current = false;
      await reload(); // A failed refresh retains the confirmed write and explicit retry.
    } catch (failure) {
      if (alive.current)
        setActionError(
          failure instanceof Error
            ? failure.message
            : "Unable to update shortlist. Retry the action or refresh your saved list.",
        );
    } finally {
      writing.current = false;
      if (alive.current) {
        setBusy(false);
      }
    }
  }
  const toggle = (
    centreId?: string,
    placeId?: string,
    context?: FoundUsingSnapshot,
  ) => write(centreId, placeId, context);
  const addContext = (
    centreId: string | undefined,
    placeId: string | undefined,
    context: FoundUsingSnapshot,
  ) => write(centreId, placeId, context, true);
  return (
    <Context.Provider
      value={{
        entries,
        loaded,
        loading,
        busy,
        error,
        actionError,
        message,
        reload,
        savedId,
        toggle,
        addContext,
        notes,
        setNote,
        subjectFilter,
        dayFilter,
        setSubjectFilter,
        setDayFilter,
        clearFilters,
        subjectOptions,
        dayOptions,
        visibleEntries,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useShortlist() {
  const value = useContext(Context);
  if (!value) throw new Error("useShortlist must be inside ShortlistProvider");
  return value;
}
