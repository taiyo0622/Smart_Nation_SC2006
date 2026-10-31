import { requireCondition } from "../domain/errors.js";
import type {
  PlacesSnapshot,
  TuitionCentre,
  Session,
} from "../domain/types.js";
import type {
  CentreIdentityData,
  CentreContactEditData,
  ProfileData,
} from "../domain/validation.js";
import type { Database } from "./Database.js";

/** Explicit public projection prevents accidental disclosure of evidence or private drafts. */
export class CentreRepository {
  /**
   * Construct CentreRepository with db.
   *
   * Retain the database unit of work. A transaction-scoped repository must keep using
   * that same connection; policy checks and transaction ownership remain with the
   * caller.
   */
  constructor(public readonly db: Database) {}
  private select = `SELECT c.*,c.levels_offered::text[] AS levels_offered,c.subjects_offered::text[] AS subjects_offered, (r.status='APPROVED' AND r.applicant_account_id=c.owner_account_id AND r.centre_id=c.centre_id AND a.status='ACTIVE' AND a.role='TUITION_CENTRE') IS TRUE AS approved,
    COALESCE((SELECT jsonb_agg(s ORDER BY s.day,s.start_time,s.session_id) FROM sessions s WHERE s.centre_id=c.centre_id AND s.is_active),'[]'::jsonb) AS sessions
    FROM tuition_centres c LEFT JOIN accounts a ON a.account_id=c.owner_account_id LEFT JOIN centre_registrations r ON r.registration_id=c.current_approved_registration_id`;
  /**
   * List only published centre projections.
   *
   * The shared SELECT derives live approval from registration and active centre-owner
   * state and collects sessions. A historical approval alone does not grant current
   * approval.
   */
  async publicCentres(): Promise<TuitionCentre[]> {
    return this.db.rows<TuitionCentre>(
      `${this.select} WHERE c.is_public ORDER BY c.centre_id`,
    );
  }

  /** Read published map candidates without collecting lesson/session rows. */
  async publicMapCentres(): Promise<TuitionCentre[]> {
    return this.db.rows<TuitionCentre>(
      `SELECT c.*,c.levels_offered::text[] AS levels_offered,c.subjects_offered::text[] AS subjects_offered,
      '[]'::jsonb AS sessions FROM tuition_centres c WHERE c.is_public ORDER BY c.centre_id`,
    );
  }

  /**
   * Load a centre with public-only access by default.
   *
   * Internal workflows explicitly opt out of the public filter before applying their
   * own ownership rules. Missing or inaccessible public records return the same
   * not-found error.
   */
  async byId(id: string, publicOnly = true): Promise<TuitionCentre> {
    const [centre] = await this.db.rows<TuitionCentre>(
      `${this.select} WHERE c.centre_id=$1${publicOnly ? " AND c.is_public" : ""}`,
      [id],
    );
    requireCondition(centre, 404, "CENTRE_NOT_FOUND", "Centre not found");
    return centre;
  }

  /**
   * Lock the centre row before an ownership or publication write.
   *
   * Require existence and use FOR UPDATE on the supplied transaction connection.
   * Controls coordinate account/registration locks around this primitive.
   */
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

  /**
   * Persist a stable reference after an explicit save or claim action.
   *
   * Require essential listing/location fields and deduplicate by provider ID. Store no
   * rating, reviews or invented academic data; return the resulting public centre
   * projection.
   */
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

