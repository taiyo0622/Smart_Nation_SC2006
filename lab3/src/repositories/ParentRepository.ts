import { requireCondition } from "../domain/errors.js";
import type { ChildProfile, Preferences, Priority } from "../domain/types.js";
import type { ChildData, PreferenceData } from "../domain/validation.js";
import type { Database } from "./Database.js";

/** Parent aggregate repository. Ownership predicates accompany every private lookup. */
export class ParentRepository {
  /**
   * Construct ParentRepository with db.
   *
   * Retain the database unit of work. A transaction-scoped repository must keep using
   * that same connection; policy checks and transaction ownership remain with the
   * caller.
   */
  constructor(public readonly db: Database) {}
  /**
   * Load a child scoped to its owning Parent aggregate.
   *
   * Retain both parent_id and child_id predicates, optionally lock the row and conceal
   * absent/unowned children with the same 404.
   */
  async child(
    parentId: string,
    childId: string,
    lock = false,
  ): Promise<ChildProfile> {
    const [child] = await this.db.rows<ChildProfile>(
      `SELECT child_profiles.*,subjects::text[] AS subjects FROM child_profiles WHERE parent_id=$1 AND child_id=$2${lock ? " FOR UPDATE" : ""}`,
      [parentId, childId],
    );
    requireCondition(child, 404, "CHILD_NOT_FOUND", "Child profile not found");
    return child;
  }

  /**
   * List only children under the supplied Parent aggregate.
   *
   * Use name/ID ordering for deterministic output. The control obtains parentId from
   * the authenticated account, not from browser input.
   */
  async children(parentId: string): Promise<ChildProfile[]> {
    return this.db.rows<ChildProfile>(
      "SELECT child_profiles.*,subjects::text[] AS subjects FROM child_profiles WHERE parent_id=$1 ORDER BY name,child_id",
      [parentId],
    );
  }

  /**
   * Insert or update validated academic child fields.
   *
   * Updates retain the parent ownership predicate and return the persisted projection.
   * Only the control decides when locking or conflict checks are required.
   */
  async saveChild(
    parentId: string,
    data: ChildData,
    childId?: string,
  ): Promise<ChildProfile> {
    const [child] = childId
      ? await this.db.rows<ChildProfile>(
          "UPDATE child_profiles SET name=$3,level=$4,subjects=$5 WHERE parent_id=$1 AND child_id=$2 RETURNING *,subjects::text[] AS subjects",
          [parentId, childId, data.name, data.level, data.subjects],
        )
      : await this.db.rows<ChildProfile>(
          "INSERT INTO child_profiles(parent_id,name,level,subjects) VALUES($1,$2,$3,$4) RETURNING *,subjects::text[] AS subjects",
          [parentId, data.name, data.level, data.subjects],
        );
    requireCondition(child, 404, "CHILD_NOT_FOUND", "Child profile not found");
    return child;
  }

  /**
   * Load preference data and its ordered availability-slot collection.
   *
   * Convert database enum arrays into text arrays and aggregate slots into one
   * projection. Missing preferences produce a setup conflict, not fabricated defaults;
   * callers verify child ownership before this lookup.
   */
  async preferences(childId: string): Promise<Preferences> {
    const [preferences] = await this.db.rows<Preferences>(
      "SELECT p.*,p.preferred_regions::text[] AS preferred_regions,p.comparison_modes::text[] AS comparison_modes,p.ranking_priorities::text[] AS ranking_priorities, COALESCE((SELECT jsonb_agg(s ORDER BY s.day,s.start_time) FROM availability_slots s WHERE s.preferences_id=p.preferences_id),'[]'::jsonb) AS slots FROM search_preferences p WHERE p.child_id=$1",
      [childId],
    );
    requireCondition(
      preferences,
      409,
      "PREFERENCES_REQUIRED",
      "Save search preferences for this child first",
    );
    const ranking = (preferences.ranking_priorities as string[]).filter(
      (priority): priority is Priority =>
        priority === "TRAVEL_TIME" || priority === "MONTHLY_FEE",
    );
    return {
      ...preferences,
      ranking_priorities: ranking.length
        ? ranking
        : preferences.origin_address
          ? ["TRAVEL_TIME", "MONTHLY_FEE"]
          : ["MONTHLY_FEE"],
    };
  }

  /**
   * Replace preference and availability aggregates on one connection.
   *
   * Choose ranking defaults based on origin, upsert scalar preferences and replace all
   * availability slots. The control owns the surrounding transaction so partial
   * replacement cannot commit.
   */
  async savePreferences(
    childId: string,
    data: PreferenceData,
  ): Promise<Preferences> {
    const origin = data.origin;
    const ranking =
      data.rankingPriorities ??
      (origin ? ["TRAVEL_TIME", "MONTHLY_FEE"] : ["MONTHLY_FEE"]);
    const [preferences] = await this.db.rows<Preferences>(
      `INSERT INTO search_preferences(child_id,subject,budget,preferred_regions,origin_address,origin_latitude,origin_longitude,buffer_minutes,max_travel_minutes,primary_transport_mode,comparison_modes,ranking_priorities,budget_unit)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
      ON CONFLICT(child_id) DO UPDATE SET subject=$2,budget=$3,preferred_regions=$4,origin_address=$5,origin_latitude=$6,origin_longitude=$7,buffer_minutes=$8,max_travel_minutes=$9,primary_transport_mode=$10,comparison_modes=$11,ranking_priorities=$12,budget_unit=$13,updated_at=now() RETURNING *`,
      [
        childId,
        data.subject,
        data.budget,
        data.preferredRegions,
        origin?.address ?? null,
        origin?.latitude ?? null,
        origin?.longitude ?? null,
        origin?.bufferMinutes ?? null,
        origin?.maxTravelMinutes ?? null,
        data.primaryTransportMode,
        data.comparisonModes,
        ranking,
        data.budgetUnit ?? "MONTHLY",
      ],
    );
    // Replace the composed slot collection after the scalar upsert, on the same transaction.
    await this.db.rows(
      "DELETE FROM availability_slots WHERE preferences_id=$1",
      [preferences!.preferences_id],
    );
    for (const slot of data.availabilitySlots)
      await this.db.rows(
        "INSERT INTO availability_slots(preferences_id,day,start_time,end_time,departure_time) VALUES($1,$2,$3,$4,$5)",
        [
          preferences!.preferences_id,
          slot.day,
          slot.startTime,
          slot.endTime,
          slot.departureTime ?? null,
        ],
      );
    return this.preferences(childId);
  }
}
