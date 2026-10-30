import { requireCondition } from "../domain/errors.js";
import type {
  ActorContext,
  Mode,
  Priority,
  SearchContext,
} from "../domain/types.js";
import {
  travelDepartureMissing,
  TRAVEL_NEEDS_DEPARTURE,
  type PreferenceData,
} from "../domain/validation.js";
import { AccountRepository } from "../repositories/AccountRepository.js";
import { ParentRepository } from "../repositories/ParentRepository.js";
import type { AccountControl } from "./AccountControl.js";

/** UC-06. Persists one validated preference aggregate, including its availability collection. */
export class PreferenceControl {
  /**
   * Construct PreferenceControl with accounts, parents.
   *
   * Retain injected collaborators so use-case orchestration can be tested independently
   * of HTTP and external providers. Construction performs no business write.
   */
  constructor(
    private readonly accounts: AccountControl,
    private readonly parents: ParentRepository,
  ) {}

  /** Load an owned aggregate for editing, including values needing correction. */
  async loadPreferences(actor: ActorContext, childId: string) {
    await this.parents.child(await this.accounts.parentId(actor), childId);
    return this.parents.preferences(childId);
  }

  /**
   * Build a consistent matching context for one owned child.
   *
   * Load the child through the actor-derived parent ID, then load preferences. Require
   * a preference subject still present on the child before
   * matching/ranking consumes this context.
   */
  async context(actor: ActorContext, childId: string): Promise<SearchContext> {
    const child = await this.parents.child(
      await this.accounts.parentId(actor),
      childId,
    );
    const preferences = await this.parents.preferences(childId);
    requireCondition(
      child.subjects.includes(preferences.subject),
      409,
      "PREFERENCES_INVALID",
      "Update preferences for this child",
    );
    // Older saved aggregates may predate the origin/departure rule; ask for repair.
    requireCondition(
      !travelDepartureMissing(preferences),
      409,
      "PREFERENCES_INVALID",
      TRAVEL_NEEDS_DEPARTURE,
    );
    return { child, preferences };
  }

  /**
   * Replace the owned child’s validated search preferences.
   *
   * Within a Parent transaction, lock the child, verify that the subject belongs to the
   * profile and delegate aggregate persistence. Availability slots are replaced
   * atomically with the preference row.
   */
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

  /**
   * Change presentation ranking without reclassifying matches.
   *
   * Lock the owned child and require an origin for TRAVEL_TIME. Persist the ordered
   * priority list and signal that eligibility verdicts must be preserved.
   */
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

  /**
   * Change the transport mode used by primary matching.
   *
   * Require explicit confirmation, owned-child access, an origin and membership in the
   * saved comparison modes. Return updated preferences so the boundary can recompute
   * matches.
   */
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

  /**
   * Remove saved origin data and dependent travel-ranking priorities.
   *
   * Lock the owned child and retain non-travel priorities. Clear origin coordinates and
   * travel limits together; the boundary reruns matching without origin-based
   * eligibility.
   */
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