  /**
   * Publish reviewed fields with stable Session IDs and retire omitted lessons.
   *
   * Update ownership, approved-registration linkage and offering data, then replace
   * active Sessions on the same connection; retain retired references. The caller must hold locks and provide the
   * transaction; an error must roll back both steps.
   */
  async publish(
    id: string,
    profile: ProfileData,
    owner: string,
    registrationId: string,
  ): Promise<void> {
    await this.db.rows(
      `UPDATE tuition_centres SET place_id=$2,business_identifier=$3,name=$4,address=$5,postal_code=$6,latitude=$7,longitude=$8,contact_email=$9,phone_number=$10,description=$11,opening_hours=$12,region=$13,levels_offered=$14,subjects_offered=$15,fee_per_month=$16,owner_account_id=$17,current_approved_registration_id=$18,offerings=$19,offering_source='CENTRE_MANAGED',is_public=true,published_at=COALESCE(published_at,now()),updated_at=now() WHERE centre_id=$1`,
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
        profile.offerings ? null : (profile.feePerMonth ?? null),
        owner,
        registrationId,
        JSON.stringify(profile.offerings ?? []),
      ],
    );
    const existing = await this.db.rows<Session>(
      "SELECT * FROM sessions WHERE centre_id=$1 ORDER BY is_active DESC,session_id FOR UPDATE",
      [id],
    );
    const key = (s: {
      day: string;
      subject: string;
      level: string;
      start: string;
      end: string;
      format?: string | null | undefined;
    }) =>
      JSON.stringify([
        s.day,
        s.subject,
        s.level,
        s.start.slice(0, 5),
        s.end.slice(0, 5),
        s.format ?? null,
      ]);
    const used = new Set<string>();
    for (const input of profile.sessions) {
      if (input.sessionId)
        requireCondition(
          existing.some((s) => s.session_id === input.sessionId) &&
            !used.has(input.sessionId),
          409,
          "SESSION_OWNERSHIP",
          "Lesson identity is invalid, repeated or belongs to another centre",
        );
      if (input.sessionId) used.add(input.sessionId);
    }
    const reserved = new Set(used);
    used.clear();
    // Release active natural keys first so two explicit lesson edits can swap slots.
    await this.db.rows(
      "UPDATE sessions SET is_active=false WHERE centre_id=$1",
      [id],
    );
    for (const input of profile.sessions) {
      const current = input.sessionId
        ? existing.find((s) => s.session_id === input.sessionId)
        : existing.find(
            (s) =>
              !used.has(s.session_id) &&
              !reserved.has(s.session_id) &&
              key({
                ...s,
                start: s.start_time,
                end: s.end_time,
                format: s.tutoring_type,
              }) ===
                key({
                  ...input,
                  start: input.startTime,
                  end: input.endTime,
                  format: input.tutoringType,
                }),
          );
      const values = [
        id,
        input.day,
        input.startTime,
        input.endTime,
        input.subject,
        input.level,
        input.tutoringType ?? null,
      ];
      if (current) {
        requireCondition(
          !used.has(current.session_id),
          409,
          "SESSION_OWNERSHIP",
          "Lesson identity is repeated",
        );
        used.add(current.session_id);
        await this.db.rows(
          "UPDATE sessions SET day=$2,start_time=$3,end_time=$4,subject=$5,level=$6,tutoring_type=$7,is_active=true WHERE centre_id=$1 AND session_id=$8",
          [...values, current.session_id],
        );
      } else
        await this.db.rows(
          "INSERT INTO sessions(centre_id,day,start_time,end_time,subject,level,tutoring_type) VALUES($1,$2,$3,$4,$5,$6,$7)",
          values,
        );
    }
  }

  /** Apply reviewed identity/ownership without touching lessons or visibility.
   * New empty centres remain private. Existing imported/public listings and lesson
   * data survive claims, transfers and identity-change approval. The review control
   * holds the centre lock and commits this with decision and audit in one transaction. */
  async approveIdentity(
    id: string,
    identity: CentreIdentityData,
    owner: string,
    registrationId: string,
  ): Promise<void> {
    await this.db.rows(
      `UPDATE tuition_centres SET place_id=$2,business_identifier=$3,name=$4,address=$5,postal_code=$6,latitude=$7,longitude=$8,contact_email=$9,phone_number=$10,description=$11,opening_hours=$12,region=$13,owner_account_id=$14,current_approved_registration_id=$15,updated_at=now() WHERE centre_id=$1`,
      [
        id,
        identity.placeId ?? null,
        identity.businessIdentifier,
        identity.name,
        identity.address,
        identity.postalCode,
        identity.latitude,
        identity.longitude,
        identity.contactEmail,
        identity.phoneNumber,
        identity.description ?? null,
        JSON.stringify(identity.openingHours ?? null),
        identity.region,
        owner,
        registrationId,
      ],
    );
  }

  /** Update contact details only; preserve identity, location, lessons and visibility.
   * The caller holds the centre row lock. */
  async updateOwnerDetails(
    id: string,
    profile: CentreContactEditData,
  ): Promise<void> {
    await this.db.rows(
      `UPDATE tuition_centres SET contact_email=$2,phone_number=$3,description=$4,opening_hours=$5,updated_at=now() WHERE centre_id=$1`,
      [
        id,
        profile.contactEmail,
        profile.phoneNumber,
        profile.description ?? null,
        JSON.stringify(profile.openingHours ?? null),
      ],
    );
  }

  /**
   * Detect conflicting published business or provider identities.
   *
   * Exclude the centre being edited and compare place ID or normalized business/address
   * pairs. Controls use advisory locking to make the check safe against competing
   * submissions.
   */
  async duplicate(
    profile: CentreIdentityData,
    except: string,
  ): Promise<boolean> {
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
