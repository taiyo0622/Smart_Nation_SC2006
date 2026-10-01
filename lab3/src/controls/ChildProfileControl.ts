import { requireCondition } from "../domain/errors.js";
import type { ActorContext } from "../domain/types.js";
import type { ChildData } from "../domain/validation.js";
import { AccountRepository } from "../repositories/AccountRepository.js";
import { ParentRepository } from "../repositories/ParentRepository.js";
import type { AccountControl } from "./AccountControl.js";

/** UC-05. Owns academic CRUD and confirmed composition deletion. */
export class ChildProfileControl {
  /**
   * Construct ChildProfileControl with accounts, parents.
   *
   * Retain injected collaborators so use-case orchestration can be tested independently
   * of HTTP and external providers. Construction performs no business write.
   */
  constructor(
    private readonly accounts: AccountControl,
    private readonly parents: ParentRepository,
  ) {}

  /**
   * List only the authenticated Parent’s child profiles.
   *
   * Resolve ownership from the actor rather than request data; centre and admin actors
   * cannot use this parent operation.
   */
  async listChildren(actor: ActorContext) {
    return this.parents.children(await this.accounts.parentId(actor));
  }

  /**
   * Create a validated child within the Parent aggregate.
   *
   * Recheck the actor in a PARENT transaction and derive the parent ID on that same
   * connection. The boundary validates academic inputs; the repository persists them.
   */
  async createChild(actor: ActorContext, data: ChildData) {
    return this.accounts.transaction(actor, "PARENT", async (db) =>
      new ParentRepository(db).saveChild(
        await new AccountRepository(db).parentId(actor.account.account_id),
        data,
      ),
    );
  }

  /**
   * Update an owned child without breaking its saved preferences.
   *
   * Lock the owned child and reject subject removal while that subject is used by
   * preferences. Keep the ownership predicate on the eventual update, even after the
   * earlier lookup.
   */
  async updateChild(actor: ActorContext, id: string, data: ChildData) {
    return this.accounts.transaction(actor, "PARENT", async (db) => {
      const parents = new ParentRepository(db);
      const parentId = await new AccountRepository(db).parentId(
        actor.account.account_id,
      );
      await parents.child(parentId, id, true);
      const [preferences] = await db.rows<{ subject: string }>(
        "SELECT subject FROM search_preferences WHERE child_id=$1",
        [id],
      );
      requireCondition(
        !preferences ||
          data.subjects.includes(
            preferences.subject as ChildData["subjects"][number],
          ),
        409,
        "PREFERENCE_SUBJECT_CONFLICT",
        "Change the saved preference subject before removing it from this child",
      );
      return parents.saveChild(parentId, data, id);
    });
  }

  /**
   * Delete an owned child only after explicit confirmation.
   *
   * Recheck Parent access and lock the owned row. PostgreSQL composition relationships
   * remove dependent child data; unrelated children and the parent’s shortlist are not
   * deleted.
   */
  async deleteChild(actor: ActorContext, id: string, confirmed: boolean) {
    requireCondition(
      confirmed,
      400,
      "CONFIRMATION_REQUIRED",
      "Confirm deletion of this child profile",
    );
    return this.accounts.transaction(actor, "PARENT", async (db) => {
      const parentId = await new AccountRepository(db).parentId(
        actor.account.account_id,
      );
      await new ParentRepository(db).child(parentId, id, true);
      await db.rows(
        "DELETE FROM child_profiles WHERE child_id=$1 AND parent_id=$2",
        [id, parentId],
      );
    });
  }
}
