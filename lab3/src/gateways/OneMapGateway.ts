import { z } from "zod";
import {
  OneMapTokenProvider,
  type OneMapCredentials,
} from "./OneMapTokenProvider.js";
import { AppError, requireCondition } from "../domain/errors.js";
import { regionForPlanningArea } from "../domain/planningRegions.js";
import type { Coordinate, Region } from "../domain/types.js";
import {
  dissolveRegionBoundaries,
  planningBoundarySchema,
  type RegionBoundaryCollection,
} from "../domain/regionBoundaries.js";

export interface MapAddress extends Coordinate {
  address: string;
  postalCode: string | null;
}
export interface PlanningRegion {
  planningArea: string | null;
  region: Region | null;
  source: "OneMap / URA";
}
export interface MapsGateway {
  search(query: string): Promise<MapAddress[]>;
  reverseAddress?(point: Coordinate): Promise<string | null>;
  planningRegion(point: Coordinate): Promise<PlanningRegion>;
  regionBoundaries?(): Promise<RegionBoundaryCollection>;
}
const reverseSchema = z.object({
  GeocodeInfo: z.array(
    z.object({
      BUILDINGNAME: z.string().nullable().optional(),
      BLOCK: z.string().nullable().optional(),
      ROAD: z.string().nullable().optional(),
      POSTALCODE: z.string().nullable().optional(),
      LATITUDE: z.coerce.number().finite(),
      LONGITUDE: z.coerce.number().finite(),
    }),
  ),
});
const areaSchema = z.array(z.object({ pln_area_n: z.string() }));
const searchSchema = z.object({
  results: z.array(
    z.object({
      ADDRESS: z.string(),
      POSTAL: z.string().optional(),
      LATITUDE: z.coerce.number().finite(),
      LONGITUDE: z.coerce.number().finite(),
    }),
  ),
});

/** Server-only adapter: fixed upstream host, bearer header, bounded requests/cache. */
export class OneMapGateway implements MapsGateway {
  private readonly tokens: OneMapTokenProvider;
  private boundaries: {
    expires: number;
    value: RegionBoundaryCollection;
  } | null = null;
  private boundaryRequest: Promise<RegionBoundaryCollection> | null = null;
  private readonly cache = new Map<
    string,
    { expires: number; value: unknown }
  >();

  /** Inject server authentication and transport; construction makes no provider call. */
  constructor(
    token: string,
    private readonly request: typeof fetch = fetch,
    credentials: OneMapCredentials = {},
    now: () => number = Date.now,
  ) {
    this.tokens = new OneMapTokenProvider(token, credentials, request, now);
  }

