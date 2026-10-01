import { requireCondition } from "../domain/errors.js";
import type { ActorContext } from "../domain/types.js";
import type { ProfileData } from "../domain/validation.js";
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
      const sameIdentity =
        (profile.placeId ?? null) === centre.place_id &&
        profile.businessIdentifier === centre.business_identifier &&
        profile.name === centre.name &&
        profile.address === centre.address &&
        profile.postalCode === centre.postal_code &&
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
      return centres.byId(id);
    });
  }
}
