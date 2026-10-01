import { requireCondition } from "../domain/errors.js";
import type {
  ActorContext,
  Mode,
  Priority,
  SearchContext,
} from "../domain/types.js";
import type { PreferenceData } from "../domain/validation.js";
import { AccountRepository } from "../repositories/AccountRepository.js";
import { ParentRepository } from "../repositories/ParentRepository.js";
import type { AccountControl } from "./AccountControl.js";

/** UC-06. Persists one validated preference aggregate, including its availability collection. */
export class PreferenceControl {
  constructor(
    private readonly accounts: AccountControl,
    private readonly parents: ParentRepository,
  ) {}
  async context(actor: ActorContext, childId: string): Promise<SearchContext> {
    const child = await this.parents.child(
      await this.accounts.parentId(actor),
      childId,
    );
    const preferences = await this.parents.preferences(childId);
    requireCondition(
      preferences.slots.length && child.subjects.includes(preferences.subject),
      409,
      "PREFERENCES_INVALID",
      "Update preferences for this child",
    );
    return { child, preferences };
  }
  async savePreferences(
    actor: ActorContext,
    childId: string,
    data: PreferenceData,
  ) {
    return this.accounts.transaction(actor, "PARENT", async (db) => {
      const parents = new ParentRepository(db);
      const child = await parents.child(
        await new AccountRepository(db).parentId(actor.account.account_id),
        childId,
        true,
      );
      requireCondition(
        child.subjects.includes(data.subject),
        400,
        "SUBJECT_NOT_SELECTED",
        "Preference subject must belong to the child profile",
      );
      return parents.savePreferences(childId, data);
    });
  }
  async setPriorities(
    actor: ActorContext,
    childId: string,
    ranking: Priority[],
  ) {
    return this.accounts.transaction(actor, "PARENT", async (db) => {
      const parents = new ParentRepository(db);
      await parents.child(
        await new AccountRepository(db).parentId(actor.account.account_id),
        childId,
        true,
      );
      const preferences = await parents.preferences(childId);
      requireCondition(
        preferences.origin_address || !ranking.includes("TRAVEL_TIME"),
        400,
        "ORIGIN_REQUIRED",
        "Travel ranking requires an origin",
      );
      await db.rows(
        "UPDATE search_preferences SET ranking_priorities=$2,updated_at=now() WHERE child_id=$1",
        [childId, ranking],
      );
      return { rankingPriorities: ranking, reclassify: false };
    });
  }
  async setPrimaryMode(
    actor: ActorContext,
    childId: string,
    mode: Mode,
    confirmed: boolean,
  ) {
    requireCondition(
      confirmed,
      400,
      "CONFIRMATION_REQUIRED",
      "Confirm the new primary mode",
    );
    return this.accounts.transaction(actor, "PARENT", async (db) => {
      const parents = new ParentRepository(db);
      await parents.child(
        await new AccountRepository(db).parentId(actor.account.account_id),
        childId,
        true,
      );
      const preferences = await parents.preferences(childId);
      requireCondition(
        preferences.origin_address,
        409,
        "ORIGIN_REQUIRED",
        "Add an origin first",
      );
      requireCondition(
        preferences.comparison_modes.includes(mode),
        400,
        "MODE_NOT_COMPARED",
        "Choose a mode from the saved comparison set",
      );
      await db.rows(
        "UPDATE search_preferences SET primary_transport_mode=$2,updated_at=now() WHERE child_id=$1",
        [childId, mode],
      );
      return parents.preferences(childId);
    });
  }
  /** SRS 19.5: removing an origin also removes travel ranking, retaining other priorities. */
  async removeOrigin(actor: ActorContext, childId: string) {
    return this.accounts.transaction(actor, "PARENT", async (db) => {
      const parents = new ParentRepository(db);
      await parents.child(
        await new AccountRepository(db).parentId(actor.account.account_id),
        childId,
        true,
      );
      const current = await parents.preferences(childId);
      const ranking = current.ranking_priorities.filter(
        (priority) => priority !== "TRAVEL_TIME",
      );
      await db.rows(
        "UPDATE search_preferences SET origin_address=NULL,origin_latitude=NULL,origin_longitude=NULL,buffer_minutes=NULL,max_travel_minutes=NULL,ranking_priorities=$2,updated_at=now() WHERE child_id=$1",
        [childId, ranking.length ? ranking : ["MONTHLY_FEE"]],
      );
      return parents.preferences(childId);
    });
  }
}
