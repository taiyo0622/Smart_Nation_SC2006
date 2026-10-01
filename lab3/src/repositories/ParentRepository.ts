import { requireCondition } from "../domain/errors.js";
import type { ChildProfile, Preferences } from "../domain/types.js";
import type { ChildData, PreferenceData } from "../domain/validation.js";
import type { Database } from "./Database.js";

/** Parent aggregate repository. Ownership predicates accompany every private lookup. */
export class ParentRepository {
  constructor(public readonly db: Database) {}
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
  async children(parentId: string): Promise<ChildProfile[]> {
    return this.db.rows<ChildProfile>(
      "SELECT child_profiles.*,subjects::text[] AS subjects FROM child_profiles WHERE parent_id=$1 ORDER BY name,child_id",
      [parentId],
    );
  }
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
    return preferences;
  }
  async savePreferences(
    childId: string,
    data: PreferenceData,
  ): Promise<Preferences> {
    const origin = data.origin;
    const ranking =
      data.rankingPriorities ??
      (origin ? ["TRAVEL_TIME", "MONTHLY_FEE"] : ["MONTHLY_FEE"]);
    const [preferences] = await this.db.rows<Preferences>(
      `INSERT INTO search_preferences(child_id,subject,budget,preferred_regions,origin_address,origin_latitude,origin_longitude,buffer_minutes,max_travel_minutes,primary_transport_mode,comparison_modes,ranking_priorities)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      ON CONFLICT(child_id) DO UPDATE SET subject=$2,budget=$3,preferred_regions=$4,origin_address=$5,origin_latitude=$6,origin_longitude=$7,buffer_minutes=$8,max_travel_minutes=$9,primary_transport_mode=$10,comparison_modes=$11,ranking_priorities=$12,updated_at=now() RETURNING *`,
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
      ],
    );
    await this.db.rows(
      "DELETE FROM availability_slots WHERE preferences_id=$1",
      [preferences!.preferences_id],
    );
    for (const slot of data.availabilitySlots)
      await this.db.rows(
        "INSERT INTO availability_slots(preferences_id,day,start_time,end_time) VALUES($1,$2,$3,$4)",
        [preferences!.preferences_id, slot.day, slot.startTime, slot.endTime],
      );
    return this.preferences(childId);
  }
}
