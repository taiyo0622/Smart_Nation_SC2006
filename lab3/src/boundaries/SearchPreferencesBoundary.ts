import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { PreferenceControl } from "../controls/PreferenceControl.js";
import type { MatchingControl } from "../controls/MatchingControl.js";
import { modes, priorities } from "../domain/types.js";
import { preferenceData, searchFilter } from "../domain/validation.js";
import { HttpBoundary } from "./HttpBoundary.js";
import { AppError } from "../domain/errors.js";

/** SearchPreferencesView → PreferenceControl (UC-06), with explicit primary-mode confirmation. */
export class SearchPreferencesBoundary extends HttpBoundary {
  /**
   * Construct SearchPreferencesBoundary with accounts, preferences, matching.
   *
   * Retain injected controls/gateways; request handlers below perform HTTP validation
   * and delegate business rules. Construction itself does not authenticate a user or
   * grant access.
   */
  constructor(
    accounts: AccountControl,
    private readonly preferences: PreferenceControl,
    private readonly matching: MatchingControl,
  ) {
    super(accounts);
  }

  /**
   * Mount the SearchPreferences HTTP operations.
   *
   * Each handler validates route/query/body data, applies its declared stakeholder
   * guard and delegates to the named control. Controls recheck ownership and
   * transactional state; errors are translated by the application-wide handler.
   */
  register(): Router {
    const router = Router();
    // GET /:id/preferences — Stakeholders: PARENT. Token/role checks run before input parsing.
    router.get(
      "/:id/preferences",
      this.protectedAction(
        async (actor, req) =>
          this.preferences.loadPreferences(actor, this.id(req)),
        "PARENT",
      ),
    );
    // DELETE /:id/preferences/origin — Stakeholders: PARENT. Token/role checks run before input parsing.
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
    // PUT /:id/preferences — Stakeholders: PARENT. Token/role checks run before input parsing.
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
    // PATCH /:id/preferences/priorities — Stakeholders: PARENT. Token/role checks run before input parsing.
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
    // PATCH /:id/preferences/primary-mode — Stakeholders: PARENT. Token/role checks run before input parsing.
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
        try {
          return await this.matching.findMatches(
            actor,
            this.id(req),
            data.searchArea ?? searchFilter.parse({}),
          );
        } catch (failure) {
          // The preference transaction already committed: make retry semantics explicit.
          if (
            failure instanceof AppError &&
            [401, 403, 404].includes(failure.status)
          )
            throw failure;
          throw new AppError(
            409,
            "PRIMARY_MODE_SAVED_RECOMPUTE_FAILED",
            "Primary mode was saved, but matching could not refresh. Reload saved preferences and retry matching without saving the mode again.",
          );
        }
      }, "PARENT"),
    );
    return router;
  }
}
