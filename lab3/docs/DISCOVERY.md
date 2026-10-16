# Public centre discovery

UC-03 / Lab 1 screen 01: public map/list search, address selection, adjustable radius and official-region filtering. Parent personalised matching uses all published persisted centres across Singapore, independently of this map’s point/radius/region. An optional explicit origin affects travel only; see [Preferences and ranking](PREFERENCE_RANKING.md#candidate-scope-and-optional-origin).

## Search area

- Without a region, search within 1–20 whole kilometres of the point, initially 5 km. Initial point (1.3521, 103.8198) is a Singapore reference, not device location. Initial/cleared framing shows Singapore; explicit addresses/device location fit the circle.
- A labelled slider below Explore Singapore automatically refreshes after a short debounce. A non-interactive blue dotted circle uses the same radius in metres, over greyscale tiles with coloured markers.
- Centre/place markers are unnumbered blue pins with name tooltips and accessible names. A small radius hint says to clear the region filter before using radius search; academic/fee filters can still combine with radius.
- A region means the entire official region, never its intersection with the previous circle. Disable the slider, remove the circle/reference marker and fit the boundary. Retain point/radius for All regions. Any distances shown are from the reference point, not region eligibility.
- Level, subject and maximum hourly fee combine with either scope. The same offering must satisfy year/subject/fee; unknown prices are not zero. Unknown official regions cannot pass region filters.
- Apply non-address filters automatically. Address text remains a draft until candidate selection; changing filters after selecting an address must not reopen address lookup. Region search ignores unfinished address text. Clear resets filters/candidates/point/radius and reloads default results.

## API and providers

`GET /api/centres?latitude=…&longitude=…&radiusKm=5` optionally accepts region, level, subject, maxFee and existing keyword. Server validates integer radius 1–20; omission means 5. Region supersedes distance filtering. Responses identify scope/radius and whether the combined 50-result cap truncates results. Sort region results by name, radius results nearest first; exclude missing coordinates.

Provider-only listings cannot pass academic, price or official-region filters without evidence. Skip nearby Places search in region mode rather than implying nearby coverage is region-wide. NOT_REQUESTED is not an outage. Optional Places failure preserves local listings. The existing optional Places adapter receives the radius bias; server distance checks remain authoritative. No Google verification/review import is added.

Google's [Text Search documentation](https://developers.google.com/maps/documentation/places/web-service/text-search#location-bias) distinguishes a location bias from a strict inclusion rule; the control therefore enforces radius eligibility itself. Local published listings remain usable without that optional provider.

Context providers own filters, point, radius and request guards. Clear old results/markers when scope changes. Late address/search responses cannot replace newer state. Failures retain filters and permit retry without presenting previous-scope results as current. Outline errors have separate retry and do not block local discovery.

## Acceptance and scope limits

Test validated/default/edge radius inclusion for local/provider records; full-region results beyond the former circle; same-offering academic/fee filters; provider failure/skips, cap and ordering. Frontend tests cover slider/query/circle consistency, regions, selected-address reuse, clear/debounce and late responses. Real-provider/production acceptance is separate.

This user-requested behaviour replaces the fixed-five-kilometre public UC-03/SRS 3 description. Coursework export reconciliation remains D01. Map-pan search, centre keyword UI and Parent user stories remain separate work.

## Verification

Local verification passed 67 backend non-database tests (eight discovery cases), 124 frontend tests, full TypeScript checks and production builds. The first restricted backend run could not bind localhost test listeners; rerunning with listener permission passed. Database acceptance was intentionally not enabled; no schema, credential, account or stored centre data changed.

The running app showed radius 5 → 12 km increasing local results from one to two, and whole North including Sembawang 10.7 km from the reference point. The OneMap regional outline rendered and radius mode was replaced/disabled correctly. This is a public read-only browser check, not authenticated Parent or production acceptance. Optional live Places remained unavailable; no successful live Places coverage is claimed. Device-location races and late responses were checked with synthetic tests, not actual device permission.
