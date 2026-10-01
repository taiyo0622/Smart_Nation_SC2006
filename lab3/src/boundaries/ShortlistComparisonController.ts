import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { ShortlistControl } from "../controls/ShortlistControl.js";
import { comparisonData, travelData, uuid } from "../domain/validation.js";
import { HttpController } from "./HttpController.js";

/** ShortlistComparisonView → ShortlistControl/TravelControl (UC-08/09/13). */
export class ShortlistComparisonController extends HttpController {
  constructor(
    accounts: AccountControl,
    private readonly shortlist: ShortlistControl,
  ) {
    super(accounts);
  }
  register(): Router {
    const router = Router();
    router.get(
      "/",
      this.protectedAction(async (actor, req) => {
        const query = z
          .strictObject({ childId: uuid.optional() })
          .parse(req.query);
        return this.shortlist.list(actor, query.childId);
      }, "PARENT"),
    );
    router.put(
      "/:id",
      this.protectedAction(
        async (actor, req) => this.shortlist.addCentre(actor, this.id(req)),
        "PARENT",
      ),
    );
    router.put(
      "/places/:placeId",
      this.protectedAction(
        async (actor, req) =>
          this.shortlist.addPlace(
            actor,
            z.string().min(1).max(255).parse(req.params.placeId),
          ),
        "PARENT",
      ),
    );
    router.delete(
      "/:id",
      this.protectedAction(
        async (actor, req) => this.shortlist.removeCentre(actor, this.id(req)),
        "PARENT",
      ),
    );
    router.post(
      "/compare",
      this.protectedAction(async (actor, req) => {
        const data = comparisonData.parse(req.body);
        return this.shortlist.compareCentres(
          actor,
          data.childId,
          data.centreIds,
        );
      }, "PARENT"),
    );
    router.post(
      "/compare-modes",
      this.protectedAction(async (actor, req) => {
        const data = travelData.parse(req.body);
        return this.shortlist.compareModes(
          actor,
          data.childId,
          data.centreIds,
          data.modes,
        );
      }, "PARENT"),
    );
    return router;
  }
}
