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
import { usePreferences } from "./PreferenceContext";
import {
  journeysByOrigin,
  travelOriginKey,
  type LessonSchedule,
  type SavedTravelContext,
} from "../../../src/domain/shortlistContext";
import { useAuth } from "./AuthContext";
import type { LessonShortlistControl } from "../../../src/controls/LessonShortlistControl";
import { days } from "../types";

type WireEntry = Awaited<
  ReturnType<LessonShortlistControl["list"]>
>["entries"][number];
export type LessonEntry = Omit<WireEntry, "addedAt"> & { addedAt: string };
export type LessonComparison = Awaited<
  ReturnType<LessonShortlistControl["compare"]>
>;
export interface CartLesson {
  sessionId: string;
  centreId: string;
  summary: string;
  /** Academic level of the lesson; child tags must match it. */
  level?: string | undefined;
  travelContext?: SavedTravelContext | undefined;
  replaceEntryId?: string | undefined;
}
interface Value {
  cart: CartLesson[];
  cartOpen: boolean;
  setCartOpen(open: boolean): void;
  cartChildIds: string[];
  setCartChildIds(ids: string[]): void;
  childFilter: string;
  setChildFilter(id: string): void;
  availableChildren: { childId: string; name: string; level: string }[];
  /** Why a child cannot be tagged on the current cart or edited entry, or null if they can. */
  childBlock(childId: string): string | null;
  childrenError: string;
  reloadChildren(): Promise<void>;
  queue(
    sessionId: string,
    centreId: string,
    summary: string,
    schedule?: LessonSchedule,
    options?: { level?: string; preselectChildId?: string },
  ): void;
  removeFromCart(id: string): void;
  clearCart(): void;
  confirmCart(): Promise<void>;
  assignmentEntryId: string;
  assignmentChildIds: string[];
  editChildren(id: string): void;
  setAssignmentChildIds(ids: string[]): void;
  cancelAssignment(): void;
  confirmAssignment(): Promise<void>;

