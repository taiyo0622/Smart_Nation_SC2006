import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { PreferenceControl } from "../controls/PreferenceControl.js";
import type { MatchingControl } from "../controls/MatchingControl.js";
import { modes, priorities } from "../domain/types.js";
import { preferenceData, searchFilter } from "../domain/validation.js";
import { HttpController } from "./HttpController.js";

/** SearchPreferencesView → PreferenceControl (UC-06), with explicit primary-mode confirmation. */
export class SearchPreferencesController extends HttpController {
  constructor(
    accounts: AccountControl,
    private readonly preferences: PreferenceControl,
    private readonly matching: MatchingControl,
  ) {
    super(accounts);
  }
  register(): Router {
    const router = Router();
    router.get(
      "/:id/preferences",
      this.protectedAction(
        async (actor, req) =>
          (await this.preferences.context(actor, this.id(req))).preferences,
        "PARENT",
      ),
    );
    router.delete(
      "/:id/preferences/origin",
      this.protectedAction(async (actor, req) => {
        await this.preferences.removeOrigin(actor, this.id(req));
        return this.matching.findMatches(
          actor,
          this.id(req),
          searchFilter.parse(req.query),
        );
      }, "PARENT"),
    );
    router.put(
      "/:id/preferences",
      this.protectedAction(
        async (actor, req) =>
          this.preferences.savePreferences(
            actor,
            this.id(req),
            preferenceData.parse(req.body),
          ),
        "PARENT",
      ),
    );
    router.patch(
      "/:id/preferences/priorities",
      this.protectedAction(async (actor, req) => {
        const data = z
          .strictObject({
            rankingPriorities: z
              .array(z.enum(priorities))
              .min(1)
              .max(3)
              .refine((v) => new Set(v).size === v.length),
          })
          .parse(req.body);
        return this.preferences.setPriorities(
          actor,
          this.id(req),
          data.rankingPriorities,
        );
      }, "PARENT"),
    );
    router.patch(
      "/:id/preferences/primary-mode",
      this.protectedAction(async (actor, req) => {
        const data = z
          .strictObject({
            mode: z.enum(modes),
            confirmed: z.literal(true),
            searchArea: searchFilter.optional(),
          })
          .parse(req.body);
        await this.preferences.setPrimaryMode(
          actor,
          this.id(req),
          data.mode,
          data.confirmed,
        );
        return this.matching.findMatches(
          actor,
          this.id(req),
          data.searchArea ?? searchFilter.parse({}),
        );
      }, "PARENT"),
    );
    return router;
  }
}
