import { randomUUID } from "node:crypto";
import {
  foundUsingData,
  foundUsingKey,
  type FoundUsingSnapshot,
  type FoundUsingContext,
} from "../domain/shortlistContext.js";
import { AppError, requireCondition } from "../domain/errors.js";
import type {
  ActorContext,
  Mode,
  SearchContext,
  MatchResult,
} from "../domain/types.js";
import { SHORTLIST_LIMIT } from "../domain/shortlist.js";
import { days } from "../domain/types.js";
import { AccountRepository } from "../repositories/AccountRepository.js";
import { CentreRepository } from "../repositories/CentreRepository.js";
import type { Database } from "../repositories/Database.js";
import type { AccountControl } from "./AccountControl.js";
import type { DiscoveryControl } from "./DiscoveryControl.js";
import type { MatchingControl } from "./MatchingControl.js";
import type { PreferenceControl } from "./PreferenceControl.js";
import type { TravelControl } from "./TravelControl.js";

/** UC-08/09/13. Saves references and computes fresh comparisons using shared matching rules. */
export class ShortlistControl {
  /**
   * Construct ShortlistControl with accounts, db, centres, discovery, preferences,
   * matching, travel.
   *
   * Retain injected collaborators so use-case orchestration can be tested independently
   * of HTTP and external providers. Construction performs no business write.
   */
  constructor(
    private readonly accounts: AccountControl,
    private readonly db: Database,
    private readonly centres: CentreRepository,
    private readonly discovery: DiscoveryControl,
    private readonly preferences: PreferenceControl,
    private readonly matching: MatchingControl,
    private readonly travel: TravelControl,
  ) {}

  /**
   * Read stable saved references for a server-resolved parent ID.
   *
   * Scope entries through the parent’s shortlist and use added_at/centre_id ordering.
   * No provider ratings or private child data are stored in these references.
   */
  private async entries(parentId: string) {
    return this.db.rows<{
      centre_id: string;
      added_at: Date;
      found_contexts: FoundUsingContext[];
    }>(
      "SELECT e.centre_id,e.added_at,e.found_contexts FROM shortlist_entries e JOIN shortlists s ON s.shortlist_id=e.shortlist_id WHERE s.parent_id=$1 AND e.session_id IS NULL ORDER BY e.added_at,e.centre_id",
      [parentId],
    );
  }

  /**
   * Build the parent’s saved-centre view with optional child matching.
   *
   * Resolve Parent ownership, load the current centre projections and verify ownership
   * of any supplied child. Without a child context, show saved entries without
   * inventing match results.
   */
  async list(actor: ActorContext, childId?: string) {
    const saved = await this.entries(await this.accounts.parentId(actor));
    const centres = await Promise.all(
      saved.map(async (entry) => {
        try {
          return await this.centres.byId(entry.centre_id);
        } catch (failure) {
          if (
            failure instanceof AppError &&
            failure.code === "CENTRE_NOT_FOUND"
          )
            return null;
          throw failure;
        }
      }),
    );
    let context: SearchContext | null = null;
    let matchingContextState:
      | "NO_CHILD"
      | "PREFERENCES_REQUIRED"
      | "PREFERENCES_INVALID"
      | "AVAILABLE"
      | "UNAVAILABLE" = "NO_CHILD";
    let matchingError: string | null = null;
    if (childId) {
      try {
        context = await this.preferences.context(actor, childId);
        matchingContextState = "AVAILABLE";
      } catch (failure) {
        // Ownership/auth/database failures must not masquerade as missing setup.
        if (
          !(failure instanceof AppError) ||
          !["PREFERENCES_REQUIRED", "PREFERENCES_INVALID"].includes(
            failure.code,
          )
        )
          throw failure;
        matchingContextState = failure.code as
          "PREFERENCES_REQUIRED" | "PREFERENCES_INVALID";
      }
    }
    let results: MatchResult[] = [];
    if (context) {
      try {
        results = await this.matching.evaluateCentres(
          context,
          centres.filter((centre) => centre !== null),
        );
      } catch (failure) {
        if (failure instanceof AppError && [401, 403].includes(failure.status))
          throw failure;
        matchingContextState = "UNAVAILABLE";
        matchingError =
          "Matching is unavailable. Saved centres are still available; retry matching.";
      }
    }
    const byId = new Map(
      results.map((result) => [result.centre.centre_id, result]),
    );
    return {
      entries: saved.map((entry, i) => ({
        centreId: entry.centre_id,
        foundContexts: entry.found_contexts ?? [],
        centre: centres[i]
          ? this.discovery.publicProjection(centres[i]!)
          : null,
        addedAt: entry.added_at,
        matching: byId.get(entry.centre_id) ?? null,
      })),
      needsMatchingContext: matchingContextState !== "AVAILABLE",
      matchingContextState,
      context,
      matchingError,
    };
  }