  /**
   * Send only validated parameters to OneMap; never expose its raw error body.
   * Cache successful public responses only, with a hard size limit. The token does
   * not enter URLs, response data, browser config or logs. Renew on demand before
   * expiry; retry once after HTTP or JSON token rejection, never loop on outages.
   */
  private async get(
    path: string,
    query: Record<string, string>,
    ttl: number,
  ): Promise<unknown> {
    const url = new URL(path, "https://www.onemap.gov.sg");
    url.search = new URLSearchParams(query).toString();
    const key = url.toString();
    const cached = this.cache.get(key);
    if (cached && cached.expires > Date.now()) return cached.value;
    try {
      let token = await this.tokens.getToken();
      for (let attempt = 0; attempt < 2; attempt++) {
        const response = await this.request(url, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          signal: AbortSignal.timeout(8000),
          redirect: "error",
        });
        if (response.status === 401 || response.status === 403) {
          if (attempt === 0) {
            token = await this.tokens.getToken(token);
            continue;
          }
          throw new AppError(
            503,
            "ONEMAP_TOKEN_REJECTED",
            "OneMap rejected the renewed server token; retry or check account access",
          );
        }
        if (!response.ok)
          throw new AppError(
            503,
            "ONEMAP_UNAVAILABLE",
            "OneMap is unavailable; retain your filters and retry",
          );
        // Strip unneeded fields (including returned GeoJSON) before caching anything.
        const boundary = path.endsWith("getAllPlanningarea");
        const payload = boundary ? await response.text() : null;
        requireCondition(
          payload === null || payload.length <= 8000000,
          503,
          "ONEMAP_INVALID_RESPONSE",
          "OneMap returned oversized boundary data",
        );
        const raw: unknown =
          payload === null ? await response.json() : JSON.parse(payload);
        // Some OneMap endpoints report authentication errors in HTTP 200 JSON bodies.
        const tokenError =
          typeof raw === "object" &&
          raw !== null &&
          "error" in raw &&
          typeof raw.error === "string" &&
          /token.*(expired|invalid|missing|rejected)|authentication.*(failed|expired|invalid)/i.test(
            raw.error,
          );
        if (tokenError) {
          if (attempt === 0) {
            token = await this.tokens.getToken(token);
            continue;
          }
          throw new AppError(
            503,
            "ONEMAP_TOKEN_REJECTED",
            "OneMap rejected the renewed server token; retry or check account access",
          );
        }
        const parsed = boundary
          ? planningBoundarySchema.safeParse(raw)
          : path.endsWith("revgeocode")
            ? reverseSchema.safeParse(raw)
            : path.endsWith("getPlanningarea")
              ? areaSchema.safeParse(raw)
              : searchSchema.safeParse(raw);
        requireCondition(
          parsed.success,
          503,
          "ONEMAP_INVALID_RESPONSE",
          "OneMap returned an unexpected response",
        );
        const value: unknown = parsed.data;
        if (this.cache.size >= 500)
          this.cache.delete(this.cache.keys().next().value!);
        if (ttl > 0) this.cache.set(key, { expires: Date.now() + ttl, value });
        return value;
      }
      throw new AppError(
        503,
        "ONEMAP_TOKEN_REJECTED",
        "OneMap token renewal did not restore access",
      );
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        503,
        "ONEMAP_UNAVAILABLE",
        "OneMap is unavailable; retain your filters and retry",
      );
    }
  }

  /** Nearby address label only; never substitute building coordinates for the device point. */
  async reverseAddress(point: Coordinate): Promise<string | null> {
    const data = reverseSchema.parse(
      await this.get(
        "/api/public/revgeocode",
        {
          location: `${point.latitude},${point.longitude}`,
          buffer: "100",
          addressType: "All",
        },
        0,
      ),
    );
    const text = (v: string | null | undefined) =>
      v && !/^(nil|null|na|n\/a)$/i.test(v.trim()) ? v.trim() : "";
    const distance = (a: { LATITUDE: number; LONGITUDE: number }) =>
      (a.LATITUDE - point.latitude) ** 2 +
      ((a.LONGITUDE - point.longitude) *
        Math.cos((point.latitude * Math.PI) / 180)) **
        2;
    const candidates = [...data.GeocodeInfo].sort(
      (a, b) => distance(a) - distance(b),
    );
    for (const item of candidates) {
      const road = [text(item.BLOCK), text(item.ROAD)]
        .filter(Boolean)
        .join(" ");
      const building = text(item.BUILDINGNAME);
      const name = [
        building && !road.toLowerCase().includes(building.toLowerCase())
          ? building
          : "",
        road,
        /^\d{6}$/.test(text(item.POSTALCODE))
          ? `Singapore ${item.POSTALCODE}`
          : "",
      ]
        .filter(Boolean)
        .join(", ");
      if (name) return name;
    }
    return null;
  }

  /**
   * Fetch all areas once and cache only the dissolved public region geometry for
   * 24 hours. Share the in-flight job so simultaneous users do not repeat network
   * or polygon-union work. Failed jobs are not cached; retry can recover.
   */
  async regionBoundaries(): Promise<RegionBoundaryCollection> {
    if (this.boundaries && this.boundaries.expires > Date.now())
      return this.boundaries.value;
    if (this.boundaryRequest) return this.boundaryRequest;
    const job = (async () => {
      const raw = await this.get(
        "/api/public/popapi/getAllPlanningarea",
        { year: "2019" },
        0,
      );
      const value = dissolveRegionBoundaries(raw);
      this.boundaries = { expires: Date.now() + 86400000, value };
      return value;
    })();
    this.boundaryRequest = job;
    try {
      return await job;
    } finally {
      if (this.boundaryRequest === job) this.boundaryRequest = null;
    }
  }

  /** Resolve addresses/postcodes into selectable candidates rather than guessing a match. */
  async search(query: string): Promise<MapAddress[]> {
    const raw = await this.get(
      "/api/common/elastic/search",
      { searchVal: query, returnGeom: "Y", getAddrDetails: "Y", pageNum: "1" },
      300000,
    );
    const parsed = searchSchema.safeParse(raw);
    requireCondition(
      parsed.success,
      503,
      "ONEMAP_INVALID_RESPONSE",
      "OneMap returned an unexpected address response",
    );
    return parsed.data.results
      .filter(
        (row) =>
          row.LATITUDE >= 1.14 &&
          row.LATITUDE <= 1.5 &&
          row.LONGITUDE >= 103.5 &&
          row.LONGITUDE <= 104.5,
      )
      .slice(0, 10)
      .map((row) => ({
        address: row.ADDRESS,
        postalCode:
          row.POSTAL && /^\d{6}$/.test(row.POSTAL) ? row.POSTAL : null,
        latitude: row.LATITUDE,
        longitude: row.LONGITUDE,
      }));
  }

  /**
   * Let OneMap locate the point in the pinned 2019 planning-area dataset.
   * Discard geometry returned by the provider: only the area name and its official
   * region are returned. Pinning the year keeps the name table and boundaries aligned.
   */
  async planningRegion(point: Coordinate): Promise<PlanningRegion> {
    const raw = await this.get(
      "/api/public/popapi/getPlanningarea",
      {
        latitude: String(point.latitude),
        longitude: String(point.longitude),
        year: "2019",
      },
      86400000,
    );
    const parsed = areaSchema.safeParse(raw);
    requireCondition(
      parsed.success,
      503,
      "ONEMAP_INVALID_RESPONSE",
      "OneMap returned an unexpected planning-area response",
    );
    const planningArea = parsed.data[0]?.pln_area_n ?? null;
    return {
      planningArea,
      region: planningArea ? regionForPlanningArea(planningArea) : null,
      source: "OneMap / URA",
    };
  }
}
