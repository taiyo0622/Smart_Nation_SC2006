import { randomUUID } from "node:crypto";
import type {
  ActorContext,
  Row,
  Session,
  TuitionCentre,
} from "../domain/types.js";
import { AppError, requireCondition } from "../domain/errors.js";
import { sessionOffering } from "../domain/pricing.js";
import { SHORTLIST_LIMIT } from "../domain/shortlist.js";
import {
  foundUsingKey,
  type FoundUsingContext,
  savedTravelContextData,
  type SavedTravelContext,
} from "../domain/shortlistContext.js";
import type { AccountControl } from "./AccountControl.js";
import type { DiscoveryControl } from "./DiscoveryControl.js";
import type { Database } from "../repositories/Database.js";
import { AccountRepository } from "../repositories/AccountRepository.js";
import { CentreRepository } from "../repositories/CentreRepository.js";

export interface LessonSnapshot {
  sessionId: string;
  centreName: string | null;
  subject: string;
  level: string;
  tutoringType: string | null;
  day: string;
  startTime: string;
  endTime: string;
  fee: number | null;
  feeUnit: "HOURLY" | "MONTHLY";
}
interface Saved extends Row {
  shortlist_id: string;
  entry_id: string;
  centre_id: string;
  session_id: string | null;
  lesson_snapshot: LessonSnapshot | null;
  added_at: Date;
  found_contexts: FoundUsingContext[];
}
export function lessonSnapshot(
  centre: TuitionCentre,
  session: Session,
): LessonSnapshot {
  const offering = sessionOffering(centre, session);
  const monthly = !centre.offerings?.length && centre.fee_per_month != null;
  return {
    sessionId: session.session_id,
    centreName: centre.name,
    subject: session.subject,
    level: session.level,
    tutoringType: session.tutoring_type ?? null,
    day: session.day,
    startTime: session.start_time.slice(0, 5),
    endTime: session.end_time.slice(0, 5),
    fee: offering?.hourlyRate ?? (monthly ? centre.fee_per_month : null),
    feeUnit: monthly ? "MONTHLY" : "HOURLY",
  };
}
/** JSONB sorts object keys; compare the values rather than serialised key order. */
export function lessonChanged(
  current: LessonSnapshot,
  saved: LessonSnapshot | null,
): boolean {
  return (
    !saved ||
    (Object.keys(current) as (keyof LessonSnapshot)[]).some(
      (key) => current[key] !== saved[key],
    )
  );
}
/** Lesson operations are separate from the retained centre-based compatibility APIs. */
export class LessonShortlistControl {
  constructor(
    private readonly accounts: AccountControl,
    private readonly db: Database,
    private readonly discovery: DiscoveryControl,
  ) {}
  private rows(db: Database, parentId: string) {
    return db.rows<Saved>(
      `SELECT e.* FROM shortlist_entries e JOIN shortlists l ON l.shortlist_id=e.shortlist_id
      WHERE l.parent_id=$1 ORDER BY e.added_at,e.entry_id`,
      [parentId],
    );
  }
  private async project(db: Database, row: Saved) {
    // Read only public centre projections. Historical snapshots already belong to this Parent.
    const centres = new CentreRepository(db);
    const centre = await centres
      .byId(row.centre_id)
      .catch((failure: unknown) => {
        if (
          failure &&
          typeof failure === "object" &&
          "code" in failure &&
          failure.code === "CENTRE_NOT_FOUND"
        )
          return null;
        throw failure;
      });
    const session = row.session_id
      ? centre?.sessions.find((s) => s.session_id === row.session_id)
      : null;
    const lesson = centre && session ? lessonSnapshot(centre, session) : null;
    const children = await db.rows<{ childId: string; name: string }>(
      `SELECT c.child_id AS "childId",c.name FROM shortlist_entry_children t
       JOIN child_profiles c ON c.child_id=t.child_id
       JOIN shortlists l ON l.shortlist_id=$2 AND l.parent_id=c.parent_id
       WHERE t.entry_id=$1 ORDER BY c.name,c.child_id`,
      [row.entry_id, row.shortlist_id],
    );
    return {
      children,
      entryId: row.entry_id,
      centreId: row.centre_id,
      sessionId: row.session_id,
      kind: row.session_id ? ("LESSON" as const) : ("CENTRE" as const),
      centre: centre ? this.discovery.publicProjection(centre) : null,
      addedAt: row.added_at,
      foundContexts: row.found_contexts ?? [],
      savedLesson: row.lesson_snapshot,
      lesson,
      unavailable: row.session_id ? !lesson : !centre,
      changed: !!lesson && lessonChanged(lesson, row.lesson_snapshot),
    };
  }
  async list(actor: ActorContext) {
    const parent = await this.accounts.parentId(actor);
    const rows = await this.rows(this.db, parent);
    return {
      entries: await Promise.all(rows.map((row) => this.project(this.db, row))),
    };
  }
  async save(
    actor: ActorContext,
    sessionId: string,
    input: {
      note?: string | undefined;
      travelContext?: SavedTravelContext | undefined;
      replaceEntryId?: string | undefined;
    },
  ) {
    return this.accounts.transaction(actor, "PARENT", async (db) => {
      const parent = await new AccountRepository(db).parentId(
        actor.account.account_id,
      );
      return this.saveIn(db, parent, sessionId, input);
    });
  }
  private async saveIn(
    db: Database,
    parent: string,
    sessionId: string,
    input: {
      note?: string | undefined;
      travelContext?: SavedTravelContext | undefined;
      replaceEntryId?: string | undefined;
    },
  ) {
    const [list] = await db.rows<{ shortlist_id: string }>(
      "SELECT shortlist_id FROM shortlists WHERE parent_id=$1 FOR UPDATE",
      [parent],
    );
    requireCondition(
      list,
      409,
      "SHORTLIST_MISSING",
      "Parent shortlist is missing",
    );
    // Publication takes centre/session locks; do not save a Session retired during this request.
    const [session] = await db.rows<Session>(
      `SELECT s.* FROM sessions s JOIN tuition_centres c ON c.centre_id=s.centre_id
        WHERE s.session_id=$1 AND s.is_active AND c.is_public FOR SHARE OF c,s`,
      [sessionId],
    );
    requireCondition(
      session,
      404,
      "LESSON_UNAVAILABLE",
      "This lesson is no longer publicly offered",
    );
    const centre = await new CentreRepository(db).byId(session.centre_id);
    const entries = await this.rows(db, parent);
    const replacement = input.replaceEntryId
      ? entries.find((e) => e.entry_id === input.replaceEntryId)
      : undefined;
    if (input.replaceEntryId)
      requireCondition(
        replacement &&
          replacement.session_id === null &&
          replacement.centre_id === session.centre_id,
        409,
        "INVALID_LEGACY_REPLACEMENT",
        "Choose an owned centre-only save from this same centre",
      );
    const existing = entries.find((e) => e.session_id === sessionId);
    requireCondition(
      existing || replacement || entries.length < SHORTLIST_LIMIT,
      409,
      "SHORTLIST_FULL",
      "Remove a saved item before adding another lesson",
    );
    const entryId = replacement?.entry_id ?? existing?.entry_id ?? randomUUID();
    const contexts = [
      ...(replacement?.found_contexts ?? existing?.found_contexts ?? []),
    ];
    if (existing && replacement)
      for (const c of existing.found_contexts ?? [])
        if (
          !contexts.some(
            (x) => foundUsingKey(x.snapshot) === foundUsingKey(c.snapshot),
          )
        )
          contexts.push(c);
    const note = input.note?.trim();
    if (note || input.travelContext) {
      const snapshot = {
        source: "DETAILS" as const,
        ...(note ? { note } : {}),
        ...(input.travelContext
          ? { travelContext: savedTravelContextData.parse(input.travelContext) }
          : {}),
      };
      if (
        !contexts.some(
          (c) => foundUsingKey(c.snapshot) === foundUsingKey(snapshot),
        )
      )
        contexts.push({
          id: randomUUID(),
          capturedAt: new Date().toISOString(),
          snapshot,
        });
    }
    const snapshot = lessonSnapshot(centre, session);
    // Consolidate a duplicate lesson into the legacy entry, preserving its original
    // identity/time and both private histories. All steps share the shortlist lock.
    if (existing && replacement) {
      await db.rows(
        `INSERT INTO shortlist_entry_children(entry_id,child_id)
          SELECT $1,child_id FROM shortlist_entry_children WHERE entry_id=$2
          ON CONFLICT DO NOTHING`,
        [replacement.entry_id, existing.entry_id],
      );
    }
    if (existing && replacement)
      await db.rows("DELETE FROM shortlist_entries WHERE entry_id=$1", [
        existing.entry_id,
      ]);
    if (replacement)
      await db.rows(
        "UPDATE shortlist_entries SET session_id=$2,lesson_snapshot=$3::jsonb,found_contexts=$4::jsonb WHERE entry_id=$1",
        [
          entryId,
          sessionId,
          JSON.stringify(snapshot),
          JSON.stringify(contexts),
        ],
      );
    else if (existing)
      await db.rows(
        "UPDATE shortlist_entries SET found_contexts=$2::jsonb WHERE entry_id=$1",
        [entryId, JSON.stringify(contexts)],
      );
    else
      await db.rows(
        `INSERT INTO shortlist_entries(entry_id,shortlist_id,centre_id,session_id,lesson_snapshot,found_contexts)
        VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb)`,
        [
          entryId,
          list.shortlist_id,
          session.centre_id,
          sessionId,
          JSON.stringify(snapshot),
          JSON.stringify(contexts),
        ],
      );
    const saved = (await this.rows(db, parent)).find(
      (e) => e.entry_id === entryId,
    )!;
    return {
      entryId,
      sessionId,
      added: !existing,
      converted: !!replacement,
      entry: await this.project(db, saved),
    };
  }

