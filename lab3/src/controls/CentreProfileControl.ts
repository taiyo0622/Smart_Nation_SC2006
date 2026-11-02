import { requireCondition } from "../domain/errors.js";
import type { ActorContext } from "../domain/types.js";
import {
  lessonDraftData,
  centreContactEditData,
  hourlyPublicationData,
  type ProfileData,
} from "../domain/validation.js";
import { CentreRepository } from "../repositories/CentreRepository.js";
import type { AccountControl } from "./AccountControl.js";
import type { CentreRegistrationControl } from "./CentreRegistrationControl.js";

/** UC-11. Published contact/offerings edits and reviewed identity proposals stay separate. */
export class CentreProfileControl {
  /**
   * Construct CentreProfileControl with accounts, registration.
   *
   * Retain injected collaborators so use-case orchestration can be tested independently
   * of HTTP and external providers. Construction performs no business write.
   */
  constructor(
    private readonly accounts: AccountControl,
    private readonly registration: CentreRegistrationControl,
  ) {}

  /**
   * Delegate a private profile edit to the registration workflow.
   *
   * Draft preparation applies centre/editor ownership checks and does not publish data
   * or transfer ownership.
   */
  async editDraft(actor: ActorContext, id: string, draft: unknown) {
    return this.registration.prepareDraft(actor, draft, id);
  }

  /** Store a private lesson buffer only for the current approved ACTIVE owner.
   * Lock before checking approval/ownership. Replace just lesson keys, preserving any
   * separate identity proposal in the same JSON draft. This never exposes the centre
   * publicly; even an empty buffer is valid until the owner explicitly publishes. */
  async saveLessonDraft(actor: ActorContext, id: string, input: unknown) {
    return this.accounts.transaction(actor, "TUITION_CENTRE", async (db) => {
      const centres = new CentreRepository(db);
      await centres.lock(id);
      const centre = await centres.byId(id, false);
      requireCondition(
        centre.owner_account_id === actor.account.account_id && centre.approved,
        403,
        "APPROVED_OWNER_REQUIRED",
        "Only the active owner of an approved centre may manage offered lessons",
      );
      const lesson = lessonDraftData.parse(input);
      const [saved] = await db.rows(
        `INSERT INTO centre_drafts(centre_id,editor_account_id,profile_data) VALUES($1,$2,$3)
         ON CONFLICT(centre_id) DO UPDATE SET profile_data=(centre_drafts.profile_data - ARRAY['offerings','sessions','levelsOffered','subjectsOffered','feePerMonth']) || $3::jsonb,updated_at=now()
         WHERE centre_drafts.editor_account_id=$2 RETURNING *`,
        [id, actor.account.account_id, JSON.stringify(lesson)],
      );
      requireCondition(
        saved,
        403,
        "DRAFT_OWNERSHIP",
        "Another account is editing this draft",
      );
      return saved;
    });
  }

  /** Apply the approved owner's editable contact details upon saving. */
  async updateCentreDetails(actor: ActorContext, id: string, input: unknown) {
    this.accounts.authorise(actor.account, "TUITION_CENTRE");
    const profile = centreContactEditData.parse(input);
    return this.accounts.transaction(actor, "TUITION_CENTRE", async (db) => {
      const centres = new CentreRepository(db);
      await centres.lock(id);
      const centre = await centres.byId(id, false);
      requireCondition(
        centre.owner_account_id === actor.account.account_id && centre.approved,
        403,
        "APPROVED_OWNER_REQUIRED",
        "Only the active owner of an approved centre may edit its details",
      );
      await centres.updateOwnerDetails(id, profile);
      return centres.byId(id, false);
    });
  }

  /**
   * Publish offering/contact edits for the current approved owner.
   *
   * Lock the centre in a TUITION_CENTRE transaction and reject changes to reviewed
   * business identity/address/location. Identity changes require a draft and fresh
   * review; valid offering edits replace sessions atomically.
   */
  async updatePublishedProfile(
    actor: ActorContext,
    id: string,
    profile: ProfileData,
  ) {
    return this.accounts.transaction(actor, "TUITION_CENTRE", async (db) => {
      const centres = new CentreRepository(db);
      await centres.lock(id);
      const centre = await centres.byId(id, false);
      requireCondition(
        centre.owner_account_id === actor.account.account_id && centre.approved,
        403,
        "APPROVED_OWNER_REQUIRED",
        "Only the active owner of an approved centre may publish edits",
      );
      // Revalidate here as well as at HTTP entry: direct callers cannot publish
      // incomplete lessons or remove the last complete public lesson.
      profile = hourlyPublicationData.parse(profile);
      const sameIdentity =
        (profile.placeId ?? null) === centre.place_id &&
        profile.businessIdentifier === centre.business_identifier &&
        profile.name === centre.name &&
        profile.address === centre.address &&
        profile.postalCode === centre.postal_code &&
        profile.region === centre.region &&
        profile.latitude === Number(centre.latitude) &&
        profile.longitude === Number(centre.longitude);
      requireCondition(
        sameIdentity,
        409,
        "IDENTITY_REVIEW_REQUIRED",
        "Save identity/address changes to a draft and submit them for a new review",
      );
      await centres.publish(
        id,
        profile,
        actor.account.account_id,
        String(centre.current_approved_registration_id),
      );
      const published = await centres.byId(id);
      // Refresh only the saved lesson buffer so reopening management cannot restore
      // stale prices/times; preserve any unsubmitted identity proposal for UC-10.
      await db.rows(
        `UPDATE centre_drafts SET profile_data=(profile_data - ARRAY['offerings','sessions','levelsOffered','subjectsOffered','feePerMonth']) || $3::jsonb,updated_at=now() WHERE centre_id=$1 AND editor_account_id=$2`,
        [
          id,
          actor.account.account_id,
          JSON.stringify({
            offerings: profile.offerings ?? [],
            sessions: published.sessions.map((s) => ({
              sessionId: s.session_id,
              day: s.day,
              startTime: s.start_time.slice(0, 5),
              endTime: s.end_time.slice(0, 5),
              subject: s.subject,
              level: s.level,
              ...(s.tutoring_type ? { tutoringType: s.tutoring_type } : {}),
            })),
            levelsOffered: profile.levelsOffered,
            subjectsOffered: profile.subjectsOffered,
          }),
        ],
      );
      return published;
    });
  }
}