  entries: LessonEntry[];
  visibleEntries: LessonEntry[];
  loaded: boolean;
  loading: boolean;
  busy: boolean;
  error: string;
  actionError: string;
  message: string;
  reload(): Promise<void>;
  subject: string;
  year: string;
  day: string;
  setSubject(s: string): void;
  setYear(s: string): void;
  setDay(s: string): void;
  subjects: string[];
  years: string[];
  lessonDays: string[];
  clearFilters(): void;
  notes: Record<string, string>;
  setNote(id: string, s: string): void;
  save(sessionId: string, centreId: string): Promise<void>;
  /**
   * The journey from the current starting address when a saved lesson does not
   * have one from there yet (e.g. saved from Home, now searching from School).
   */
  missingJourney(
    sessionId: string,
    centreId: string,
    schedule?: LessonSchedule,
  ): SavedTravelContext | null;
  /** Records that journey on the saved lesson, keeping its tags and older journeys. */
  addJourney(
    sessionId: string,
    centreId: string,
    schedule?: LessonSchedule,
  ): Promise<void>;
  remove(entryId: string): Promise<void>;
  replacement: LessonEntry | null;
  beginConversion(entryId: string): void;
  cancelConversion(): void;
  selected: string[];
  select(entryId: string): void;
  /** Replaces the comparison selection, e.g. "Compare these" on a subject/year group. */
  selectOnly(entryIds: string[]): void;
  clearSelection(): void;
  comparison: LessonComparison | null;
  comparing: boolean;
  comparisonError: string;
  compare(): Promise<void>;
}
const Context = createContext<Value | undefined>(undefined);
export function LessonShortlistProvider({ children }: { children: ReactNode }) {
  const { account } = useAuth();
  return (
    <Scoped key={`${account?.account_id}:${account?.role}:${account?.status}`}>
      {children}
    </Scoped>
  );
}
function Scoped({ children }: { children: ReactNode }) {
  const { captureTravelContext, searchChild } = usePreferences();
  const { api, account } = useAuth(),
    active = account?.role === "PARENT" && account.status === "ACTIVE";
  const [cart, setCart] = useState<CartLesson[]>([]),
    [cartOpen, setCartOpen] = useState(false),
    [cartChildIds, setCartChildIds] = useState<string[]>([]),
    [childFilter, setChildFilter] = useState("");
  const [availableChildren, setAvailableChildren] = useState<
      { childId: string; name: string; level: string }[]
    >([]),
    [childrenError, setChildrenError] = useState("");
  const [assignmentEntryId, setAssignmentEntryId] = useState(""),
    [assignmentChildIds, setAssignmentChildIds] = useState<string[]>([]);
  const [entries, setEntries] = useState<LessonEntry[]>([]),
    [loaded, setLoaded] = useState(false),
    [loading, setLoading] = useState(active);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [actionError, setActionError] = useState(""),
    [message, setMessage] = useState("");
  const [subject, setSubject] = useState(""),
    [year, setYear] = useState(""),
    [day, setDay] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({}),
    [replacementId, setReplacementId] = useState("");
  const [selected, setSelected] = useState<string[]>([]),
    [comparison, setComparison] = useState<LessonComparison | null>(null),
    [comparing, setComparing] = useState(false),
    [comparisonError, setComparisonError] = useState("");
  const alive = useRef(true),
    read = useRef(false),
    write = useRef(false),
    version = useRef(0),
    compareVersion = useRef(0),
    comparePending = useRef(false);
  const selection = useRef<string[]>([]);
  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      read.current = false;
      write.current = false;
      comparePending.current = false;
      ++version.current;
      ++compareVersion.current;
    };
  }, []);
  const invalidateComparison = useCallback(() => {
    ++compareVersion.current;
    comparePending.current = false;
    setComparison(null);
    setComparisonError("");
    setComparing(false);
  }, []);
  const updateSelection = useCallback(
    (ids: string[]) => {
      selection.current = ids;
      setSelected(ids);
      invalidateComparison();
    },
    [invalidateComparison],
  );
  const reload = useCallback(async () => {
    if (!active || read.current || write.current) return;
    read.current = true;
    const stamp = ++version.current;
    invalidateComparison();
    setLoading(true);
    setError("");
    try {
      const data = await api.request<{ entries: LessonEntry[] }>(
        "/shortlist/lessons",
        {},
        true,
      );
      if (!alive.current || stamp !== version.current) return;
      setEntries(data.entries);
      setLoaded(true);
      const candidates = selection.current.flatMap((id) => {
        const entry = data.entries.find(
          (e) => e.entryId === id && e.lesson && !e.unavailable,
        );
        return entry ? [entry] : [];
      });
      const first = candidates[0]?.lesson;
      const valid = candidates
        .filter(
          (e) =>
            e.lesson!.subject === first?.subject &&
            e.lesson!.level === first?.level,
        )
        .map((e) => e.entryId);
      if (valid.join() !== selection.current.join())
        setMessage(
          "Comparison selection updated because a saved lesson changed or became unavailable. Review your selection.",
        );
      updateSelection(valid);
      setReplacementId((id) =>
        data.entries.some((e) => e.entryId === id && e.kind === "CENTRE")
          ? id
          : "",
      );
    } catch (failure) {
      if (alive.current && stamp === version.current)
        setError(
          failure instanceof Error
            ? failure.message
            : "Unable to load saved lessons. Retry.",
        );
    } finally {
      if (alive.current && stamp === version.current) {
        read.current = false;
        setLoading(false);
      }
    }
  }, [active, api, invalidateComparison, updateSelection]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const reloadChildren = useCallback(async () => {
    const stamp = version.current;
    try {
      const data = await api.request<
        { child_id: string; name: string; level: string }[]
      >("/children", {}, true);
      if (alive.current && stamp === version.current) {
        setAvailableChildren(
          (data ?? []).map((c) => ({
            childId: c.child_id,
            name: c.name,
            level: c.level,
          })),
        );
        const known = new Set((data ?? []).map((c) => c.child_id));
        setCartChildIds((ids) => ids.filter((id) => known.has(id)));
        setAssignmentChildIds((ids) => ids.filter((id) => known.has(id)));
        setChildrenError("");
      }
    } catch (e) {
      if (alive.current && stamp === version.current)
        setChildrenError(
          e instanceof Error ? e.message : "Unable to load children",
        );
    }
  }, [api]);
  useEffect(() => {
    if (active) void reloadChildren();
  }, [active, reloadChildren]);
  const childMatches = (e: LessonEntry) =>
    !childFilter ||
    (childFilter === "unassigned"
      ? !e.children?.length
      : e.children?.some((c) => c.childId === childFilter));
  useEffect(() => {
    if (
      loaded &&
      childFilter &&
      childFilter !== "unassigned" &&
      !entries.some((e) => e.children?.some((c) => c.childId === childFilter))
    )
      setChildFilter("");
  }, [entries, loaded, childFilter]);
  const matches = (e: LessonEntry, s = subject, y = year, d = day) => {
    const l = e.lesson ?? e.savedLesson;
    return (
      childMatches(e) &&
      (!s || l?.subject === s) &&
      (!y || l?.level === y) &&
      (!d || l?.day === d)
    );
  };
  const subjects = [
    ...new Set(
      entries
        .filter((e) => matches(e, "", year, day))
        .flatMap((e) => {
          const l = e.lesson ?? e.savedLesson;
          return l ? [l.subject] : [];
        }),
    ),
  ].sort();
  const years = [
    ...new Set(
      entries
        .filter((e) => matches(e, subject, "", day))
        .flatMap((e) => {
          const l = e.lesson ?? e.savedLesson;
          return l ? [l.level] : [];
        }),
    ),
  ].sort();
  const knownDays = new Set(
    entries
      .filter((e) => matches(e, subject, year, ""))
      .flatMap((e) => {
        const l = e.lesson ?? e.savedLesson;
        return l ? [l.day] : [];
      }),
  );
  const lessonDays = days.filter((d) => knownDays.has(d));
  useEffect(() => {
    if (!loaded || loading) return;
    if (subject && !subjects.includes(subject)) setSubject("");
    if (year && !years.includes(year)) setYear("");
    if (day && !lessonDays.includes(day as (typeof days)[number])) setDay("");
  }, [
    loaded,
    loading,
    subject,
    year,
    day,
    subjects.join(),
    years.join(),
    lessonDays.join(),
  ]);
  async function mutate(
    sessionId?: string,
    entryId?: string,
    centreId?: string,
  ) {
    const replacementForSave = entries.find(
      (e) =>
        e.entryId === replacementId &&
        e.centreId === centreId &&
        e.kind === "CENTRE",
    )?.entryId;
    if (!active || !loaded || loading || read.current || write.current) return;
    if (
      sessionId &&
      !replacementForSave &&
      entries.length >= 20 &&
      !entries.some((e) => e.sessionId === sessionId)
    ) {
      setActionError(
        "Your shortlist is full. Remove an item or convert a centre-only save first.",
      );
      return;
    }
    write.current = true;
    const stamp = ++version.current;
    setBusy(true);
    setActionError("");
    setMessage("");
    invalidateComparison();
    try {
      if (entryId) {
        await api.request(
          `/shortlist/entries/${encodeURIComponent(entryId)}`,
          { method: "DELETE" },
          true,
        );
        if (!alive.current || stamp !== version.current) return;
        setEntries((es) => es.filter((e) => e.entryId !== entryId));
        updateSelection(selection.current.filter((id) => id !== entryId));
        if (replacementId === entryId) setReplacementId("");
        setMessage("Saved item removed.");
      } else {
        const result = await api.request<{
          entry: LessonEntry;
          converted: boolean;
        }>(
          `/shortlist/lessons/${encodeURIComponent(sessionId!)}`,
          {
            method: "PUT",
            body: JSON.stringify({
              ...(notes[sessionId!]?.trim()
                ? { note: notes[sessionId!]!.trim() }
                : {}),
              ...(replacementForSave
                ? { replaceEntryId: replacementForSave }
                : {}),
            }),
          },
          true,
        );
        if (!alive.current || stamp !== version.current) return;
        setEntries((es) => [
          ...es.filter(
            (e) =>
              e.entryId !== result.entry.entryId &&
              e.sessionId !== sessionId &&
              (!result.converted || e.entryId !== replacementForSave),
          ),
          result.entry,
        ]);
        if (result.converted) {
          updateSelection(
            selection.current.filter(
              (id) =>
                id !== replacementForSave &&
                !entries.some(
                  (e) => e.entryId === id && e.sessionId === sessionId,
                ),
            ),
          );
          setReplacementId("");
        }
        setNotes((drafts) => {
          const next = { ...drafts };
          delete next[sessionId!];
          return next;
        });
        setMessage(
          result.converted
            ? "Centre-only save replaced with your selected lesson."
            : "",
        );
      }
      write.current = false;
      setBusy(false);
      await reload();
    } catch (failure) {
      if (alive.current && stamp === version.current)
        setActionError(
          failure instanceof Error
            ? failure.message
            : "Unable to update saved lessons. Retry.",
        );
    } finally {
      if (alive.current && stamp === version.current) {
        write.current = false;
        setBusy(false);
      }
    }
  }
  function queue(
    sessionId: string,
    centreId: string,
    summary: string,
    schedule?: LessonSchedule,
    options: { level?: string; preselectChildId?: string } = {},
  ) {
    if (!active || !loaded || loading || write.current) return;
    const replacement = entries.find(
      (e) =>
        e.entryId === replacementId &&
        e.centreId === centreId &&
        e.kind === "CENTRE",
    );
    setActionError("");
    setMessage("");
    const travelContext = captureTravelContext(sessionId, centreId, schedule);
    setCart((current) => {
      if (current.some((i) => i.sessionId === sessionId)) return current;
      if (current.length >= 20) {
        setActionError("Select at most twenty lessons.");
        return current;
      }
      const next = [
        ...current,
        {
          sessionId,
          centreId,
          summary,
          level: options.level,
          replaceEntryId: replacement?.entryId,
          travelContext,
        },
      ];
      const additions = next.filter(
        (i) =>
          !i.replaceEntryId &&
          !entries.some((e) => e.sessionId === i.sessionId),
      ).length;
      if (entries.length + additions > 20) {
        setActionError(
          "Your shortlist has room for fewer lessons. Remove an item first.",
        );
        return current;
      }
      return next;
    });
    // Ask straight away instead of waiting for the parent to find the selection bar,
    // pre-tagging the child being searched for when the lesson is at their level.
    const preselect =
      options.preselectChildId ??
      (searchChild && options.level === searchChild.level
        ? searchChild.childId
        : undefined);
    if (preselect)
      setCartChildIds((ids) =>
        ids.includes(preselect) ? ids : [...ids, preselect],
      );
    setCartOpen(true);
    void reloadChildren();
  }
  // Tags mean "a lesson this child could take": the child's level must match.
  const cartLevels = [
    ...new Set(cart.flatMap((i) => (i.level ? [i.level] : []))),
  ];
  const assignmentEntry = entries.find((e) => e.entryId === assignmentEntryId);
  const assignmentLevel = (
    assignmentEntry?.lesson ?? assignmentEntry?.savedLesson
  )?.level;
  function childBlock(childId: string): string | null {
    const child = availableChildren.find((c) => c.childId === childId);
    if (!child) return null;
    if (assignmentEntryId) {
      // Existing tags stay valid after a child moves up a level.
      if (assignmentEntry?.children?.some((c) => c.childId === childId))
        return null;
      return assignmentLevel && assignmentLevel !== child.level
        ? `${child.level}, but this is a ${assignmentLevel} lesson`
        : null;
    }
    const other = cartLevels.find((level) => level !== child.level);
    if (!other) return null;
    return cartLevels.length === 1
      ? `${child.level}, but this is a ${other} lesson`
      : `${child.level}; not every selected lesson is ${child.level}`;
  }
  async function commitDraft(assignment = false) {
    if (
      !active ||
      write.current ||
      read.current ||
      (!assignment && !cart.length)
    )
      return;
    write.current = true;
    setBusy(true);
    setActionError("");
    invalidateComparison();
    const stamp = ++version.current;
    try {
      const result = assignment
        ? await api.request<{ entry: LessonEntry }>(
            `/shortlist/entries/${encodeURIComponent(assignmentEntryId)}/children`,
            {
              method: "PUT",
              body: JSON.stringify({
                childIds: assignmentChildIds.filter((id) => !childBlock(id)),
              }),
            },
            true,
          )
        : await api.request<{ entries: LessonEntry[] }>(
            "/shortlist/lesson-cart",
            {
              method: "POST",
              body: JSON.stringify({
                items: cart.map((i) => ({
                  sessionId: i.sessionId,
                  ...(i.travelContext
                    ? { travelContext: i.travelContext }
                    : {}),
                  ...(i.replaceEntryId
                    ? { replaceEntryId: i.replaceEntryId }
                    : {}),
                  ...(notes[i.sessionId]?.trim()
                    ? { note: notes[i.sessionId]!.trim() }
                    : {}),
                })),
                childIds: cartChildIds.filter((id) => !childBlock(id)),
              }),
            },
            true,
          );
      if (!alive.current || stamp !== version.current) return;
      const confirmed = "entries" in result ? result.entries : [result.entry];
      setEntries((es) => [
        ...es.filter(
          (e) =>
            !confirmed.some(
              (c) =>
                c.entryId === e.entryId ||
                (c.sessionId && c.sessionId === e.sessionId),
            ),
        ),
        ...confirmed,
      ]);
      if (assignment) {
        setAssignmentEntryId("");
        setAssignmentChildIds([]);
        setMessage("Child tags updated.");
      } else {
        setCart([]);
        setCartOpen(false);
        setCartChildIds([]);
        setMessage(
          `Saved to your shortlist${confirmed.length > 1 ? ` (${confirmed.length} lessons)` : ""}.`,
        );
        setNotes((current) =>
          Object.fromEntries(
            Object.entries(current).filter(
              ([id]) => !cart.some((i) => i.sessionId === id),
            ),
          ),
        );
        setReplacementId("");
      }
      write.current = false;
      setBusy(false);
      await reload();
    } catch (e) {
      if (alive.current && stamp === version.current)
        setActionError(
          e instanceof Error
            ? e.message
            : "Unable to save. Your selection is retained.",
        );
    } finally {
      if (alive.current && stamp === version.current) {
        write.current = false;
        setBusy(false);
      }
    }
  }
  function missingJourney(
    sessionId: string,
    centreId: string,
    schedule?: LessonSchedule,
  ): SavedTravelContext | null {
    const entry = entries.find((e) => e.sessionId === sessionId);
    if (!entry) return null;
    const journey = captureTravelContext(sessionId, centreId, schedule);
    const key = journey?.estimate ? travelOriginKey(journey) : null;
    if (!journey || !key) return null;
    return journeysByOrigin(entry.foundContexts).some((j) => j.key === key)
      ? null
      : journey;
  }
  async function addJourney(
    sessionId: string,
    centreId: string,
    schedule?: LessonSchedule,
  ) {
    const journey = missingJourney(sessionId, centreId, schedule);
    if (!active || !journey || read.current || write.current) return;
    write.current = true;
    setBusy(true);
    setActionError("");
    setMessage("");
    invalidateComparison();
    const stamp = ++version.current;
    try {
      // Re-saving an already-saved lesson adds the journey to its history and
      // leaves its child tags as they are.
      const result = await api.request<{ entries: LessonEntry[] }>(
        "/shortlist/lesson-cart",
        {
          method: "POST",
          body: JSON.stringify({
            items: [{ sessionId, travelContext: journey }],
            childIds: [],
          }),
        },
        true,
      );
      if (!alive.current || stamp !== version.current) return;
      setEntries((es) =>
        es.map((e) => result.entries.find((r) => r.entryId === e.entryId) ?? e),
      );
      setMessage(`Journey from ${journey.origin!.address} added.`);
      write.current = false;
      setBusy(false);
      await reload();
    } catch (e) {
      if (alive.current && stamp === version.current)
        setActionError(
          e instanceof Error ? e.message : "Unable to add the journey. Retry.",
        );
    } finally {
      if (alive.current && stamp === version.current) {
        write.current = false;
        setBusy(false);
      }
    }
  }
  function select(id: string) {
    if (loading || read.current || write.current) return;
    const e = entries.find((e) => e.entryId === id);
    if (!e?.lesson || e.unavailable) return;
    const current = selection.current;
    setActionError("");
    if (current.includes(id)) {
      updateSelection(current.filter((x) => x !== id));
      return;
    }
    if (current.length >= 4) {
      setActionError("Compare at most four lessons.");
      return;
    }
    const first = entries.find((e) => current.includes(e.entryId))?.lesson;
    if (
      first &&
      (first.subject !== e.lesson.subject || first.level !== e.lesson.level)
    ) {
      setActionError(
        "Choose lessons of the same subject and academic year. Clear selection to compare another subject/year.",
      );
      return;
    }
    updateSelection([...current, id]);
  }
  function selectOnly(ids: string[]) {
    if (loading || read.current || write.current) return;
    const chosen = ids
      .map((id) => entries.find((e) => e.entryId === id))
      .filter((e): e is LessonEntry => !!e?.lesson && !e.unavailable);
    const first = chosen[0]?.lesson;
    const valid = chosen
      .filter(
        (e) =>
          e.lesson!.subject === first?.subject &&
          e.lesson!.level === first?.level,
      )
      .slice(0, 4)
      .map((e) => e.entryId);
    setActionError("");
    updateSelection(valid);
  }
  const compare = useCallback(async () => {
    if (
      !active ||
      read.current ||
      write.current ||
      comparePending.current ||
      selection.current.length < 2 ||
      selection.current.length > 4
    )
      return;
    const stamp = ++compareVersion.current;
    comparePending.current = true;
    setComparing(true);
    setComparisonError("");
    setComparison(null);
    try {
      const data = await api.request<LessonComparison>(
        "/shortlist/compare-lessons",
        {
          method: "POST",
          body: JSON.stringify({ entryIds: selection.current }),
        },
        true,
      );
      if (alive.current && stamp === compareVersion.current)
        setComparison(data);
    } catch (failure) {
      if (alive.current && stamp === compareVersion.current) {
        setComparison(null);
        setComparisonError(
          failure instanceof Error
            ? failure.message
            : "Unable to compare lessons. Retry.",
        );
      }
    } finally {
      if (alive.current && stamp === compareVersion.current) {
        comparePending.current = false;
        setComparing(false);
      }
    }
  }, [active, api, selected.join(",")]);
  return (
    <Context.Provider
      value={{
        cart,
        cartOpen,
        setCartOpen,
        cartChildIds,
        setCartChildIds,
        childFilter,
        setChildFilter,
        availableChildren,
        childBlock,
        childrenError,
        reloadChildren,
        queue,
        removeFromCart: (id) => {
          if (!busy) {
            setCart((c) => c.filter((i) => i.sessionId !== id));
            setNotes((current) =>
              Object.fromEntries(
                Object.entries(current).filter(([key]) => key !== id),
              ),
            );
          }
        },
        clearCart: () => {
          if (!busy) {
            setNotes((current) =>
              Object.fromEntries(
                Object.entries(current).filter(
                  ([id]) => !cart.some((i) => i.sessionId === id),
                ),
              ),
            );
            setCart([]);
            setCartOpen(false);
            setCartChildIds([]);
            setActionError("");
          }
        },
        confirmCart: () => commitDraft(),
        assignmentEntryId,
        assignmentChildIds,
        setAssignmentChildIds,
        editChildren: (id) => {
          setActionError("");
          setAssignmentEntryId(id);
          setAssignmentChildIds(
            entries
              .find((e) => e.entryId === id)
              ?.children?.map((c) => c.childId) ?? [],
          );
          void reloadChildren();
        },
        cancelAssignment: () => {
          if (!busy) {
            setAssignmentEntryId("");
            setActionError("");
          }
        },
        confirmAssignment: () => commitDraft(true),
        entries,
        visibleEntries: entries.filter((e) => matches(e)),
        loaded,
        loading,
        busy,
        error,
        actionError,
        message,
        reload,
        subject,
        year,
        day,
        setSubject,
        setYear,
        setDay,
        subjects,
        years,
        lessonDays,
        clearFilters: () => {
          setChildFilter("");
          setSubject("");
          setYear("");
          setDay("");
        },
        notes,
        setNote: (id, s) => setNotes((n) => ({ ...n, [id]: s })),
        save: (id, centreId) => mutate(id, undefined, centreId),
        missingJourney,
        addJourney,
        remove: (id) => mutate(undefined, id),
        replacement: entries.find((e) => e.entryId === replacementId) ?? null,
        beginConversion: (id) => {
          setActionError("");
          setMessage("");
          setReplacementId(id);
        },
        cancelConversion: () => setReplacementId(""),
        selected,
        select,
        selectOnly,
        clearSelection: () => {
          setActionError("");
          updateSelection([]);
        },
        comparison,
        comparing,
        comparisonError,
        compare,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useLessonShortlist() {
  const value = useContext(Context);
  if (!value)
    throw new Error(
      "useLessonShortlist must be inside LessonShortlistProvider",
    );
  return value;
}
