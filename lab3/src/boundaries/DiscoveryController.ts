import { Router } from "express";
import { z } from "zod";
import type { DiscoveryControl } from "../controls/DiscoveryControl.js";
import { searchFilter, uuid } from "../domain/validation.js";

/** DiscoveryView → DiscoveryControl. Public requests contain only transient filters. */
export class DiscoveryController {
  /**
   * Construct DiscoveryController with discovery.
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
    // GET /places/:placeId — Public read; the control must not expose private drafts or evidence.
    router.get("/places/:placeId", async (req, res) => {
      res.json(
        await this.discovery.loadPlaceDetails(
          z.string().min(1).max(255).parse(req.params.placeId),
        ),
      );
    });
    // GET /:id — Public read; the control must not expose private drafts or evidence.
    router.get("/:id", async (req, res) => {
      res.json(
        await this.discovery.loadCentreDetails(uuid.parse(req.params.id)),
      );
    });
    return router;
  }
}
