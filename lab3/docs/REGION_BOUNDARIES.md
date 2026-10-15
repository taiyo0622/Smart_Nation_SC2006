# Region boundary highlights

## User behaviour

On Find centres, select North, North-East, East, West or Central in the Region filter. The map immediately outlines and shades that region and fits its extent. Choosing All regions or Clear filters removes the highlight. The status label identifies the selected region and the **2019** dataset. No automatic geolocation permission is requested.

Selecting a region automatically searches its entire official area, applying the remaining academic/price filters without the previous point's radius restriction. The dotted radius circle is replaced by this outline; radius is disabled until All regions is selected. Result caps/provider limitations still apply. See [Discovery](DISCOVERY.md) for the search contract. Separate offshore pieces are legitimate parts of a region, not extra planning-area borders.

## Source and transformation

OneMap documents planning-area geometry, not a dedicated five-region polygon endpoint. The server fetches `GET https://www.onemap.gov.sg/api/public/popapi/getAllPlanningarea?year=2019`, authenticated using a server-only token automatically obtained from `ONE_MAP_ACC_EMAIL` and `ONE_MAP_ACC_PASSWORD`. A manually maintained `MAP_API_TOKEN` (or `ONEMAP_TOKEN`) remains a fallback when account credentials are absent. See [automatic token renewal](ONEMAP_AUTH.md). The live response was verified as a `SearchResults` object containing all 55 areas and string-encoded GeoJSON MultiPolygons. The adapter also accepts an array response.

`src/domain/planningRegions.ts` contains only URA area-name membership. `src/domain/regionBoundaries.ts` parses each runtime Polygon/MultiPolygon, groups areas into the five regions, and uses `polygon-clipping.union` to **dissolve internal shared edges**. It returns one MultiPolygon feature per region, preserving holes and disconnected islands. Coordinates remain GeoJSON longitude/latitude order; Leaflet handles conversion for display. No rounding, invented rectangle boundaries, bundled GeoJSON file or database geometry migration is used.

Both rendering and point-in-polygon matching use Master Plan 2019. It is deliberately pinned rather than claiming these are current Master Plan 2025 boundaries. Changing the year later requires checking OneMap availability and reviewing the membership table together.

## Boundary/control sequence

1. `DiscoveryContext` observes that a region has been selected and calls public `GET /api/maps/boundaries` through `ApiClient`.
2. `MapBoundary` rejects unknown query parameters and delegates to `OneMapGateway.regionBoundaries()`.
3. The gateway reuses a valid in-memory cache; otherwise it fetches OneMap, validates membership and geometry, and dissolves the polygons.
4. Express returns a public GeoJSON FeatureCollection with `source`, `year` and five features. Each feature includes `properties.region`, `properties.planningAreas` and `geometry`.
5. The context retains the response across page navigation. `CentreMap` consumes context directly and creates a Leaflet GeoJSON layer for the selected region, with a blue outline and translucent fill.

Boundary state is not prop-drilled. Leaflet manages only the map layer lifecycle; React context owns selection, loading, errors and retry. The overlay is non-interactive, so centre markers still receive clicks. Switching regions replaces the layer; unmounting removes it.

## Caching and safety

- Dissolved geometry is cached in the Express process for 24 hours. A restart discards the cache and the next selection fetches OneMap again.
- Concurrent requests share one fetch/union job. Failed jobs are not cached, so Retry boundary can recover.
- The browser context fetches lazily on first selection, then reuses all five features until reload. This cache contains public geography only, not credentials.
- Upstream requests use a fixed OneMap HTTPS host, Authorization header, eight-second timeout and rejected redirects. The token never appears in browser configuration, URLs, responses or logs.
- The boundary endpoint uses the existing `/api` rate limit. It takes no year, URL, token or region query parameter.
- Validation requires all 55 uniquely named known areas, closed rings, finite Singapore-range coordinates, and supported geometry types. Limits include an 8-million-character upstream payload and 500,000 total vertices before union. Incomplete geometry fails closed rather than highlighting a partial region.
- Boundary failure shows a separate map status and Retry boundary button. Tiles, address search and listing discovery remain usable. No stale geometry is silently represented as a successful new response.

`/api/maps/region` remains the name-only coordinate lookup used by discovery/matching; it still discards upstream geometry. The separate `/api/maps/boundaries` endpoint intentionally returns validated, dissolved public geometry for rendering. No access-control or matching rules were changed.

## Verification

Run `make test` and `make build`. Backend tests check dissolution, removal of internal edges, holes/islands, missing/duplicate/unknown/invalid areas, in-flight sharing, cache reuse, failed-job retry and public input validation. Context tests check lazy fetching, retained geometry and explicit error recovery. Synthetic rectangle fixtures are test-only and never rendered as real region boundaries.

Live OneMap verification produced all five dissolved regions successfully. Multiple disconnected components remain where the supplied geometry requires them. To check visually, run `make dev`, open `http://127.0.0.1:5173/app/`, select North-East, switch regions, and return to All regions. A fresh browser reload clears the frontend geography cache.

Sources: [OneMap Planning Area API](https://www.onemap.gov.sg/apidocs/planningarea/#planningAreaPolygon), [URA region definitions](https://eservice.ura.gov.sg/reis/dataDictionary), [URA Master Plan 2019 map](https://www.ura.gov.sg/-/media/Corporate/Planning/Master-Plan/MP19writtenstatement.pdf), [Leaflet GeoJSON reference](https://leafletjs.com/reference.html#geojson), [polygon-clipping library](https://github.com/mfogel/polygon-clipping).
