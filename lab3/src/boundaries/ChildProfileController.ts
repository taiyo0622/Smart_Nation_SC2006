import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { ChildProfileControl } from "../controls/ChildProfileControl.js";
import { childData } from "../domain/validation.js";
import { HttpController } from "./HttpController.js";

/** ChildProfileView → ChildProfileControl (UC-05). */
export class ChildProfileController extends HttpController {
  /**
   * Construct ChildProfileController with accounts, children.
   *
   * Retain injected controls/gateways; request handlers below perform HTTP validation
   * and delegate business rules. Construction itself does not authenticate a user or
   * grant access.
   */
  constructor(
    accounts: AccountControl,
    private readonly children: ChildProfileControl,
  ) {
    super(accounts);
  }

  /**
   * Mount the ChildProfile HTTP operations.
   *
   * Each handler validates route/query/body data, applies its declared stakeholder
   * guard and delegates to the named control. Controls recheck ownership and
   * transactional state; errors are translated by the application-wide handler.
   */
  register(): Router {
    const router = Router();
    // GET / — Stakeholders: PARENT. Token/role checks run before input parsing.
    router.get(
      "/",
      this.protectedAction(
        async (actor) => this.children.listChildren(actor),
        "PARENT",
      ),
    );
    // POST / — Stakeholders: PARENT. Token/role checks run before input parsing.
    router.post(
      "/",
      this.protectedAction(async (actor, req, res) => {
        res.status(201);
        return this.children.createChild(actor, childData.parse(req.body));
      }, "PARENT"),
    );
    // PUT /:id — Stakeholders: PARENT. Token/role checks run before input parsing.
    router.put(
      "/:id",
      this.protectedAction(
        async (actor, req) =>
          this.children.updateChild(
            actor,
            this.id(req),
            childData.parse(req.body),
          ),
        "PARENT",
      ),
    );
    // DELETE /:id — Stakeholders: PARENT. Token/role checks run before input parsing.
    router.delete(
      "/:id",
      this.protectedAction(async (actor, req) => {
        const data = z
          .strictObject({ confirmed: z.literal(true) })
          .parse(req.body);
        await this.children.deleteChild(actor, this.id(req), data.confirmed);
      }, "PARENT"),
    );
    return router;
  }
}
