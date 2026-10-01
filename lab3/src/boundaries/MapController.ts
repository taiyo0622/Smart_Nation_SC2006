import { Router } from "express";
import { z } from "zod";
import type { MapsGateway } from "../gateways/OneMapGateway.js";

/** MapBrowseView → MapController → OneMapGateway; these geographic reads are public. */
export class MapController {
  /** Retain the injected adapter; constructing a boundary makes no external call. */
  constructor(private readonly maps: MapsGateway) {}

  /** Validate Singapore coordinates and search strings before using the fixed-host proxy. */
  register(): Router {
    const router = Router();
    router.get("/search", async (req, res) => {
      const { q } = z
        .strictObject({ q: z.string().trim().min(2).max(160) })
        .parse(req.query);
      res.json({ results: await this.maps.search(q) });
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
