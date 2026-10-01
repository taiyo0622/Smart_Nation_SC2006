import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { CentreRegistrationControl } from "../controls/CentreRegistrationControl.js";
import { decisionData } from "../domain/validation.js";
import { HttpController } from "./HttpController.js";

/** RegistrationReviewView → CentreRegistrationControl (UC-16). */
export class RegistrationReviewController extends HttpController {
  constructor(
    accounts: AccountControl,
    private readonly registrations: CentreRegistrationControl,
  ) {
    super(accounts);
  }
  register(): Router {
    const router = Router();
    router.get(
      "/",
      this.protectedAction(async (actor, req) => {
        const query = z
          .strictObject({
            limit: z.coerce.number().int().min(1).max(100).default(50),
            offset: z.coerce.number().int().nonnegative().default(0),
          })
          .parse(req.query);
        return this.registrations.reviewQueue(actor, query.limit, query.offset);
      }, "SYSTEM_ADMIN"),
    );
    router.get(
      "/:id",
      this.protectedAction(
        async (actor, req) =>
          this.registrations.registration(actor, this.id(req)),
        "SYSTEM_ADMIN",
      ),
    );
    router.post(
      "/:id/decision",
      this.protectedAction(
        async (actor, req) =>
          this.registrations.reviewRegistration(
            actor,
            this.id(req),
            decisionData.parse(req.body),
          ),
        "SYSTEM_ADMIN",
      ),
    );
    return router;
  }
}
