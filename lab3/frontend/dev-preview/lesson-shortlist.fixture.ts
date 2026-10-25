import { matchingFixture } from "./matching.fixture";
import type { SavedTravelContext } from "../../src/domain/shortlistContext";
import { ApiClient } from "../src/api";
import type { TuitionCentre } from "../src/types";
import type { LessonEntry } from "../src/contexts/LessonShortlistContext";
import { sessionOffering } from "../../src/domain/pricing";

/** An in-memory UI fixture, never a server/database implementation or authentication. */
export class LessonPreviewApi extends ApiClient {
  entries: LessonEntry[] = [];
  private failedReads = 0;
  constructor(
    readonly centres: TuitionCentre[],
    state = "default",
  ) {
    super(null);
    this.failedReads = state === "error" ? 2 : state.endsWith("error") ? 1 : 0;
    if (!state.endsWith("empty")) {
      for (const centre of centres)
        for (const session of centre.sessions)
          this.entries.push(this.makeEntry(centre, session.session_id));
      const base = this.entries[0];
      if (base && state === "default") {
        base.changed = true;
        base.savedLesson = { ...base.savedLesson!, fee: 25 };
        this.entries.push({
          ...structuredClone(base),
          entryId: "synthetic-retired-entry",
          sessionId: "synthetic-retired-session",
          centre: null,
          lesson: null,
          unavailable: true,
          changed: false,
        });
        this.entries.push({
          ...structuredClone(base),
          entryId: "synthetic-legacy-entry",
          sessionId: null,
          kind: "CENTRE",
          lesson: null,
          savedLesson: null,
          changed: false,
        });
      }
      if (base && state.endsWith("full"))
        this.entries = Array.from({ length: 20 }, (_, i) => ({
          ...structuredClone(base),
          entryId: `synthetic-entry-${i}`,
          sessionId: `synthetic-session-${i}`,
        }));
    }
    if (state === "travel")
      this.entries.slice(0, 2).forEach((e, i) => {
        e.foundContexts = [
          {
            id: `synthetic-travel-${i}`,
            capturedAt: "2026-10-20T06:00:00Z",
            snapshot: {
              source: "DETAILS",
              travelContext: {
                capturedAt: "2026-10-20T06:00:00Z",
                origin: {
                  address: i
                    ? "Synthetic school origin"
                    : "Synthetic home origin",
                  latitude: 1.33,
                  longitude: i ? 103.9 : 103.85,
                },
                mode: "BUS",
                departureTime: i ? "14:30" : "14:00",
                estimate: {
                  requestedAt: "2026-10-20T05:59:00Z",
                  providerMinutes: i ? 35 : 20,
                  bufferMinutes: 10,
                  effectiveMinutes: i ? 45 : 30,
                  timingBasis: "DEPARTURE_TIMETABLE",
                  readyAt: "2026-10-27T06:00:00Z",
                },
              },
            },
          },
        ];
      });
  }
  private makeEntry(centre: TuitionCentre, sessionId: string): LessonEntry {
    const session = centre.sessions.find((s) => s.session_id === sessionId)!;
    const monthly = !centre.offerings?.length && centre.fee_per_month !== null;
    const lesson = {
      sessionId,
      centreName: centre.name,
      subject: session.subject,
      level: session.level,
      tutoringType: session.tutoring_type ?? null,
      day: session.day,
      startTime: session.start_time.slice(0, 5),
      endTime: session.end_time.slice(0, 5),
      fee:
        sessionOffering(centre, session)?.hourlyRate ??
        (monthly ? centre.fee_per_month : null),
      feeUnit: monthly ? ("MONTHLY" as const) : ("HOURLY" as const),
    };
    return {
      children: [],
      entryId: `entry-${sessionId}`,
      centreId: centre.centre_id,
      sessionId,
      kind: "LESSON",
      centre,
      addedAt: "2026-10-18T03:00:00Z",
      foundContexts: [],
      lesson,
      savedLesson: { ...lesson },
      changed: false,
      unavailable: false,
    };
  }
  override async request<T>(
    path: string,
    options: RequestInit = {},
  ): Promise<T> {
    await new Promise((resolve) => setTimeout(resolve, 60));
    if (path === "/children")
      return [
        {
          child_id: "alex",
          name: "Alex",
          level: "P4",
          subjects: ["MATHEMATICS"],
        },
        {
          child_id: "sam",
          name: "Sam",
          level: "P4",
          subjects: ["MATHEMATICS"],
        },
      ] as T;
    if (/^\/children\/[^/]+\/preferences$/.test(path))
      return {
        ...matchingFixture().preferences,
        child_id: path.split("/")[2],
      } as T;
    if (path === "/shortlist/lesson-cart") {
      const body = JSON.parse(options.body as string);
      const entries = [];
      for (const item of body.items) {
        const result = await this.request<{ entry: LessonEntry }>(
          `/shortlist/lessons/${item.sessionId}`,
          { method: "PUT", body: JSON.stringify(item) },
        );
        const entry = this.entries.find(
          (e) => e.entryId === result.entry.entryId,
        )!;
        entry.children = [
          ...new Map(
            [
              ...(entry.children ?? []),
              ...body.childIds.map((id: string) => ({
                childId: id,
                name: id === "alex" ? "Alex" : "Sam",
              })),
            ].map((c) => [c.childId, c]),
          ).values(),
        ];
        entries.push(entry);
      }
      return structuredClone({ entries }) as T;
    }
    if (path.endsWith("/children") && path.startsWith("/shortlist/entries/")) {
      const entry = this.entries.find((e) => e.entryId === path.split("/")[3])!;
      entry.children = JSON.parse(options.body as string).childIds.map(
        (id: string) => ({ childId: id, name: id === "alex" ? "Alex" : "Sam" }),
      );
      return structuredClone({ entry }) as T;
    }
    if (path === "/shortlist/lessons") {
      if (this.failedReads > 0) {
        this.failedReads--;
        throw new Error(
          "Synthetic connection interruption. Retry saved lessons.",
        );
      }
      return structuredClone({ entries: this.entries }) as T;
    }
    if (path.startsWith("/shortlist/entries/") && options.method === "DELETE") {
      this.entries = this.entries.filter(
        (e) => e.entryId !== decodeURIComponent(path.split("/").at(-1)!),
      );
      return { removed: true } as T;
    }
    if (path.startsWith("/shortlist/lessons/") && options.method === "PUT") {
      const sessionId = decodeURIComponent(path.split("/").at(-1)!);
      const centre = this.centres.find((c) =>
        c.sessions.some((s) => s.session_id === sessionId),
      );
      if (!centre) throw new Error("Synthetic lesson is unavailable");
      const body = JSON.parse(options.body as string) as {
        note?: string;
        travelContext?: SavedTravelContext;
        replaceEntryId?: string;
      };
      const legacy = this.entries.find(
        (e) => e.entryId === body.replaceEntryId,
      );
      const existing = this.entries.find((e) => e.sessionId === sessionId);
      const entry = legacy
        ? {
            ...this.makeEntry(centre, sessionId),
            entryId: legacy.entryId,
            addedAt: legacy.addedAt,
            foundContexts: [
              ...legacy.foundContexts,
              ...(existing?.foundContexts ?? []),
            ],
          }
        : (existing ?? this.makeEntry(centre, sessionId));
      if (!legacy && !existing && this.entries.length >= 20)
        throw new Error("Your shortlist is full");
      if (body.note || body.travelContext)
        entry.foundContexts.push({
          id: `synthetic-note-${entry.entryId}`,
          capturedAt: new Date().toISOString(),
          snapshot: {
            source: "DETAILS",
            ...(body.note ? { note: body.note } : {}),
            ...(body.travelContext
              ? { travelContext: body.travelContext }
              : {}),
          },
        });
      this.entries = this.entries.filter(
        (e) => e.entryId !== entry.entryId && e.sessionId !== sessionId,
      );
      this.entries.push(entry);
      return structuredClone({ entry, converted: !!legacy }) as T;
    }
    if (path === "/shortlist/compare-lessons") {
      const ids = (JSON.parse(options.body as string) as { entryIds: string[] })
        .entryIds;
      const columns = ids.map((id) => ({
        ...this.entries.find((e) => e.entryId === id)!,
        rating: null,
        ratingSource: null,
        ratingFetchedAt: null,
      }));
      if (columns.some((e) => !e.lesson))
        throw new Error("Choose active lessons");
      const fees = columns.flatMap((e) =>
        e.lesson!.fee === null ? [] : [e.lesson!.fee],
      );
      const first = columns[0]!.lesson!;
      return structuredClone({
        columns,
        subject: first.subject,
        level: first.level,
        capturedAt: new Date().toISOString(),
        highlights: {
          lowestFee: columns
            .filter((e) => e.lesson!.fee === Math.min(...fees))
            .map((e) => e.entryId),
          highestRating: [],
        },
      }) as T;
    }
    if (path.startsWith("/centres/")) {
      const centre = this.centres.find(
        (c) =>
          c.centre_id ===
          decodeURIComponent(path.split("?")[0]!.split("/").at(-1)!),
      );
      return structuredClone({
        centre,
        snapshot: null,
        providerState: "UNAVAILABLE",
        approvalLabel: centre?.approved
          ? "Approved centre"
          : "Not platform-approved",
      }) as T;
    }
    throw new Error(`Synthetic lesson preview does not support ${path}`);
  }
}
