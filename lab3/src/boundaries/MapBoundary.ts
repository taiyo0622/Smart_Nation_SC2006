import { Router } from "express";
import { z } from "zod";
import type { MapsGateway } from "../gateways/OneMapGateway.js";
import { requireCondition } from "../domain/errors.js";

/** MapBrowseView → MapBoundary → OneMapGateway; these geographic reads are public. */
export class MapBoundary {
  /** Retain the injected adapter; constructing a boundary makes no external call. */
  constructor(private readonly maps: MapsGateway) {}

  /** Validate Singapore coordinates and search strings before using the fixed-host proxy. */
  register(): Router {
    const router = Router();
    // Public geometry only; no arbitrary URL/year inputs or OneMap token exposure.
    router.get("/boundaries", async (req, res) => {
      z.strictObject({}).parse(req.query);
      requireCondition(
        this.maps.regionBoundaries,
        503,
        "ONEMAP_NOT_CONFIGURED",
        "Region boundary lookup is not configured",
      );
      res.json(await this.maps.regionBoundaries());
    });
    router.get("/search", async (req, res) => {
      const { q } = z
        .strictObject({ q: z.string().trim().min(2).max(160) })
        .parse(req.query);
      res.json({ results: await this.maps.search(q) });
    });
    router.post("/reverse", async (req, res) => {
      const point = z
        .strictObject({
          latitude: z.number().min(1.14).max(1.5),
          longitude: z.number().min(103.5).max(104.5),
        })
        .parse(req.body);
      res.set("Cache-Control", "no-store");
      requireCondition(
        this.maps.reverseAddress,
        503,
        "ONEMAP_NOT_CONFIGURED",
        "Address lookup is not configured",
      );
      res.json({ address: await this.maps.reverseAddress(point) });
    });
    router.get("/region", async (req, res) => {
      const point = z
        .strictObject({
          latitude: z.coerce.number().min(1.14).max(1.5),
          longitude: z.coerce.number().min(103.5).max(104.5),
        })
        .parse(req.query);
      res.json(await this.maps.planningRegion(point));
    });
    return router;
  }
}
