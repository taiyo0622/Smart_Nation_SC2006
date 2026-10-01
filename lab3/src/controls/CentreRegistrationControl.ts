import { requireCondition } from "../domain/errors.js";
import type { ActorContext, Row } from "../domain/types.js";
import {
  draftData,
  profileData,
  type ProfileData,
} from "../domain/validation.js";
import { AccountRepository } from "../repositories/AccountRepository.js";
import { CentreRepository } from "../repositories/CentreRepository.js";
import type { Database } from "../repositories/Database.js";
import type { AccountControl } from "./AccountControl.js";
import type { DiscoveryControl } from "./DiscoveryControl.js";

interface Registration extends Row {
  registration_id: string;
  centre_id: string;
  applicant_account_id: string;
  initiated_by_account_id: string;
  status: string;
  version: number;
  submitted_profile: unknown;
  application_type: string;
  expected_owner_account_id: string | null;
}
/** UC-10/16. Private editing, immutable submissions and atomic review/publication. */
export class CentreRegistrationControl {
  constructor(
    private readonly accounts: AccountControl,
    private readonly db: Database,
    private readonly discovery: DiscoveryControl,
  ) {}
  async workspace(actor: ActorContext) {
    this.accounts.authorise(actor.account, "TUITION_CENTRE");
    const centres = await this.db.rows(
      "SELECT c.*,c.levels_offered::text[] AS levels_offered,c.subjects_offered::text[] AS subjects_offered,d.profile_data,d.updated_at AS draft_updated_at FROM tuition_centres c LEFT JOIN centre_drafts d ON d.centre_id=c.centre_id WHERE c.owner_account_id=$1 OR d.editor_account_id=$1 ORDER BY c.centre_id",
      [actor.account.account_id],
    );
    const registrations = await this.db.rows(
      "SELECT * FROM centre_registrations WHERE applicant_account_id=$1 ORDER BY submitted_at DESC",
      [actor.account.account_id],
    );
    return { centres, registrations };
  }
  /** A draft editor is independent of published ownership; claiming never changes ownership. */
  async prepareDraft(
    actor: ActorContext,
    profile: unknown,
    centreId?: string,
    placeId?: string,
  ) {
    const validated = draftData.parse(profile);
    this.accounts.authorise(actor.account, "TUITION_CENTRE");
    const snapshot = placeId
      ? await this.discovery.loadPlaceDetails(placeId)
      : null;
    return this.accounts.transaction(actor, "TUITION_CENTRE", async (db) => {
      let id = centreId;
      if (!id && snapshot)
        id = (await new CentreRepository(db).importPlace(snapshot)).centre_id;
      if (!id) {
        const [centre] = await db.rows<{ centre_id: string }>(
          "INSERT INTO tuition_centres(offering_source,levels_offered,subjects_offered) VALUES('CENTRE_MANAGED','{}','{}') RETURNING centre_id",
        );
        id = centre!.centre_id;
      }
      const centres = new CentreRepository(db);
      await centres.lock(id);
      const centre = await centres.byId(id, false);
      requireCondition(
        !centre.owner_account_id ||
          centre.owner_account_id === actor.account.account_id,
        403,
        "CENTRE_OWNERSHIP",
        "Another account owns this centre",
      );
      const [draft] = await db.rows<{ editor_account_id: string }>(
        "SELECT editor_account_id FROM centre_drafts WHERE centre_id=$1 FOR UPDATE",
        [id],
      );
      requireCondition(
        !draft || draft.editor_account_id === actor.account.account_id,
        403,
        "DRAFT_OWNERSHIP",
        "Another account is editing this draft",
      );
      const [saved] = await db.rows(
        "INSERT INTO centre_drafts(centre_id,editor_account_id,profile_data) VALUES($1,$2,$3) ON CONFLICT(centre_id) DO UPDATE SET profile_data=$3,updated_at=now() RETURNING *",
        [id, actor.account.account_id, JSON.stringify(validated)],
      );
      return saved;
    });
  }
  async submitRegistration(
    actor: ActorContext,
    centreId: string,
    details: { representativeName: string; authorityEvidence: string },
  ) {
    return this.accounts.transaction(actor, "TUITION_CENTRE", async (db) => {
      const centres = new CentreRepository(db);
      await centres.lock(centreId);
      const centre = await centres.byId(centreId, false);
      requireCondition(
        !centre.owner_account_id ||
          centre.owner_account_id === actor.account.account_id,
        403,
        "CENTRE_OWNERSHIP",
        "Another account owns this centre",
      );
      const [draft] = await db.rows<{ profile_data: unknown }>(
        "SELECT profile_data FROM centre_drafts WHERE centre_id=$1 AND editor_account_id=$2 FOR UPDATE",
        [centreId, actor.account.account_id],
      );
      requireCondition(
        draft,
        404,
        "DRAFT_NOT_FOUND",
        "Save your private draft first",
      );
      const profile = profileData.parse(draft.profile_data);
      const type = centre.owner_account_id
        ? "IDENTITY_CHANGE"
        : centre.is_public
          ? "CLAIM"
          : "NEW_CENTRE";
      requireCondition(
        type !== "CLAIM" ||
          !centre.place_id ||
          profile.placeId === centre.place_id,
        400,
        "CLAIM_PLACE_MISMATCH",
        "A claim must retain the existing listing's provider place identifier",
      );
      return this.createSnapshot(
        db,
        actor,
        centreId,
        actor.account.account_id,
        type,
        profile,
        details,
        centre.owner_account_id,
      );
    });
  }
  private async createSnapshot(
    db: Database,
    actor: ActorContext,
    centreId: string,
    applicant: string,
    type: string,
    profile: ProfileData,
    details: { representativeName: string; authorityEvidence: string },
    expectedOwner: string | null,
  ) {
    await db.rows("SELECT pg_advisory_xact_lock(hashtext($1))", [
      `business:${profile.businessIdentifier.toLowerCase()}:${profile.address.toLowerCase().trim()}`,
    ]);
    requireCondition(
      !(await new CentreRepository(db).duplicate(profile, centreId)),
      409,
      "DUPLICATE_CENTRE",
      "Claim the existing listing instead of duplicating it",
    );
    const pending = await db.rows(
      "SELECT registration_id FROM centre_registrations WHERE status='PENDING' AND (centre_id=$1 OR (lower(submitted_profile->>'businessIdentifier')=lower($2) AND lower(trim(submitted_profile->>'address'))=lower(trim($3))) OR ($4::text IS NOT NULL AND submitted_profile->>'placeId'=$4))",
      [
        centreId,
        profile.businessIdentifier,
        profile.address,
        profile.placeId ?? null,
      ],
    );
    requireCondition(
      !pending.length,
      409,
      "REGISTRATION_PENDING",
      "A conflicting application is already awaiting review",
    );
    const [previous] = await db.rows<{
      registration_id: string;
      version: number;
    }>(
      "SELECT registration_id,version FROM centre_registrations WHERE centre_id=$1 ORDER BY version DESC,submitted_at DESC LIMIT 1",
      [centreId],
    );
    const [registration] = await db.rows<Registration>(
      `INSERT INTO centre_registrations(centre_id,applicant_account_id,application_type,initiated_by_account_id,submitted_profile,representative_name,authority_evidence,previous_registration_id,version,expected_owner_account_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [
        centreId,
        applicant,
        type,
        actor.account.account_id,
        JSON.stringify(profile),
        details.representativeName,
        details.authorityEvidence,
        previous?.registration_id ?? null,
        (previous?.version ?? 0) + 1,
        expectedOwner,
      ],
    );
    return registration!;
  }
  async initiateOwnershipTransfer(
    actor: ActorContext,
    centreId: string,
    applicantId: string,
    profile: ProfileData,
    details: { representativeName: string; authorityEvidence: string },
    confirmed: boolean,
  ) {
    requireCondition(
      confirmed,
      400,
      "CONFIRMATION_REQUIRED",
      "Confirm the ownership-transfer proposal",
    );
    return this.accounts.transaction(actor, "SYSTEM_ADMIN", async (db) => {
      const centres = new CentreRepository(db);
      await centres.lock(centreId);
      const centre = await centres.byId(centreId, false);
      const applicant = await new AccountRepository(db).byId(applicantId, true);
      requireCondition(
        applicant &&
          applicant.role === "TUITION_CENTRE" &&
          applicant.status === "ACTIVE",
        409,
        "INVALID_APPLICANT",
        "The new owner must be an active tuition-centre account",
      );
      requireCondition(
        centre.owner_account_id && centre.owner_account_id !== applicantId,
        409,
        "INVALID_TRANSFER",
        "Select a centre with a different current owner",
      );
      return this.createSnapshot(
        db,
        actor,
        centreId,
        applicantId,
        "OWNERSHIP_TRANSFER",
        profile,
        details,
        centre.owner_account_id,
      );
    });
  }
  async reviewQueue(actor: ActorContext, limit: number, offset: number) {
    this.accounts.authorise(actor.account, "SYSTEM_ADMIN");
    return this.db.rows(
      "SELECT * FROM centre_registrations WHERE status='PENDING' ORDER BY submitted_at,registration_id LIMIT $1 OFFSET $2",
      [limit, offset],
    );
  }
  async registration(actor: ActorContext, id: string) {
    this.accounts.authorise(actor.account);
    const [registration] = await this.db.rows<Registration>(
      "SELECT * FROM centre_registrations WHERE registration_id=$1 AND ($2='SYSTEM_ADMIN' OR applicant_account_id=$3)",
      [id, actor.account.role, actor.account.account_id],
    );
    requireCondition(
      registration,
      404,
      "REGISTRATION_NOT_FOUND",
      "Registration not found",
    );
    const history = await this.db.rows(
      "SELECT * FROM centre_registrations WHERE centre_id=$1 AND ($2='SYSTEM_ADMIN' OR applicant_account_id=$3) ORDER BY version DESC",
      [registration.centre_id, actor.account.role, actor.account.account_id],
    );
    return { registration, history };
  }
  /** Version, status, owner, publication and audit are rechecked and committed as one unit. */
  async reviewRegistration(
    actor: ActorContext,
    id: string,
    data: { decision: "APPROVED" | "DENIED"; reason: string; version: number },
  ) {
    return this.accounts.transaction(actor, "SYSTEM_ADMIN", async (db) => {
      const [registration] = await db.rows<Registration>(
        "SELECT * FROM centre_registrations WHERE registration_id=$1 FOR UPDATE",
        [id],
      );
      requireCondition(
        registration,
        404,
        "REGISTRATION_NOT_FOUND",
        "Registration not found",
      );
      requireCondition(
        registration.status === "PENDING" &&
          registration.version === data.version,
        409,
        "STALE_REVIEW",
        "The application version or decision has changed",
      );
      const centres = new CentreRepository(db);
      await centres.lock(registration.centre_id);
      const centre = await centres.byId(registration.centre_id, false);
      const applicant = await new AccountRepository(db).byId(
        registration.applicant_account_id,
        true,
      );
      requireCondition(
        applicant &&
          applicant.status === "ACTIVE" &&
          applicant.role === "TUITION_CENTRE",
        409,
        "APPLICANT_INACTIVE",
        "The applicant is no longer an active tuition-centre account",
      );
      requireCondition(
        centre.owner_account_id === registration.expected_owner_account_id,
        409,
        "OWNERSHIP_CHANGED",
        "Centre ownership changed since submission",
      );
      const profile = profileData.parse(registration.submitted_profile);
      if (data.decision === "APPROVED") {
        await db.rows("SELECT pg_advisory_xact_lock(hashtext($1))", [
          `business:${profile.businessIdentifier.toLowerCase()}:${profile.address.toLowerCase().trim()}`,
        ]);
        requireCondition(
          !(await centres.duplicate(profile, registration.centre_id)),
          409,
          "DUPLICATE_CENTRE",
          "This business already has another listing",
        );
      }
      const [updated] = await db.rows(
        "UPDATE centre_registrations SET status=$2,decided_by_account_id=$3,decided_at=now(),decision_reason=$4 WHERE registration_id=$1 RETURNING *",
        [id, data.decision, actor.account.account_id, data.reason],
      );
      if (data.decision === "APPROVED")
        await centres.publish(
          registration.centre_id,
          profile,
          registration.applicant_account_id,
          id,
        );
      const accounts = new AccountRepository(db);
      await accounts.audit(
        actor.account.account_id,
        "REGISTRATION",
        id,
        data.decision === "APPROVED"
          ? "REGISTRATION_APPROVED"
          : "REGISTRATION_DENIED",
        {
          centreId: registration.centre_id,
          applicantId: registration.applicant_account_id,
          version: registration.version,
        },
        data.reason,
      );
      if (
        data.decision === "APPROVED" &&
        registration.application_type === "OWNERSHIP_TRANSFER"
      ) {
        await accounts.audit(
          actor.account.account_id,
          "CENTRE",
          registration.centre_id,
          "OWNERSHIP_TRANSFERRED",
          {
            from: centre.owner_account_id,
            to: registration.applicant_account_id,
          },
          data.reason,
        );
        await db.rows("DELETE FROM centre_drafts WHERE centre_id=$1", [
          registration.centre_id,
        ]);
      }
      return updated;
    });
  }
}
