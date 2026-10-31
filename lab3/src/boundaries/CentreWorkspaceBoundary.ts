import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { CentreProfileControl } from "../controls/CentreProfileControl.js";
import type { CentreRegistrationControl } from "../controls/CentreRegistrationControl.js";
import {
  centreDetailsDraftData,
  centreContactEditData,
  hourlyPublicationData,
  registrationData,
  uuid,
} from "../domain/validation.js";
import { HttpBoundary } from "./HttpBoundary.js";

/** CentreWorkspaceView → registration/profile controls (UC-10/11). */
export class CentreWorkspaceBoundary extends HttpBoundary {
  /**
   * Construct CentreWorkspaceBoundary with accounts, registrations, profiles.
   *
   * Retain injected controls/gateways; request handlers below perform HTTP validation
   * and delegate business rules. Construction itself does not authenticate a user or
   * grant access.
   */
  constructor(
    accounts: AccountControl,
    private readonly registrations: CentreRegistrationControl,
    private readonly profiles: CentreProfileControl,
  ) {
    super(accounts);
  }

  /**
   * Mount the CentreWorkspace HTTP operations.
   *
   * Each handler validates route/query/body data, applies its declared stakeholder
   * guard and delegates to the named control. Controls recheck ownership and
   * transactional state; errors are translated by the application-wide handler.
   */
  register(): Router {
    const router = Router();
    // GET / — Stakeholders: TUITION_CENTRE. Token/role checks run before input parsing.
    router.get(
      "/",
      this.protectedAction(
        async (actor) => this.registrations.workspace(actor),
        "TUITION_CENTRE",
      ),
    );
    // POST /drafts — Stakeholders: TUITION_CENTRE. Token/role checks run before input parsing.
    router.post(
      "/drafts",
      this.protectedAction(async (actor, req, res) => {
        const data = z
          .strictObject({
            centreId: uuid.optional(),
            placeId: z.string().min(1).max(255).optional(),
            profile: centreDetailsDraftData,
          })
          .refine(
            (v) => !(v.centreId && v.placeId),
            "Supply centreId or placeId, not both",
          )
          .parse(req.body);
        res.status(201);
        return this.registrations.prepareDraft(
          actor,
          data.profile,
          data.centreId,
          data.placeId,
        );
      }, "TUITION_CENTRE"),
    );
    // PUT /:id/draft — Stakeholders: TUITION_CENTRE. Token/role checks run before input parsing.
    router.put(
      "/:id/draft",
      this.protectedAction(
        async (actor, req) =>
          this.profiles.editDraft(
            actor,
            this.id(req),
            centreDetailsDraftData.parse(req.body),
          ),
        "TUITION_CENTRE",
      ),
    );
    // Private lesson buffers are a separate approved-owner capability, not registration.
    router.put(
      "/:id/lessons/draft",
      this.protectedAction(
        async (actor, req) =>
          this.profiles.saveLessonDraft(actor, this.id(req), req.body),
        "TUITION_CENTRE",
      ),
    );
    // POST /:id/submit — Stakeholders: TUITION_CENTRE. Token/role checks run before input parsing.
    router.post(
      "/:id/submit",
      this.protectedAction(async (actor, req, res) => {
        res.status(201);
        return this.registrations.submitRegistration(
          actor,
          this.id(req),
          registrationData.parse(req.body),
        );
      }, "TUITION_CENTRE"),
    );
    // PUT /:id/profile — Stakeholders: TUITION_CENTRE. Token/role checks run before input parsing.
    router.put(
      "/:id/profile",
      this.protectedAction(
        async (actor, req) =>
          this.profiles.updatePublishedProfile(
            actor,
            this.id(req),
            hourlyPublicationData.parse(req.body),
          ),
        "TUITION_CENTRE",
      ),
    );
    // PUT /:id/details — Stakeholders: TUITION_CENTRE. Token/role checks run before input parsing.
    router.put(
      "/:id/details",
      this.protectedAction(
        async (actor, req) =>
          this.profiles.updateCentreDetails(
            actor,
            this.id(req),
            centreContactEditData.parse(req.body),
          ),
        "TUITION_CENTRE",
      ),
    );
    // GET /registrations/:id — Stakeholders: TUITION_CENTRE. Token/role checks run before input parsing.
    router.get(
      "/registrations/:id",
      this.protectedAction(
        async (actor, req) =>
          this.registrations.registration(actor, this.id(req)),
        "TUITION_CENTRE",
      ),
    );
    return router;
  }
}
