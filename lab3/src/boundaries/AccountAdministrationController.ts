import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { CentreRegistrationControl } from "../controls/CentreRegistrationControl.js";
import { roles, statuses } from "../domain/types.js";
import {
  accountAction,
  accountContact,
  invitationData,
  profileData,
  registrationData,
  uuid,
} from "../domain/validation.js";
import { HttpController } from "./HttpController.js";

/** AccountAdministrationView → AccountControl (UC-15). Ownership transfer remains reviewable. */
export class AccountAdministrationController extends HttpController {
  constructor(
    accounts: AccountControl,
    private readonly registrations: CentreRegistrationControl,
  ) {
    super(accounts);
  }
  register(): Router {
    const router = Router();
    router.get(
      "/accounts",
      this.protectedAction(async (actor, req) => {
        const query = z
          .strictObject({
            keyword: z.string().trim().max(160).optional(),
            role: z.enum(roles).optional(),
            status: z.enum(statuses).optional(),
            limit: z.coerce.number().int().min(1).max(100).default(50),
            offset: z.coerce.number().int().nonnegative().default(0),
          })
          .parse(req.query);
        return this.accounts.listAccounts(actor, query);
      }, "SYSTEM_ADMIN"),
    );
    router.post(
      "/accounts",
      this.protectedAction(async (actor, req, res) => {
        res.status(201);
        return this.accounts.inviteAccount(
          actor,
          invitationData.parse(req.body),
        );
      }, "SYSTEM_ADMIN"),
    );
    router.get(
      "/accounts/:id",
      this.protectedAction(
        async (actor, req) => this.accounts.viewAccount(actor, this.id(req)),
        "SYSTEM_ADMIN",
      ),
    );
    router.put(
      "/accounts/:id",
      this.protectedAction(
        async (actor, req) =>
          this.accounts.updateAccount(
            actor,
            this.id(req),
            accountContact.parse(req.body),
          ),
        "SYSTEM_ADMIN",
      ),
    );
    router.post(
      "/accounts/:id/actions",
      this.protectedAction(
        async (actor, req) =>
          this.accounts.changeStatus(
            actor,
            this.id(req),
            accountAction.parse(req.body),
          ),
        "SYSTEM_ADMIN",
      ),
    );
    router.post(
      "/centres/:id/ownership-transfer",
      this.protectedAction(async (actor, req, res) => {
        const data = z
          .strictObject({
            applicantId: uuid,
            profile: profileData,
            representativeName: registrationData.shape.representativeName,
            authorityEvidence: registrationData.shape.authorityEvidence,
            confirmed: z.literal(true),
          })
          .parse(req.body);
        res.status(201);
        return this.registrations.initiateOwnershipTransfer(
          actor,
          this.id(req),
          data.applicantId,
          data.profile,
          data,
          data.confirmed,
        );
      }, "SYSTEM_ADMIN"),
    );
    return router;
  }
}
