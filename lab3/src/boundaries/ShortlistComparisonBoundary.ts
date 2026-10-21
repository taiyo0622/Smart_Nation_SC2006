import type { LessonShortlistControl } from "../controls/LessonShortlistControl.js";
import {
  savedTravelContextData,
  shortlistSaveData,
} from "../domain/shortlistContext.js";
import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { ShortlistControl } from "../controls/ShortlistControl.js";
import { comparisonData, travelData, uuid } from "../domain/validation.js";
import { modes } from "../domain/types.js";
import { HttpBoundary } from "./HttpBoundary.js";

/** ShortlistComparisonView → ShortlistControl/TravelControl (UC-08/09/13). */
export class ShortlistComparisonBoundary extends HttpBoundary {
  /**
   * Construct ShortlistComparisonBoundary with accounts, shortlist.
   *
   * Retain injected controls/gateways; request handlers below perform HTTP validation
   * and delegate business rules. Construction itself does not authenticate a user or
   * grant access.
   */
  constructor(
    accounts: AccountControl,
    private readonly shortlist: ShortlistControl,
    private readonly lessons?: LessonShortlistControl,
  ) {
    super(accounts);
  }

  /**
   * Mount the ShortlistComparison HTTP operations.
   *
   * Each handler validates route/query/body data, applies its declared stakeholder
   * guard and delegates to the named control. Controls recheck ownership and
   * transactional state; errors are translated by the application-wide handler.
   */
  register(): Router {
    const router = Router();
    router.post(
      "/travel",
      this.protectedAction((actor, req) => {
        const data = z
          .strictObject({
            childId: uuid,
            sessionIds: z
              .array(uuid)
              .min(1)
              .max(4)
              .refine((v) => new Set(v).size === v.length),
            modes: z
              .array(z.enum(modes))
              .min(2)
              .max(4)
              .refine((v) => new Set(v).size === v.length),
          })
          .parse(req.body);
        return this.shortlist.compareLessonModes(
          actor,
          data.childId,
          data.sessionIds,
          data.modes,
        );
      }, "PARENT"),
    );
    if (this.lessons) {
      const lessons = this.lessons;
      const childTags = z.array(uuid).max(100);
      router.post(
        "/lesson-cart",
        this.protectedAction((actor, req) => {
          const data = z
            .strictObject({
              items: z
                .array(
                  z.strictObject({
                    sessionId: uuid,
                    note: z.string().trim().max(200).optional(),
                    travelContext: savedTravelContextData.optional(),
                    replaceEntryId: uuid.optional(),
                  }),
                )
                .min(1)
                .max(20),
              childIds: childTags,
            })
            .parse(req.body);
          return lessons.saveCart(actor, data.items, data.childIds);
        }, "PARENT"),
      );
      router.put(
        "/entries/:id/children",
        this.protectedAction(
          (actor, req) =>
            lessons.assignChildren(
              actor,
              this.id(req),
              z.strictObject({ childIds: childTags }).parse(req.body).childIds,
            ),
          "PARENT",
        ),
      );
      router.get(
        "/lessons",
        this.protectedAction((actor) => lessons.list(actor), "PARENT"),
      );
      router.put(
        "/lessons/:id",
        this.protectedAction(
          (actor, req) =>
            lessons.save(
              actor,
              this.id(req),
              z
                .strictObject({
                  note: z.string().trim().max(200).optional(),
                  travelContext: savedTravelContextData.optional(),
                  replaceEntryId: uuid.optional(),
                })
                .parse(req.body ?? {}),
            ),
          "PARENT",
        ),
      );
      router.delete(
        "/entries/:id",
        this.protectedAction(
          (actor, req) => lessons.remove(actor, this.id(req)),
          "PARENT",
        ),
      );
      router.post(
        "/compare-lessons",
        this.protectedAction(
          (actor, req) =>
            lessons.compare(
              actor,
              z
                .strictObject({ entryIds: z.array(uuid).min(2).max(4) })
                .parse(req.body).entryIds,
            ),
          "PARENT",
        ),
      );
    }
    // GET / — Stakeholders: PARENT. Token/role checks run before input parsing.
    router.get(
      "/",
      this.protectedAction(async (actor, req) => {
        const query = z
          .strictObject({ childId: uuid.optional() })
          .parse(req.query);
        return this.shortlist.list(actor, query.childId);
      }, "PARENT"),
    );
    // PUT /:id — Stakeholders: PARENT. Token/role checks run before input parsing.
    router.put(
      "/:id",
      this.protectedAction(
        async (actor, req) =>
          this.shortlist.addCentre(
            actor,
            this.id(req),
            shortlistSaveData.parse(req.body ?? {}).foundUsing,
          ),
        "PARENT",
      ),
    );
    // PUT /places/:placeId — Stakeholders: PARENT. Token/role checks run before input parsing.
    router.put(
      "/places/:placeId",
      this.protectedAction(
        async (actor, req) =>
          this.shortlist.addPlace(
            actor,
            z.string().min(1).max(255).parse(req.params.placeId),
            shortlistSaveData.parse(req.body ?? {}).foundUsing,
          ),
        "PARENT",
      ),
    );
    // DELETE /:id — Stakeholders: PARENT. Token/role checks run before input parsing.
    router.delete(
      "/:id",
      this.protectedAction(
        async (actor, req) => this.shortlist.removeCentre(actor, this.id(req)),
        "PARENT",
      ),
    );
    // POST /compare — Stakeholders: PARENT. Token/role checks run before input parsing.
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
    // POST /compare-modes — Stakeholders: PARENT. Token/role checks run before input parsing.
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