  private async validateChildren(db: Database, parent: string, ids: string[]) {
    requireCondition(
      ids.length <= 100 && new Set(ids).size === ids.length,
      400,
      "INVALID_CHILD_TAGS",
      "Choose distinct children",
    );
    if (!ids.length) return [];
    const children = await db.rows<{
      child_id: string;
      name: string;
      level: string;
    }>(
      `SELECT child_id,name,level FROM child_profiles WHERE parent_id=$1 AND child_id=ANY($2::uuid[]) FOR SHARE`,
      [parent, ids],
    );
    requireCondition(
      children.length === ids.length,
      404,
      "CHILD_NOT_FOUND",
      "Choose only your own current child profiles",
    );
    return children;
  }
  /**
   * Child tags mean "a lesson this child could take", so a tagged child must be at the
   * lesson's academic level (subject may differ). Children already tagged on the entry
   * keep their tag even if their level has since changed.
   */
  private requireLevelMatch(
    children: { child_id: string; name: string; level: string }[],
    lessonLevels: string[],
    alreadyTagged: Set<string> = new Set(),
  ) {
    for (const child of children) {
      if (alreadyTagged.has(child.child_id)) continue;
      const other = lessonLevels.find((level) => level !== child.level);
      requireCondition(
        !other,
        409,
        "CHILD_LEVEL_MISMATCH",
        `${child.name} is ${child.level}, but this lesson is ${other}. Save it unassigned or choose a ${other} child.`,
      );
    }
  }
  async saveCart(
    actor: ActorContext,
    items: {
      sessionId: string;
      note?: string | undefined;
      travelContext?: SavedTravelContext | undefined;
      replaceEntryId?: string | undefined;
    }[],
    childIds: string[],
  ) {
    requireCondition(
      items.length >= 1 &&
        items.length <= 20 &&
        new Set(items.map((i) => i.sessionId)).size === items.length,
      400,
      "INVALID_LESSON_CART",
      "Choose one to twenty distinct lessons",
    );
    const replacements = items.flatMap((i) =>
      i.replaceEntryId ? [i.replaceEntryId] : [],
    );
    requireCondition(
      new Set(replacements).size === replacements.length,
      400,
      "INVALID_LEGACY_REPLACEMENT",
      "Choose one lesson per centre-only save",
    );
    return this.accounts.transaction(actor, "PARENT", async (db) => {
      const parent = await new AccountRepository(db).parentId(
        actor.account.account_id,
      );
      await db.rows(
        "SELECT shortlist_id FROM shortlists WHERE parent_id=$1 FOR UPDATE",
        [parent],
      );
      const children = await this.validateChildren(db, parent, childIds);
      if (children.length) {
        const levels = await db.rows<{ level: string }>(
          "SELECT DISTINCT level FROM sessions WHERE session_id=ANY($1::uuid[])",
          [items.map((i) => i.sessionId)],
        );
        this.requireLevelMatch(
          children,
          levels.map((l) => l.level),
        );
      }
      const entries = [];
      for (const item of items) {
        const result = await this.saveIn(db, parent, item.sessionId, item);
        for (const childId of childIds)
          await db.rows(
            "INSERT INTO shortlist_entry_children(entry_id,child_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
            [result.entryId, childId],
          );
        entries.push(
          await this.project(
            db,
            (await this.rows(db, parent)).find(
              (e) => e.entry_id === result.entryId,
            )!,
          ),
        );
      }
      return { entries };
    });
  }
  async assignChildren(
    actor: ActorContext,
    entryId: string,
    childIds: string[],
  ) {
    return this.accounts.transaction(actor, "PARENT", async (db) => {
      const parent = await new AccountRepository(db).parentId(
        actor.account.account_id,
      );
      await db.rows(
        "SELECT shortlist_id FROM shortlists WHERE parent_id=$1 FOR UPDATE",
        [parent],
      );
      const entry = (await this.rows(db, parent)).find(
        (e) => e.entry_id === entryId,
      );
      requireCondition(
        entry,
        404,
        "NOT_SHORTLISTED",
        "Choose your own saved item",
      );
      const children = await this.validateChildren(db, parent, childIds);
      if (children.length && entry.session_id) {
        const [lesson] = await db.rows<{ level: string }>(
          "SELECT level FROM sessions WHERE session_id=$1",
          [entry.session_id],
        );
        const tagged = await db.rows<{ child_id: string }>(
          "SELECT child_id FROM shortlist_entry_children WHERE entry_id=$1",
          [entryId],
        );
        if (lesson)
          this.requireLevelMatch(
            children,
            [lesson.level],
            new Set(tagged.map((t) => t.child_id)),
          );
      }
      await db.rows("DELETE FROM shortlist_entry_children WHERE entry_id=$1", [
        entryId,
      ]);
      for (const childId of childIds)
        await db.rows(
          "INSERT INTO shortlist_entry_children(entry_id,child_id) VALUES($1,$2)",
          [entryId, childId],
        );
      return { entry: await this.project(db, entry) };
    });
  }
  async remove(actor: ActorContext, entryId: string) {
    return this.accounts.transaction(actor, "PARENT", async (db) => {
      const parent = await new AccountRepository(db).parentId(
        actor.account.account_id,
      );
      await db.rows(
        "SELECT shortlist_id FROM shortlists WHERE parent_id=$1 FOR UPDATE",
        [parent],
      );
      const rows = await db.rows(
        `DELETE FROM shortlist_entries e USING shortlists l
        WHERE e.shortlist_id=l.shortlist_id AND l.parent_id=$1 AND e.entry_id=$2 RETURNING e.entry_id`,
        [parent, entryId],
      );
      return { removed: rows.length > 0 };
    });
  }
  async compare(actor: ActorContext, entryIds: string[]) {
    requireCondition(
      entryIds.length >= 2 &&
        entryIds.length <= 4 &&
        new Set(entryIds).size === entryIds.length,
      400,
      "COMPARISON_SIZE",
      "Select two to four distinct saved lessons",
    );
    const list = await this.list(actor);
    requireCondition(
      entryIds.every((id) => list.entries.some((e) => e.entryId === id)),
      403,
      "NOT_SHORTLISTED",
      "Select only your own saved lessons",
    );
    const entries = entryIds.map((id) =>
      list.entries.find((e) => e.entryId === id)!,
    );
    requireCondition(
      entries.every((e) => e.lesson && !e.unavailable),
      409,
      "LESSON_UNAVAILABLE",
      "Choose active lessons; centre-only or unavailable saves cannot be compared",
    );
    const first = entries[0]!.lesson!;
    requireCondition(
      entries.every(
        (e) =>
          e.lesson!.subject === first.subject &&
          e.lesson!.level === first.level,
      ),
      400,
      "COMPARISON_CONTEXT",
      "Choose lessons of the same subject and academic year",
    );
    const details = new Map(
      await Promise.all(
        [...new Set(entries.map((e) => e.centreId))].map(
          async (id) =>
            [id, await this.discovery.loadCentreDetails(id)] as const,
        ),
      ),
    );
    // Provider refresh can take seconds. Re-read publication/visibility afterwards,
    // rather than treating the centre read before that request as still current.
    const refreshed = new Map(
      await Promise.all(
        [...details.keys()].map(async (id) => {
          try {
            return [
              id,
              this.discovery.publicProjection(
                await new CentreRepository(this.db).byId(id),
              ),
            ] as const;
          } catch (failure) {
            if (
              failure instanceof AppError &&
              failure.code === "CENTRE_NOT_FOUND"
            )
              throw new AppError(
                409,
                "LESSON_UNAVAILABLE",
                "A selected centre is no longer public; refresh your shortlist",
              );
            throw failure;
          }
        }),
      ),
    );
    const columns = entries.map((e) => {
      const detail = details.get(e.centreId)!;
      // Revalidate current lesson after live detail refresh, which may span publication.
      const centre = refreshed.get(e.centreId)!;
      const session = centre.sessions.find((s) => s.session_id === e.sessionId);
      requireCondition(
        session,
        409,
        "LESSON_UNAVAILABLE",
        "A selected lesson changed; return to your shortlist and refresh",
      );
      const lesson = lessonSnapshot(centre, session);
      requireCondition(
        lesson.subject === first.subject && lesson.level === first.level,
        409,
        "COMPARISON_CONTEXT",
        "A selected lesson changed subject/year; refresh your shortlist",
      );
      return {
        ...e,
        centre,
        lesson,
        changed: lessonChanged(lesson, e.savedLesson),
        rating: detail.snapshot?.rating ?? null,
        ratingSource: detail.snapshot?.source ?? null,
        ratingFetchedAt: detail.snapshot?.retrievedAt ?? null,
      };
    });
    const fees = columns
      .map((c) => c.lesson.fee)
      .filter((n): n is number => n !== null);
    const ratings = columns
      .map((c) => c.rating)
      .filter((n): n is number => n !== null);
    const sameUnit =
      new Set(
        columns
          .filter((c) => c.lesson.fee !== null)
          .map((c) => c.lesson.feeUnit),
      ).size <= 1;
    return {
      columns,
      subject: first.subject,
      level: first.level,
      capturedAt: new Date().toISOString(),
      highlights: {
        lowestFee:
          sameUnit && fees.length
            ? columns
                .filter((c) => c.lesson.fee === Math.min(...fees))
                .map((c) => c.entryId)
            : [],
        highestRating: ratings.length
          ? columns
              .filter((c) => c.rating === Math.max(...ratings))
              .map((c) => c.entryId)
          : [],
      },
    };
  }
}
