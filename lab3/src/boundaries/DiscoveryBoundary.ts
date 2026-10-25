import { Router } from "express";
import { z } from "zod";
import type { DiscoveryControl } from "../controls/DiscoveryControl.js";
import { mapSearchFilter, searchFilter, uuid } from "../domain/validation.js";

/** DiscoveryView → DiscoveryControl. Public requests contain only transient filters. */
export class DiscoveryBoundary {
  /**
   * Construct DiscoveryBoundary with discovery.
   *
   * Retain injected controls/gateways; request handlers below perform HTTP validation
   * and delegate business rules. Construction itself does not authenticate a user or
   * grant access.
   */
  constructor(private readonly discovery: DiscoveryControl) {}
  /**
   * Mount the Discovery HTTP operations.
   *
   * These discovery reads are deliberately public. Validate filters/identifiers and
   * delegate to DiscoveryControl, which exposes only public local offerings and
   * attributed transient provider data.
   */
  register(): Router {
    const router = Router();
    // GET / — Public read; the control must not expose private drafts or evidence.
    router.get("/", async (req, res) => {
      res.json(
        await this.discovery.searchPublicCentres(searchFilter.parse(req.query)),
      );
    });
    // GET /map — Public database-centre map groups and paged group members.
    router.get("/map", async (req, res) => {
      res.json(
        await this.discovery.searchMap(mapSearchFilter.parse(req.query)),
      );
    });
    // GET /places/:placeId — Public read; the control must not expose private drafts or evidence.
    router.get("/places/:placeId", async (req, res) => {
      res.set("Cache-Control", "no-store");
      res.json(
        await this.discovery.loadPlaceDetails(
          z.string().min(1).max(255).parse(req.params.placeId),
        ),
      );
    });
    // The provider reference comes from the published centre, never request input.
    router.get("/:id/provider-details", async (req, res) => {
      res.set("Cache-Control", "no-store");
      res.json(
        await this.discovery.loadCentreProviderDetails(
          uuid.parse(req.params.id),
        ),
      );
    });
    // GET /:id — Public read; the control must not expose private drafts or evidence.
    router.get("/:id", async (req, res) => {
      const includeProvider = z
        .enum(["true", "false"])
        .optional()
        .parse(req.query.includeProvider);
      res.json(
        await this.discovery.loadCentreDetails(
          uuid.parse(req.params.id),
          includeProvider !== "false",
        ),
      );
    });
    return router;
  }
}
