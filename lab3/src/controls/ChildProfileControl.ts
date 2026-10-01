import { requireCondition } from "../domain/errors.js";
import type { ActorContext } from "../domain/types.js";
import type { ChildData } from "../domain/validation.js";
import { AccountRepository } from "../repositories/AccountRepository.js";
import { ParentRepository } from "../repositories/ParentRepository.js";
import type { AccountControl } from "./AccountControl.js";

/** UC-05. Owns academic CRUD and confirmed composition deletion. */
export class ChildProfileControl {
  constructor(
    private readonly accounts: AccountControl,
    private readonly parents: ParentRepository,
  ) {}
  async listChildren(actor: ActorContext) {
    return this.parents.children(await this.accounts.parentId(actor));
  }
  async createChild(actor: ActorContext, data: ChildData) {
    return this.accounts.transaction(actor, "PARENT", async (db) =>
      new ParentRepository(db).saveChild(
        await new AccountRepository(db).parentId(actor.account.account_id),
        data,
      ),
    );
  }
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
