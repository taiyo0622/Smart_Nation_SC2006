import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { CentreRegistrationControl } from "../controls/CentreRegistrationControl.js";
import { decisionData } from "../domain/validation.js";
import { HttpController } from "./HttpController.js";

/** RegistrationReviewView → CentreRegistrationControl (UC-16). */
export class RegistrationReviewController extends HttpController {
  /**
   * Construct RegistrationReviewController with accounts, registrations.
   *
   * Retain injected controls/gateways; request handlers below perform HTTP validation
   * and delegate business rules. Construction itself does not authenticate a user or
   * grant access.
   */
  constructor(
    accounts: AccountControl,
    private readonly registrations: CentreRegistrationControl,
  ) {
    super(accounts);
  }

  /**
   * Mount the RegistrationReview HTTP operations.
   *
   * Each handler validates route/query/body data, applies its declared stakeholder
   * guard and delegates to the named control. Controls recheck ownership and
   * transactional state; errors are translated by the application-wide handler.
   */
  register(): Router {
    const router = Router();
    // GET / — Stakeholders: SYSTEM_ADMIN. Token/role checks run before input parsing.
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
    // GET /:id — Stakeholders: SYSTEM_ADMIN. Token/role checks run before input parsing.
    router.get(
      "/:id",
      this.protectedAction(
        async (actor, req) =>
          this.registrations.registration(actor, this.id(req)),
        "SYSTEM_ADMIN",
      ),
    );
    // POST /:id/decision — Stakeholders: SYSTEM_ADMIN. Token/role checks run before input parsing.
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
