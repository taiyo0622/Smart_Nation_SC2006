import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { ChildProfileControl } from "../controls/ChildProfileControl.js";
import { childData } from "../domain/validation.js";
import { HttpController } from "./HttpController.js";

/** ChildProfileView → ChildProfileControl (UC-05). */
export class ChildProfileController extends HttpController {
  constructor(
    accounts: AccountControl,
    private readonly children: ChildProfileControl,
  ) {
    super(accounts);
  }
  register(): Router {
    const router = Router();
    router.get(
      "/",
      this.protectedAction(
        async (actor) => this.children.listChildren(actor),
        "PARENT",
      ),
    );
    router.post(
      "/",
      this.protectedAction(async (actor, req, res) => {
        res.status(201);
        return this.children.createChild(actor, childData.parse(req.body));
      }, "PARENT"),
    );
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
