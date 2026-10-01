import { requireCondition } from "../domain/errors.js";
import type { PlacesSnapshot, TuitionCentre } from "../domain/types.js";
import type { ProfileData } from "../domain/validation.js";
import type { Database } from "./Database.js";

/** Explicit public projection prevents accidental disclosure of evidence or private drafts. */
export class CentreRepository {
  constructor(public readonly db: Database) {}
  private select = `SELECT c.*,c.levels_offered::text[] AS levels_offered,c.subjects_offered::text[] AS subjects_offered, (c.is_public AND r.status='APPROVED' AND r.applicant_account_id=c.owner_account_id AND r.centre_id=c.centre_id AND a.status='ACTIVE' AND a.role='TUITION_CENTRE') IS TRUE AS approved,
    COALESCE((SELECT jsonb_agg(s ORDER BY s.day,s.start_time,s.session_id) FROM sessions s WHERE s.centre_id=c.centre_id),'[]'::jsonb) AS sessions
    FROM tuition_centres c LEFT JOIN accounts a ON a.account_id=c.owner_account_id LEFT JOIN centre_registrations r ON r.registration_id=c.current_approved_registration_id`;
  async publicCentres(): Promise<TuitionCentre[]> {
    return this.db.rows<TuitionCentre>(
      `${this.select} WHERE c.is_public ORDER BY c.centre_id`,
    );
  }
  async byId(id: string, publicOnly = true): Promise<TuitionCentre> {
    const [centre] = await this.db.rows<TuitionCentre>(
      `${this.select} WHERE c.centre_id=$1${publicOnly ? " AND c.is_public" : ""}`,
      [id],
    );
    requireCondition(centre, 404, "CENTRE_NOT_FOUND", "Centre not found");
    return centre;
  }
  async lock(id: string): Promise<void> {
    requireCondition(
      (
        await this.db.rows(
          "SELECT centre_id FROM tuition_centres WHERE centre_id=$1 FOR UPDATE",
          [id],
        )
      )[0],
      404,
      "CENTRE_NOT_FOUND",
      "Centre not found",
    );
  }
  /** Saves only a stable listing reference after an explicit shortlist/claim operation. */
  async importPlace(snapshot: PlacesSnapshot): Promise<TuitionCentre> {
    requireCondition(
      snapshot.placeId &&
        snapshot.name &&
        snapshot.address &&
        snapshot.coordinate &&
        snapshot.postalCode &&
        /^\d{6}$/.test(snapshot.postalCode),
      409,
      "PLACE_INCOMPLETE",
      "This listing lacks the location fields needed for a saved reference",
    );
    const [existing] = await this.db.rows<{ centre_id: string }>(
      "SELECT centre_id FROM tuition_centres WHERE place_id=$1",
      [snapshot.placeId],
    );
    if (existing) return this.byId(existing.centre_id);
    const [centre] = await this.db.rows<{ centre_id: string }>(
      "INSERT INTO tuition_centres(place_id,name,address,postal_code,latitude,longitude,levels_offered,subjects_offered,offering_source,is_public,published_at) VALUES($1,$2,$3,$4,$5,$6,'{}','{}','CURATED',true,now()) ON CONFLICT(place_id) DO UPDATE SET place_id=EXCLUDED.place_id RETURNING centre_id",
      [
        snapshot.placeId,
        snapshot.name,
        snapshot.address,
        snapshot.postalCode,
        snapshot.coordinate.latitude,
        snapshot.coordinate.longitude,
      ],
    );
    return this.byId(centre!.centre_id);
  }
  /** Publishes the reviewed snapshot and replaces Sessions on the same transaction. */
  async publish(
    id: string,
    profile: ProfileData,
    owner: string,
    registrationId: string,
  ): Promise<void> {
    await this.db.rows(
      `UPDATE tuition_centres SET place_id=$2,business_identifier=$3,name=$4,address=$5,postal_code=$6,latitude=$7,longitude=$8,contact_email=$9,phone_number=$10,description=$11,opening_hours=$12,region=$13,levels_offered=$14,subjects_offered=$15,fee_per_month=$16,owner_account_id=$17,current_approved_registration_id=$18,offering_source='CENTRE_MANAGED',is_public=true,published_at=COALESCE(published_at,now()),updated_at=now() WHERE centre_id=$1`,
      [
        id,
        profile.placeId ?? null,
        profile.businessIdentifier,
        profile.name,
        profile.address,
        profile.postalCode,
        profile.latitude,
        profile.longitude,
        profile.contactEmail,
        profile.phoneNumber,
        profile.description ?? null,
        JSON.stringify(profile.openingHours ?? null),
        profile.region,
        profile.levelsOffered,
        profile.subjectsOffered,
        profile.feePerMonth,
        owner,
        registrationId,
      ],
    );
    await this.db.rows("DELETE FROM sessions WHERE centre_id=$1", [id]);
    for (const session of profile.sessions)
      await this.db.rows(
        "INSERT INTO sessions(centre_id,day,start_time,end_time,subject,level) VALUES($1,$2,$3,$4,$5,$6)",
        [
          id,
          session.day,
          session.startTime,
          session.endTime,
          session.subject,
          session.level,
        ],
      );
  }
  async duplicate(profile: ProfileData, except: string): Promise<boolean> {
    return (
      (
        await this.db.rows(
          "SELECT centre_id FROM tuition_centres WHERE centre_id<>$1 AND (($2::text IS NOT NULL AND place_id=$2) OR (lower(business_identifier)=lower($3) AND lower(trim(address))=lower(trim($4))))",
          [
            except,
            profile.placeId ?? null,
            profile.businessIdentifier,
            profile.address,
          ],
        )
      ).length > 0
    );
  }
}
