import { Router } from "express";
import { z } from "zod";
import type { DiscoveryControl } from "../controls/DiscoveryControl.js";
import { searchFilter, uuid } from "../domain/validation.js";

/** DiscoveryView → DiscoveryControl. Public requests contain only transient filters. */
export class DiscoveryController {
  constructor(private readonly discovery: DiscoveryControl) {}
  register(): Router {
    const router = Router();
    router.get("/", async (req, res) => {
      res.json(
        await this.discovery.searchPublicCentres(searchFilter.parse(req.query)),
      );
    });
    router.get("/places/:placeId", async (req, res) => {
      res.json(
        await this.discovery.loadPlaceDetails(
          z.string().min(1).max(255).parse(req.params.placeId),
        ),
      );
    });
    router.get("/:id", async (req, res) => {
      res.json(
        await this.discovery.loadCentreDetails(uuid.parse(req.params.id)),
      );
    });
    return router;
  }
}