  /** Caller holds the Parent shortlist lock; compare and append atomically. */
  private async recordContext(
    db: Database,
    shortlistId: string,
    centreId: string,
    snapshot?: FoundUsingSnapshot,
  ) {
    const [entry] = await db.rows<{ found_contexts: FoundUsingContext[] }>(
      "SELECT found_contexts FROM shortlist_entries WHERE shortlist_id=$1 AND centre_id=$2 AND session_id IS NULL",
      [shortlistId, centreId],
    );
    const foundContexts = entry?.found_contexts ?? [];
    if (
      !snapshot ||
      foundContexts.some(
        (context) =>
          foundUsingKey(context.snapshot) === foundUsingKey(snapshot),
      )
    )
      return { contextAdded: false, foundContexts };
    const context: FoundUsingContext = {
      id: randomUUID(),
      capturedAt: new Date().toISOString(),
      snapshot,
    };
    const next = [...foundContexts, context];
    await db.rows(
      "UPDATE shortlist_entries SET found_contexts=$3::jsonb WHERE shortlist_id=$1 AND centre_id=$2 AND session_id IS NULL",
      [shortlistId, centreId, JSON.stringify(next)],
    );
    return { contextAdded: true, foundContexts: next };
  }

  /**
   * Save a public centre reference idempotently with a twenty-entry limit.
   *
   * Lock the parent’s shortlist in a Parent transaction. Existing references are
   * successful no-ops; check capacity before inserting to prevent concurrent requests
   * exceeding the limit.
   */
  async addCentre(
    actor: ActorContext,
    centreId: string,
    foundUsing?: FoundUsingSnapshot,
  ) {
    const snapshot =
      foundUsing === undefined ? undefined : foundUsingData.parse(foundUsing);
    await this.centres.byId(centreId);
    return this.accounts.transaction(actor, "PARENT", async (db) => {
      const parentId = await new AccountRepository(db).parentId(
        actor.account.account_id,
      );
      const [shortlist] = await db.rows<{ shortlist_id: string }>(
        "SELECT shortlist_id FROM shortlists WHERE parent_id=$1 FOR UPDATE",
        [parentId],
      );
      requireCondition(
        shortlist,
        409,
        "SHORTLIST_MISSING",
        "Parent shortlist is missing",
      );
      const entries = await db.rows<{
        centre_id: string;
        session_id?: string | null;
      }>(
        "SELECT centre_id,session_id FROM shortlist_entries WHERE shortlist_id=$1",
        [shortlist.shortlist_id],
      );
      if (entries.some((e) => e.centre_id === centreId && !e.session_id))
        return {
          added: false,
          alreadySaved: true,
          ...(await this.recordContext(
            db,
            shortlist.shortlist_id,
            centreId,
            snapshot,
          )),
        };
      requireCondition(
        entries.length < SHORTLIST_LIMIT,
        409,
        "SHORTLIST_FULL",
        "Remove a saved centre before adding another",
      );
      await db.rows(
        "INSERT INTO shortlist_entries(shortlist_id,centre_id) VALUES($1,$2)",
        [shortlist.shortlist_id, centreId],
      );
      return {
        added: true,
        alreadySaved: false,
        ...(await this.recordContext(
          db,
          shortlist.shortlist_id,
          centreId,
          snapshot,
        )),
      };
    });
  }

