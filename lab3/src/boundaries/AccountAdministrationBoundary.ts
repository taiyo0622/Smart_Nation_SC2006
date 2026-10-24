import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { CentreRegistrationControl } from "../controls/CentreRegistrationControl.js";
import { roles, statuses } from "../domain/types.js";
import {
  accountAction,
  accountEdit,
  invitationData,
  centreDetailsData,
  registrationData,
  uuid,
} from "../domain/validation.js";
import { HttpBoundary } from "./HttpBoundary.js";

/** AccountAdministrationView → AccountControl (UC-15). Ownership transfer remains reviewable. */
export class AccountAdministrationBoundary extends HttpBoundary {
  /**
   * Construct AccountAdministrationBoundary with accounts, registrations.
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
   * Mount the AccountAdministration HTTP operations.
   *
   * Each handler validates route/query/body data, applies its declared stakeholder
   * guard and delegates to the named control. Controls recheck ownership and
   * transactional state; errors are translated by the application-wide handler.
   */
  register(): Router {
    const router = Router();
    // GET /accounts — Stakeholders: SYSTEM_ADMIN. Token/role checks run before input parsing.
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
    router.get(
      "/accounts/options",
      this.protectedAction(async (actor, req, res) => {
        const query = z
          .strictObject({
            keyword: z.string().trim().max(160).optional(),
            role: z.enum(roles).optional(),
            status: z.enum(statuses).optional(),
          })
          .parse(req.query);
        res.set("Cache-Control", "no-store");
        return this.accounts.accountOptions(actor, query);
      }, "SYSTEM_ADMIN"),
    );
    // POST /accounts — Stakeholders: SYSTEM_ADMIN. Token/role checks run before input parsing.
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
    // GET /accounts/:id — Stakeholders: SYSTEM_ADMIN. Token/role checks run before input parsing.
    router.get(
      "/accounts/:id",
      this.protectedAction(
        async (actor, req) => this.accounts.viewAccount(actor, this.id(req)),
        "SYSTEM_ADMIN",
      ),
    );
    // PUT /accounts/:id — Stakeholders: SYSTEM_ADMIN. Token/role checks run before input parsing.
    router.put(
      "/accounts/:id",
      this.protectedAction(
        async (actor, req) =>
          this.accounts.updateAccount(
            actor,
            this.id(req),
            accountEdit.parse(req.body),
          ),
        "SYSTEM_ADMIN",
      ),
    );
    // POST /accounts/:id/actions — Stakeholders: SYSTEM_ADMIN. Token/role checks run before input parsing.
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
    // POST /centres/:id/ownership-transfer — Stakeholders: SYSTEM_ADMIN. Token/role checks run before input parsing.
    router.post(
      "/centres/:id/ownership-transfer",
      this.protectedAction(async (actor, req, res) => {
        const data = z
          .strictObject({
            applicantId: uuid,
            profile: centreDetailsData,
            representativeName: registrationData.shape.representativeName,
            authorityEvidence: registrationData.shape.authorityEvidence,
            confirmed: z.literal(true),
            expectedOwnerId: uuid.optional(),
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
          data.expectedOwnerId,
        );
      }, "SYSTEM_ADMIN"),
    );
    return router;
  }
}
