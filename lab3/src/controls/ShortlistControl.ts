import { requireCondition } from "../domain/errors.js";
import type { ActorContext, Mode } from "../domain/types.js";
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
  constructor(
    private readonly accounts: AccountControl,
    private readonly db: Database,
    private readonly centres: CentreRepository,
    private readonly discovery: DiscoveryControl,
    private readonly preferences: PreferenceControl,
    private readonly matching: MatchingControl,
    private readonly travel: TravelControl,
  ) {}
  private async entries(parentId: string) {
    return this.db.rows<{ centre_id: string; added_at: Date }>(
      "SELECT e.centre_id,e.added_at FROM shortlist_entries e JOIN shortlists s ON s.shortlist_id=e.shortlist_id WHERE s.parent_id=$1 ORDER BY e.added_at,e.centre_id",
      [parentId],
    );
  }
  async list(actor: ActorContext, childId?: string) {
    const saved = await this.entries(await this.accounts.parentId(actor));
    const centres = await Promise.all(
      saved.map((e) => this.centres.byId(e.centre_id, false)),
    );
    const context = childId
      ? await this.preferences.context(actor, childId)
      : null;
    const results = context
      ? await this.matching.evaluateCentres(context, centres)
      : null;
    return {
      entries: centres.map((centre, i) => ({
        centre: this.discovery.publicProjection(centre),
        addedAt: saved[i]!.added_at,
        matching: results?.[i] ?? null,
      })),
      needsMatchingContext: !context,
    };
  }
  async addCentre(actor: ActorContext, centreId: string) {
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
      const entries = await db.rows<{ centre_id: string }>(
        "SELECT centre_id FROM shortlist_entries WHERE shortlist_id=$1",
        [shortlist.shortlist_id],
      );
      if (entries.some((e) => e.centre_id === centreId))
        return { added: false, alreadySaved: true };
      requireCondition(
        entries.length < 10,
        409,
        "SHORTLIST_FULL",
        "Remove a saved centre before adding another",
      );
      await db.rows(
        "INSERT INTO shortlist_entries(shortlist_id,centre_id) VALUES($1,$2)",
        [shortlist.shortlist_id, centreId],
      );
      return { added: true, alreadySaved: false };
    });
  }
  async addPlace(actor: ActorContext, placeId: string) {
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
      const [existing] = await db.rows<{ centre_id: string }>(
        "SELECT e.centre_id FROM shortlist_entries e JOIN tuition_centres c ON c.centre_id=e.centre_id WHERE e.shortlist_id=$1 AND c.place_id=$2",
        [shortlist!.shortlist_id, placeId],
      );
      if (existing)
        return {
          centreId: existing.centre_id,
          added: false,
          alreadySaved: true,
        };
      const [count] = await db.rows<{ count: number }>(
        "SELECT count(*)::int AS count FROM shortlist_entries WHERE shortlist_id=$1",
        [shortlist!.shortlist_id],
      );
      requireCondition(
        count!.count < 10,
        409,
        "SHORTLIST_FULL",
        "Remove a saved centre before adding another",
      );
      const centre = await new CentreRepository(db).importPlace(snapshot);
      await db.rows(
        "INSERT INTO shortlist_entries(shortlist_id,centre_id) VALUES($1,$2)",
        [shortlist!.shortlist_id, centre.centre_id],
      );
      return { centreId: centre.centre_id, added: true, alreadySaved: false };
    });
  }
  async removeCentre(actor: ActorContext, centreId: string) {
    return this.accounts.transaction(actor, "PARENT", async (db) => {
      const parentId = await new AccountRepository(db).parentId(
        actor.account.account_id,
      );
      await db.rows(
        "DELETE FROM shortlist_entries WHERE centre_id=$1 AND shortlist_id IN(SELECT shortlist_id FROM shortlists WHERE parent_id=$2)",
        [centreId, parentId],
      );
    });
  }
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
    const entries = await this.entries(parentId);
    requireCondition(
      ids.every((id) => entries.some((e) => e.centre_id === id)),
      403,
      "NOT_SHORTLISTED",
      "Select only centres from your own shortlist",
    );
    return Promise.all(ids.map((id) => this.centres.byId(id)));
  }
  async compareCentres(actor: ActorContext, childId: string, ids: string[]) {
    const centres = await this.selected(actor, ids);
    const context = await this.preferences.context(actor, childId);
    const results = await this.matching.evaluateCentres(context, centres);
    const known = (
      field: "monthlyFee" | "rating" | "effectiveMinutes",
      highest = false,
    ) => {
      const values = results
        .filter((r) => r[field] !== null)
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
        lowestFee: known("monthlyFee"),
        highestRating: known("rating", true),
        shortestTravel: known("effectiveMinutes"),
      },
      addOrigin: !context.preferences.origin_address,
    };
  }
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
                a.day.localeCompare(b.day) ||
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
}