  /**
   * Import and save a live listing after an explicit Parent action.
   *
   * Fetch provider details before locking, then serialize shortlist edits, handle
   * duplicate references and enforce capacity before importing the stable place
   * reference. Import and shortlist insertion share the transaction.
   */
  async addPlace(
    actor: ActorContext,
    placeId: string,
    foundUsing?: FoundUsingSnapshot,
  ) {
    const contextSnapshot =
      foundUsing === undefined ? undefined : foundUsingData.parse(foundUsing);
    this.accounts.authorise(actor.account, "PARENT");
    const snapshot = await this.discovery.loadPlaceDetails(placeId);
    return this.accounts.transaction(actor, "PARENT", async (db) => {
      const parentId = await new AccountRepository(db).parentId(
        actor.account.account_id,
      );
      const [shortlist] = await db.rows<{ shortlist_id: string }>(
        "SELECT shortlist_id FROM shortlists WHERE parent_id=$1 FOR UPDATE",
        [parentId],
      );
      requireCondition(
        shortlist,
        409,
        "SHORTLIST_MISSING",
        "Parent shortlist is missing",
      );
      const [existing] = await db.rows<{ centre_id: string }>(
        "SELECT e.centre_id FROM shortlist_entries e JOIN tuition_centres c ON c.centre_id=e.centre_id WHERE e.shortlist_id=$1 AND c.place_id=$2 AND e.session_id IS NULL",
        [shortlist.shortlist_id, placeId],
      );
      if (existing)
        return {
          centreId: existing.centre_id,
          added: false,
          alreadySaved: true,
          ...(await this.recordContext(
            db,
            shortlist.shortlist_id,
            existing.centre_id,
            contextSnapshot,
          )),
        };
      const [count] = await db.rows<{ count: number }>(
        "SELECT count(*)::int AS count FROM shortlist_entries WHERE shortlist_id=$1",
        [shortlist.shortlist_id],
      );
      requireCondition(
        count!.count < SHORTLIST_LIMIT,
        409,
        "SHORTLIST_FULL",
        "Remove a saved centre before adding another",
      );
      const centre = await new CentreRepository(db).importPlace(snapshot);
      await db.rows(
        "INSERT INTO shortlist_entries(shortlist_id,centre_id) VALUES($1,$2)",
        [shortlist.shortlist_id, centre.centre_id],
      );
      return {
        centreId: centre.centre_id,
        added: true,
        alreadySaved: false,
        ...(await this.recordContext(
          db,
          shortlist.shortlist_id,
          centre.centre_id,
          contextSnapshot,
        )),
      };
    });
  }

  /**
   * Remove a reference only from the requesting Parent’s shortlist.
   *
   * Use both centre ID and actor-derived parent ownership in the delete. Absence is an
   * idempotent no-op; the centre record itself remains intact.
   */
  async removeCentre(actor: ActorContext, centreId: string) {
    return this.accounts.transaction(actor, "PARENT", async (db) => {
      const parentId = await new AccountRepository(db).parentId(
        actor.account.account_id,
      );
      await db.rows(
        "DELETE FROM shortlist_entries WHERE centre_id=$1 AND session_id IS NULL AND shortlist_id IN(SELECT shortlist_id FROM shortlists WHERE parent_id=$2)",
        [centreId, parentId],
      );
    });
  }

  /**
   * Validate centre selections for private comparison operations.
   *
   * Require Parent access and two-to-four distinct saved centres. The explicit
   * single-centre travel case can use a public centre without shortlist membership; all
   * selected records must be publicly visible.
   */
  private async selected(
    actor: ActorContext,
    ids: string[],
    allowSingle = false,
  ) {
    const parentId = await this.accounts.parentId(actor);
    if (allowSingle && ids.length === 1)
      return Promise.all(ids.map((id) => this.centres.byId(id)));
    requireCondition(
      ids.length >= 2 && ids.length <= 4 && new Set(ids).size === ids.length,
      400,
      "COMPARISON_SIZE",
      "Select two to four distinct centres",
    );
    const entries = await this.db.rows<{ centre_id: string }>(
      "SELECT e.centre_id FROM shortlist_entries e JOIN shortlists l USING(shortlist_id) WHERE l.parent_id=$1",
      [parentId],
    );
    requireCondition(
      ids.every((id) => entries.some((e) => e.centre_id === id)),
      403,
      "NOT_SHORTLISTED",
      "Select only centres from your own shortlist",
    );
    return Promise.all(ids.map((id) => this.centres.byId(id)));
  }

  /**
   * Build comparison columns using the shared matching rules.
   *
   * Verify selected shortlist entries and the owned child, evaluate fresh results and
   * highlight known extrema. Missing fee/rating/travel values cannot win a comparison;
   * ties may highlight multiple centres.
   */
  async compareCentres(actor: ActorContext, childId: string, ids: string[]) {
    const centres = await this.selected(actor, ids);
    const context = await this.preferences.context(actor, childId);
    const results = await this.matching.evaluateCentres(context, centres);
    const known = (
      field: "fee" | "rating" | "effectiveMinutes",
      highest = false,
    ) => {
      const values = results
        .filter((r) => r[field] !== null && r[field] !== undefined)
        .map((r) => r[field]!);
      const best = values.length
        ? highest
          ? Math.max(...values)
          : Math.min(...values)
        : null;
      return best === null
        ? []
        : results
            .filter((r) => r[field] === best)
            .map((r) => r.centre.centre_id);
    };
    return {
      child: context.child,
      columns: results,
      highlights: {
        lowestFee: known("fee"),
        highestRating: known("rating", true),
        shortestTravel: known("effectiveMinutes"),
      },
      addOrigin: !context.preferences.origin_address,
    };
  }

