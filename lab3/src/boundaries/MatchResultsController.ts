import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { MatchingControl } from "../controls/MatchingControl.js";
import { searchFilter, uuid } from "../domain/validation.js";
import { HttpController } from "./HttpController.js";

/** MatchResultsView → MatchingControl (UC-07 and automatic UC-14). */
export class MatchResultsController extends HttpController {
  constructor(
    accounts: AccountControl,
    private readonly matching: MatchingControl,
  ) {
    super(accounts);
  }
  register(): Router {
    const router = Router();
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
