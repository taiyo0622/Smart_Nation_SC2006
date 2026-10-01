import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { CentreProfileControl } from "../controls/CentreProfileControl.js";
import type { CentreRegistrationControl } from "../controls/CentreRegistrationControl.js";
import {
  draftData,
  profileData,
  registrationData,
  uuid,
} from "../domain/validation.js";
import { HttpController } from "./HttpController.js";

/** CentreWorkspaceView → registration/profile controls (UC-10/11). */
export class CentreWorkspaceController extends HttpController {
  constructor(
    accounts: AccountControl,
    private readonly registrations: CentreRegistrationControl,
    private readonly profiles: CentreProfileControl,
  ) {
    super(accounts);
  }
  register(): Router {
    const router = Router();
    router.get(
      "/",
      this.protectedAction(
        async (actor) => this.registrations.workspace(actor),
        "TUITION_CENTRE",
      ),
    );
    router.post(
      "/drafts",
      this.protectedAction(async (actor, req, res) => {
        const data = z
          .strictObject({
            centreId: uuid.optional(),
            placeId: z.string().min(1).max(255).optional(),
            profile: draftData,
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
    router.put(
      "/:id/draft",
      this.protectedAction(
        async (actor, req) =>
          this.profiles.editDraft(
            actor,
            this.id(req),
            draftData.parse(req.body),
          ),
        "TUITION_CENTRE",
      ),
    );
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
    router.put(
      "/:id/profile",
      this.protectedAction(
        async (actor, req) =>
          this.profiles.updatePublishedProfile(
            actor,
            this.id(req),
            profileData.parse(req.body),
          ),
        "TUITION_CENTRE",
      ),
    );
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