  /**
   * Compare journeys for the same selected lesson across transport modes.
   *
   * Resolve selections and owned preferences, choose a compatible lesson and delegate
   * per-mode estimates. Return provider capabilities without altering the saved primary
   * mode or matching classification.
   */
  async compareModes(
    actor: ActorContext,
    childId: string,
    ids: string[],
    modes: Mode[],
  ) {
    const centres = await this.selected(actor, ids, true);
    const context = await this.preferences.context(actor, childId);
    return {
      capabilities: this.travel.reportCapabilities(),
      centres: await Promise.all(
        centres.map(async (c) => {
          const result = await this.matching.evaluateCandidate(
            context,
            c,
            null,
          );
          const sessions = this.matching
            .compatibleSessions(context, c)
            .sort(
              (a, b) =>
                days.indexOf(a.day as (typeof days)[number]) -
                  days.indexOf(b.day as (typeof days)[number]) ||
                a.start_time.localeCompare(b.start_time) ||
                a.session_id.localeCompare(b.session_id),
            );
          const session = result.session ?? sessions[0];
          return this.travel.compareModes(
            context.preferences,
            c,
            session ? [session] : [],
            modes,
          );
        }),
      ),
    };
  }

  /** Explicit exact-lesson travel; child preferences supply travel settings only. */
  async compareLessonModes(
    actor: ActorContext,
    childId: string,
    sessionIds: string[],
    modes: Mode[],
  ) {
    const parent = await this.accounts.parentId(actor);
    requireCondition(
      sessionIds.length >= 1 &&
        sessionIds.length <= 4 &&
        new Set(sessionIds).size === sessionIds.length,
      400,
      "COMPARISON_SIZE",
      "Select one to four distinct lessons",
    );
    const load = async () => {
      if (sessionIds.length > 1) {
        const owned = await this.db.rows<{ session_id: string }>(
          "SELECT e.session_id FROM shortlist_entries e JOIN shortlists l USING(shortlist_id) WHERE l.parent_id=$1 AND e.session_id=ANY($2::uuid[])",
          [parent, sessionIds],
        );
        requireCondition(
          sessionIds.every((id) => owned.some((e) => e.session_id === id)),
          403,
          "NOT_SHORTLISTED",
          "Select lessons from your own shortlist",
        );
      }
      const rows = await this.db.rows<{
        session_id: string;
        centre_id: string;
      }>(
        "SELECT s.session_id,s.centre_id FROM sessions s JOIN tuition_centres c USING(centre_id) WHERE s.session_id=ANY($1::uuid[]) AND s.is_active AND c.is_public",
        [sessionIds],
      );
      requireCondition(
        rows.length === sessionIds.length,
        409,
        "LESSON_UNAVAILABLE",
        "A lesson is no longer published; refresh your selection",
      );
      return Promise.all(
        sessionIds.map(async (id) => {
          const centre = await this.centres.byId(
            rows.find((r) => r.session_id === id)!.centre_id,
          );
          const session = centre.sessions.find((s) => s.session_id === id);
          requireCondition(
            session,
            409,
            "LESSON_UNAVAILABLE",
            "A selected lesson is unavailable",
          );
          return { centre: this.discovery.publicProjection(centre), session };
        }),
      );
    };
    const context = await this.preferences.context(actor, childId);
    const lessons = await load();
    const journeys = await Promise.all(
      lessons.map(async ({ centre, session }) => ({
        centre,
        session,
        ...(await this.travel.compareModes(
          context.preferences,
          centre,
          [session],
          modes,
        )),
      })),
    );
    // Routing may take seconds. Never return a stale/hidden lesson or superseded origin.
    const current = await load();
    const latest = await this.preferences.context(actor, childId);
    requireCondition(
      JSON.stringify(current) === JSON.stringify(lessons) &&
        JSON.stringify(latest) === JSON.stringify(context),
      409,
      "TRAVEL_STALE",
      "Lessons or saved settings changed; request travel again",
    );
    return {
      capturedAt: new Date().toISOString(),
      child: context.child,
      preferences: context.preferences,
      capabilities: this.travel.reportCapabilities(),
      journeys,
    };
  }
}
