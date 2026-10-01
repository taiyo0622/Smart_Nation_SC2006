import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { MatchingControl } from "../controls/MatchingControl.js";
import { searchFilter, uuid } from "../domain/validation.js";
import { HttpController } from "./HttpController.js";

/** MatchResultsView → MatchingControl (UC-07 and automatic UC-14). */
export class MatchResultsController extends HttpController {
  /**
   * Construct MatchResultsController with accounts, matching.
   *
   * Retain injected controls/gateways; request handlers below perform HTTP validation
   * and delegate business rules. Construction itself does not authenticate a user or
   * grant access.
   */
  constructor(
    accounts: AccountControl,
    private readonly matching: MatchingControl,
  ) {
    super(accounts);
  }

  /**
   * Mount the MatchResults HTTP operations.
   *
   * Each handler validates route/query/body data, applies its declared stakeholder
   * guard and delegates to the named control. Controls recheck ownership and
   * transactional state; errors are translated by the application-wide handler.
   */
  register(): Router {
    const router = Router();
    // GET /:id/matches — Stakeholders: PARENT. Token/role checks run before input parsing.
    router.get(
      "/:id/matches",
      this.protectedAction(
        async (actor, req) =>
          this.matching.findMatches(
            actor,
            this.id(req),
            searchFilter.parse(req.query),
          ),
        "PARENT",
      ),
    );
    // POST /:id/matches/rank — Stakeholders: PARENT. Token/role checks run before input parsing.
    router.post(
      "/:id/matches/rank",
      this.protectedAction(async (actor, req) => {
        const data = z.strictObject({ resultSetId: uuid }).parse(req.body);
        return this.matching.reapplyRanking(
          actor,
          this.id(req),
          data.resultSetId,
        );
      }, "PARENT"),
    );
    return router;
  }
}
