# Backend API

Centre lifecycle: [details-only registration and later lesson publication](CENTRE_REGISTRATION.md). Submit/review require identity/contact/geography/authority only. Approval sets identity/ownership without publishing an empty centre. Lesson-draft management and complete profile publication require the current ACTIVE approved owner, even before first public listing.

Current requirements: [Lab 3 copied documents](../reference/lab2-carryover/README.md) and [current feature guides](README.md). These replace conflicting historical Lab 2 examples without treating unfinished APIs/screens as completed.

## Hourly pricing and address refinement

Public discovery accepts optional `radiusKm` (integer 1–20, default 5). `region` selects the whole official region and overrides radius exclusion; it is not intersected with the old point's circle. See [Discovery](DISCOVERY.md) for response scope, cap and provider rules. This public-search change does not implicitly alter Parent matching.

Centre registration uses OneMap address selection. After approval, offered-lesson management accepts `offerings` entries `{ subject, level, tutoringType: "GROUP" | "INDIVIDUAL", hourlyRate, feeComments? }`. Years include P1–P6, S1–S5 and JC1–JC2; there is no exam-pathway field or inferred exam classification. Legacy `exam` metadata in older lesson JSON is ignored/stripped during validation, including old submitted profiles; unrelated unknown/protected fields are still rejected. Future saves omit the obsolete key without rewriting historical snapshots. Each published session includes its corresponding `tutoringType`. Academic sets are derived from the offering collection. Private lesson drafts may contain a null hourly rate and unfinished time inputs; public lesson publication cannot. Registration snapshots contain no lesson fields. The backend rechecks selected geography before draft persistence; approval remains a separate administrator action.

Preferences support subject-only searches: `budget: null` (also the omitted-input default) means no price exclusion, including unknown prices; `availabilitySlots: []` (default) means any weekly timetable; all five `preferredRegions` (default) mean no regional exclusion. Academic year and selected subject remain required via the owned child/profile context. Positive supplied budgets retain the existing unit/range checks. Results and historical Found using snapshots retain null budgets and empty availability, rendered as “Any fee” / “Any weekly time”. These omissions must never become zero-price or zero-duration values. This contract requires `20261020120000_optional_preference_budget`; deployment status is recorded in WORKFLOW.md. Public Search Preferences offers Public Transport (bus/train), Car and Walking. Existing BUS API/records remain compatible; historical route evidence is unchanged. The comparison-mode configuration UI is hidden while the separate transport UI remains deferred.

Preferences accept `budgetUnit: "HOURLY" | "MONTHLY"`. Existing amounts/default legacy API inputs remain MONTHLY; the new frontend explicitly sends HOURLY. Matching returns `fee`, `feeUnit` and `feeComments` for the chosen lesson; `monthlyFee` is NULL in hourly mode. Discovery's `maxFee` filter now means SGD/hour. The legacy `MONTHLY_FEE` ranking identifier remains, with the UI label Fee. See [hourly offerings](HOURLY_OFFERINGS.md) for preservation and unit rules.

`GET /api/maps/boundaries` returns the five dissolved regional GeoJSON MultiPolygon features with `source: "OneMap / URA"` and `year: 2019`. This public, rate-limited endpoint accepts no query parameters. See [region boundary implementation](REGION_BOUNDARIES.md) for live OneMap sourcing, polygon union, caching and validation.

The React frontend at `/app/` uses the bearer APIs and SDK token refresh. See [frontend setup](FRONTEND.md). `/api/config` exposes only public Supabase Auth configuration; `/api/maps/search?q=...` and `/api/maps/region?latitude=...&longitude=...` proxy OneMap without exposing its server token. Search/preference regions now use official URA values: `NORTH`, `NORTH_EAST`, `EAST`, `WEST`, `CENTRAL`; `SOUTH` is no longer a valid input. Region lookup uses OneMap's 2019 planning boundaries and a name-membership table, not local GeoJSON.

See [the stakeholder access policy](AUTHORIZATION.md) for the role/ownership matrix and token validation rules.

Run `make dev` in `lab3`. The development server is `http://127.0.0.1:3000`; routes below have the `/api` prefix. All protected routes accept `Authorization: Bearer <provider-access-token>`. Local account status, role, ownership and centre approval are checked on the server. JSON inputs use camelCase; database entity projections use snake_case. Currency is SGD; lesson times are `HH:mm` in Asia/Singapore, and event timestamps are UTC.

Unknown/protected input fields are rejected. Validation errors return HTTP 400 with `error.fields` containing field paths. Other errors include a stable `error.code`, safe message and request ID. Missing authentication is 401, wrong roles are 403, inaccessible owned records are 404, and stale/conflicting changes are 409. The frontend should keep unsaved drafts on failure and render returned strings as text.

## Authentication (UC-01, UC-02, UC-10 entry)

Default development flow: direct Supabase email/password Auth in the React frontend at `/app/auth`. Configure `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`; leave `OIDC_DISCOVERY` empty. The frontend SDK handles sign-in, signup, confirmation and automatic token refresh, then attaches bearer tokens to the APIs below. Allow the frontend confirmation URL in Supabase Authentication > URL Configuration; see [frontend setup](FRONTEND.md). Provider sign-in/signup does not automatically create a local account: explicit onboarding calls `/api/auth/register`. Public registration allows Parent and Tuition Centre roles, never Administrator. The retired `/login` page and cookie endpoints are removed; `AUTH_EMAIL_REDIRECT_URL` is no longer used.

Your existing `CLIENT_ID`, `CLIENT_SECRET`, `REDIRECT_URI`, `AUTH_ENDPOINT`, `TOKEN_ENDPOINT`, `JWKS_ENDPOINT`, and `OIDC_DISCOVERY` settings are supported. Both `/api/auth/callback` and your existing `http://localhost:3000/auth/callback` route are supported. Register the exact redirect URI at the provider and begin login using the same hostname (for your current settings, `http://localhost:3000/api/auth/begin`) so the state cookie reaches the callback. `OIDC_AUDIENCE` defaults to `authenticated` for Supabase OAuth access tokens. OIDC verifies the signature, issuer, audience, expiry and `client_id`, then retrieves verified email information through UserInfo. Login state/PKCE data lasts ten minutes in the current process; a restart requires a fresh login.

| Method | Path                                | Purpose / request                                                                                                       |
| ------ | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| GET    | `/auth/begin`                       | Redirect browser to configured OIDC provider; sets HttpOnly, SameSite=Lax state cookie                                  |
| GET    | `/auth/callback?code=...&state=...` | Verify cookie/state, exchange code with PKCE and validate ID-token nonce; return access token and expiry as JSON        |
| POST   | `/auth/register`                    | Verified bearer plus `{ "displayName": "Alex", "role": "PARENT" }`; public roles are PARENT and TUITION_CENTRE          |
| GET    | `/auth/invitation`                  | Verified intended invitation identity; safe display/contact/role/status projection, no-store; no arbitrary email lookup |
| POST   | `/auth/accept-invitation`           | Bind the verified intended provider identity to its INVITED local account                                               |
| POST   | `/auth/login`                       | Resolve the bearer into the current active local account                                                                |
| GET    | `/auth/me`                          | Current local account                                                                                                   |
| POST   | `/auth/logout`                      | Revoke the current local bearer and request provider session termination                                                |

The optional legacy OAuth callback returns credentials in the HTTPS response body for API clients, never in a redirect URL. It no longer supports the retired browser test-page cookie or redirect. The React frontend uses direct Supabase password authentication independently. OAuth server consent UI is not implemented.

Without `OIDC_DISCOVERY`, direct Supabase Auth uses `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (or legacy `SUPABASE_ANON_KEY`). Provider invitations additionally require the server-only `SUPABASE_SERVICE_ROLE_KEY`. OIDC invitation/logout delegation uses these Supabase settings too. Logout reports `providerSessionEnded: false` if provider termination fails; the current bearer is still revoked locally, and the UI should clear it and retry provider logout. Existing access tokens can otherwise remain valid until expiry at Supabase, which is why local revocation is persisted.

The administrator-bootstrap CLI has been removed. Existing administrator accounts are unchanged. Later administrators are invited by an existing active administrator, never through public signup. Do not paste tokens into Git, a committed environment file or chat.

## Discovery (UC-03/04)

| Method | Path                       | Purpose                                                                                     |
| ------ | -------------------------- | ------------------------------------------------------------------------------------------- |
| GET    | `/centres`                 | Public adjustable-radius (default 5 km) or whole-region search; at most 50 combined results |
| GET    | `/centres/:id`             | Published local details, Sessions, provenance, effective approval and map link              |
| GET    | `/centres/places/:placeId` | Live provider-only place details                                                            |

Public Browse now uses `GET /centres/map` for database-centre-only server clustering. It accepts existing filters except `location`, plus `zoom` (9–18), optional complete viewport `west/south/east/north`, and optional `group`/`offset` for a 20-centre membership page. Responses include `mapItems` (cluster or minimal centre marker), exact `totalCount` within the applied scope, displayed-group `visibleCount`, `groupCount`, `hasMore` and `nextOffset` for membership reads. Groups expose only ID, count, coordinate, bounds, label and zoom. No 50-result cap applies to this endpoint; counts include all eligible centres. Responses with more than 200 viewport items are coarsened without discarding matches; membership pages contain at most 20 centres. The legacy `/centres` cap remains. Invalid/incomplete/reversed bounds, unknown fields and non-integer/out-of-range paging/zoom are rejected. Group changes can produce an explicit recoverable 404. Keywords match published database name/address/postal code only. OneMap search remains a separate explicit origin action; clustering uses our server and cached boundary geometry. See [Discovery](DISCOVERY.md#server-side-map-clustering--approved-24-october-2026).

Search query fields: `latitude`, `longitude` (Singapore defaults), `radiusKm` (1–20), `location` (place name/postal code, resolved through configured OneMap; the legacy injected Places adapter is supported), `keyword`, `level`, `subject`, `region`, `maxFee` (SGD/hour). Unknown offerings fail explicitly selected offering filters. Private drafts and registration evidence are excluded. Results include `providerState` and recovery information; failed live data does not erase available local offerings. A provider-only result has `placeId`; its transient matching ID is not a saved database reference. The backend supports explicit reference-saving operations; the new frontend does not add a Google claim/verification flow.

The pre-existing optional Places/Routes adapters use `GOOGLE_MAPS_API_KEY`. OneMap address/region selection does not require that key. No ratings are persisted as authoritative local values or writable through centre endpoints. Missing Google credentials leave local/curated discovery usable and live fields explicitly unavailable. Google address verification, automatic centre verification and review-text import remain deferred.

## Parent profiles/preferences/matching (UC-05/06/07/14)

Matching uses all published persisted centres across Singapore. No geographic query is required; legacy validated geographic fields/searchArea are accepted but do not restrict matching. Origin is explicit saved travel context only. GET preferences loads the owned editable aggregate even if correction is needed; matching/ranking still validate its applicability. See [current contract](PREFERENCE_RANKING.md).

| Method | Path                                     | Request / response                                                                                         |
| ------ | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| GET    | `/children`                              | Own profiles                                                                                               |
| POST   | `/children`                              | `{ "name": "Jamie", "level": "P3", "subjects": ["MATHEMATICS"] }`                                          |
| PUT    | `/children/:id`                          | Same academic shape; removing a subject used by preferences is blocked                                     |
| DELETE | `/children/:id`                          | `{ "confirmed": true }`; deletes composed preferences/slots too                                            |
| GET    | `/children/:id/preferences`              | Saved preference aggregate                                                                                 |
| PUT    | `/children/:id/preferences`              | Full preference shape below; atomically replaces availability                                              |
| PATCH  | `/children/:id/preferences/priorities`   | `{ "rankingPriorities": ["RATING", "MONTHLY_FEE"] }`; ordering-only change                                 |
| PATCH  | `/children/:id/preferences/primary-mode` | `{ "mode": "BUS", "confirmed": true }`; saves and runs nationwide matching; legacy searchArea is ignored   |
| GET    | `/children/:id/matches`                  | No geographic query needed; nationwide published catalogue, classified/ranked candidates and saved context |
| POST   | `/children/:id/matches/rank`             | `{ "resultSetId": "<matching response UUID>" }`; reapplies saved priorities without reclassification       |

```json
{
  "subject": "MATHEMATICS",
  "budget": 50,
  "budgetUnit": "HOURLY",
  "preferredRegions": ["CENTRAL", "EAST"],
  "availabilitySlots": [
    { "day": "MONDAY", "startTime": "14:00", "endTime": "18:00" }
  ],
  "origin": {
    "address": "Selected starting location",
    "latitude": 1.3521,
    "longitude": 103.8198,
    "bufferMinutes": 5,
    "maxTravelMinutes": 45
  },
  "primaryTransportMode": "PUBLIC_TRANSPORT",
  "comparisonModes": ["PUBLIC_TRANSPORT", "CAR", "BUS"],
  "rankingPriorities": ["TRAVEL_TIME", "MONTHLY_FEE"]
}
```

For no-travel matching use `origin: null` and omit ranking priorities to get `MONTHLY_FEE`. Omitted priorities with an origin default to `TRAVEL_TIME, MONTHLY_FEE`. Comparison modes default to `PUBLIC_TRANSPORT, CAR, BUS`. `DELETE /children/:id/preferences/origin` atomically removes the origin/travel constraints and TRAVEL_TIME ranking, retains other priorities (or MONTHLY_FEE if none remain), and returns fresh matching. It accepts legacy validated search-area fields but they do not affect candidates. In full preference saves, explicitly supplied priorities must be valid for the supplied origin. Priority-only updates preserve classified results; changing actual matching constraints makes them stale. Result sets are private to the account/child, retained in bounded memory for ten minutes, and invalidated by changed matching context or offerings; expiry/restart returns `RESULTS_STALE` and requires fresh matching.

Approved departure entry: `availabilitySlots[].departureTime` is optional nullable HH:mm in Asia/Singapore, strictly before that window's end and allowed before its start. Blank UI values save null; omitted legacy values save null under full availability replacement. GET returns `slots[].departure_time`. This adds migration `20261020090000_preference_departure_time` (see WORKFLOW for application status). The field is saved travel-planning context; current arrival-based routing does not yet consume it, so saving it alone is not arrival-feasibility verification.

The frontend's [preference/matching save and recovery contract](PREFERENCE_RANKING.md) uses priority PATCH plus cached rank for ordering-only saves. Removing origin in the editor remains an unsaved draft change until Save; an aggregate PUT applies it with any other edits. A successful priority save followed by RESULTS_STALE must not silently trigger fresh classification.

Failure categories follow the dictionary exactly: TIME_SLOT_UNAVAILABLE, LEVEL_NOT_OFFERED, SUBJECT_NOT_OFFERED, REGION_NOT_PREFERRED, OVER_BUDGET, TRAVEL_TIME_EXCEEDED, TRAVEL_TIME_UNAVAILABLE. Every condition must pass for one Session. Provider-only candidates without timetable data fail at the time-slot stage. Matches/non-matches rank separately; unknown values sort last and centre ID breaks ties.

The optional-origin/settings endpoints and conditional journey fields above are existing backend support. The complete travel feature is still open under T05/R01; no transport-comparison UI or live four-mode journey acceptance is implied. See [travel scope](PREFERENCE_RANKING.md#travel-scope-boundary).

## Lesson shortlist and comparison (UC-08/09)

Approved 18 October replacement: discover centres, choose exact published lesson slots on details, save up to twenty account-wide items, then compare two to four active saves of the same subject/year without child/preferences/routing. See [Shortlist](SHORTLIST.md) and [Lesson comparison](LESSON_COMPARISON.md). Local implementation checks pass; development migration and native regression checks passed; human acceptance remains pending.

| Method | Path                            | Contract                                                                                                                                                                                             |
| ------ | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/shortlist/lessons`            | Owner-scoped lesson entries plus preserved centre-only legacy entries; current/saved lesson values, changed/unavailable states and private contexts.                                                 |
| PUT    | `/shortlist/lessons/:sessionId` | Optional `{ note, replaceEntryId }`; published active Session; server snapshot and stable entry ID; duplicate save is idempotent. Replacement must be an owned centre-only entry at the same centre. |
| DELETE | `/shortlist/entries/:entryId`   | Remove only that owned saved item.                                                                                                                                                                   |
| POST   | `/shortlist/compare-lessons`    | `{ entryIds: [uuid, uuid] }`; 2–4 distinct owned active public lesson entries, same subject/year; current exact price/unit columns, known comparable-fee/rating highlights; no matching/routing.     |

Comparison columns re-read active/public lesson data after provider refresh, so a lesson retired or hidden during that request is rejected rather than returned from the earlier snapshot. Price highlights never equate hourly and monthly values. Explicit conversion to an already-saved Session consolidates into the legacy entry, preserving its original timestamp and both histories.

Historical centre endpoints below remain compatible, but the new frontend does not offer new centre-only saves. Legacy mutations target only centre-only entries and never delete or annotate lesson entries.

## Shortlist and comparison (UC-08/09/13)

Found using: both save PUTs accept optional `{foundUsing: snapshot}` (strict `MATCHING`, `DISCOVERY` or `DETAILS` union); replies include `contextAdded` and `foundContexts`, and GET entries include `foundContexts`. Contexts are private historical annotations, not live verdicts. Identical snapshots deduplicate under the Parent-shortlist lock, and extra contexts on existing entries remain allowed at the twenty-centre limit. Bodyless saves stay compatible. Schema, sources, optional direct-detail notes and migration contract: [Shortlist tags](SHORTLIST.md#historical-saves-and-lesson-changes).

| Method | Path                         | Request / behaviour                                                                                                                |
| ------ | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/shortlist?childId=...`     | Own saved references; current matching when child context supplied                                                                 |
| PUT    | `/shortlist/:centreId`       | Idempotent add; maximum twenty                                                                                                     |
| PUT    | `/shortlist/places/:placeId` | Retrieve live details, save a local reference and shortlist it atomically                                                          |
| DELETE | `/shortlist/:centreId`       | Idempotent remove                                                                                                                  |
| POST   | `/shortlist/compare`         | `{ "childId": "uuid", "centreIds": ["uuid", "uuid"] }`; 2–4 owned entries                                                          |
| POST   | `/shortlist/compare-modes`   | `{ "childId": "uuid", "centreIds": ["uuid"], "modes": ["PUBLIC_TRANSPORT", "BUS"] }`; one public centre or 2–4 shortlisted centres |

The Shortlist frontend always requests membership without childId and performs no matching, preference or provider lookup. Optional childId remains an explicit backwards-compatible API operation; comparison contracts are unchanged.

The [Shortlist contract](SHORTLIST.md) keeps twenty references per Parent account. GET returns `entries` with `{ centreId, centre, addedAt, matching, foundContexts }`, `needsMatchingContext`, `matchingContextState` (`NO_CHILD`, `PREFERENCES_REQUIRED`, `PREFERENCES_INVALID`, `AVAILABLE` or `UNAVAILABLE`), `context` (saved child/preferences snapshot or null) and `matchingError` (safe message or null). Hidden/missing centres retain centreId/addedAt with null centre/matching. No-child GET performs no matching/provider calls. A valid owned child with missing/invalid preferences still returns entries; wrong-child ownership remains forbidden. Optional evaluation failures retain entries with an explicit unavailable state. Add/remove endpoints and comparison contracts remain unchanged.

A saved provider reference requires a name, address, six-digit postal code and coordinates; missing identity/location fields return `PLACE_INCOMPLETE`. Missing offerings stay missing. Centre comparison returns columns and IDs with the lowest available fee, highest available rating and shortest available primary-mode time. Mode comparison uses the same representative Session/origin/arrival time for each mode, reports buffer/effective times, and never changes the saved primary mode. Without an origin it returns Add origin/no routing.

The reference occurrence is the next lesson occurrence in Asia/Singapore. The Google adapter honours arrival-time semantics for transit only. CAR/WALKING return `UNSUPPORTED_TIMING`; BUS outcomes containing rail or unverifiable transit are rejected. Each Google request has a ten-second timeout. Successful mode estimates survive failures in other modes. Do not interpret an unavailable integration as a successful route.

### Departure-aware travel contract (T05)

Approved internal travel policy (20 October 2026): Parent results display matches only while API classifications remain intact. A shared 5/10/15-minute safety allowance is based on provider duration ≤20/≤40/>40 minutes. The effective journey cap is fixed at 60 minutes. Legacy preference buffer/maximum fields remain schema/API-compatible but no longer govern routing/matching. Planning requests carry an internal automatic-buffer flag so OneMap evaluates per-itinerary deadlines; final TravelControl results retain exact provider duration and computed allowance/deadline. Cards expose one estimated arrival and rounded route duration only. Google Maps links follow https://developers.google.com/maps/documentation/urls/get-started with explicit origin/destination/mode; they do not reproduce the OneMap planned occurrence or make a Google API call. No schema/migration change is required.

Authorised 20 October 2026: OneMap planning estimates replace the default Google adapter. Use exact Session, explicit saved origin, same-window departure readiness, primary mode and automatic safety allowance. Transit timestamps demonstrate planned departure/arrival feasibility; car/walking remain explicitly approximate duration estimates. No mode claims provider-arrive-by support. No origin causes no routing; missing departure is an explicit unavailable/setup state. Keep original stable SRS/UC IDs: SRS 7.3/18.3/18.10 and UC-07a/13 now use the agreed planning semantics above; revision 3.8 exports reflect these planning semantics, optional filters, automatic travel policy and the corrected comparison UI. All other same-Session academic/fee filters and failure precedence remain.

POST `/shortlist/travel` accepts `{childId, sessionIds, modes}`: one active public lesson, or two to four owned saved active Sessions, and two to four distinct modes. Re-read visibility/Session membership after routing before returning. It uses that child's saved travel settings, not child tags or academic/preference filtering of selected lessons. Each estimate remains keyed by centre/Session/mode, including same-centre slots. No compatible availability window/readiness returns an explicit per-mode reason. The legacy centre-based endpoints remain available, but their multi-centre membership check includes lesson saves and fallback ordering follows weekday order. The new exact-lesson path performs no matching to select a different Session.

UI correction approved 20 October 2026: no `/app/travel` page or Compare travel links. Search Preferences declares travel; lesson comparison only displays historical snapshots. Lesson-cart items and direct lesson saves accept optional `travelContext` annotations (validated origin, timestamp, mode, declared departure and nullable exact-Session estimate). They are appended to the existing private DETAILS history, never treated as permission/current eligibility or used to route. Comparison reads this history without child/preference filtering or matching/routing. Missing history stays unknown; differing origins warn. Existing routing/primary-mode APIs remain backend compatibility capabilities, without a new frontend journey.

No schema/migration is added by routing or comparison. Existing departure migration remains required. No production or unrelated backlog work is included. Runtime claims, synthetic tests, browser checks and the earlier live eight-request probe must be reported separately.

### T05 / R01 routing capability review — 20 October 2026

Historical R01 investigation snapshot, before the authorised implementation. The current departure-aware contract above supersedes the original proposals below; retain these observations as provider evidence, not as current missing-UI claims. Current UC-13 and SRS 18.1–18.10 require an ACTIVE Parent, an explicit exact origin, at least two distinct modes, one consistent lesson context across modes, separate provider/buffer/effective minutes and explicit confirmation before changing matching. UC-09 lesson comparison never starts matching/routing or supplies child context automatically.

| Mode             | Current adapter behaviour                                                        | Provider timing capability                                                                                                               | Live development verification                                        |
| ---------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| PUBLIC_TRANSPORT | Sends TRANSIT with arrivalTime; reads duration and transit vehicles              | Arrival requests supported by the documented Google API; actual route/service availability is conditional                                | Unverified; configured development `.env` has no GOOGLE_MAPS_API_KEY |
| BUS              | Sends TRANSIT with BUS preference; rejects absent/unknown/non-bus motorised legs | Arrival requests supported; BUS preference alone does not guarantee bus-only travel                                                      | Unverified; no configured development key                            |
| CAR              | Returns ARRIVAL_TIMING_UNSUPPORTED before fetch when configured                  | Google computeRoutes ignores arrivalTime outside TRANSIT; departure/untimed routing does not meet the current lesson-arrival requirement | Arrival routing unsupported by this adapter; no live call made       |
| WALKING          | Returns ARRIVAL_TIMING_UNSUPPORTED before fetch when configured                  | Same non-transit arrival limitation; no approved alternative timing policy                                                               | Arrival routing unsupported by this adapter; no live call made       |

An unconfigured adapter returns ROUTING_NOT_CONFIGURED for every mode before checking timing. `reportCapabilities()` nevertheless returns static modes/arrivalModes, so it describes adapter intent, not configuration health, verified service coverage or live availability. There is no dedicated frontend capability/transport flow. OneMap currently supplies address/region services in this application; alternative routing providers were researched below, but no replacement is implemented or approved.

Provider evidence checked on 20 October: [computeRoutes arrivalTime](https://developers.google.com/maps/documentation/routes/reference/rest/v2/TopLevel/computeRoutes) applies only to TRANSIT; [transit routing](https://developers.google.com/maps/documentation/routes/transit-route) permits requests from seven days before to one hundred days after now and warns that preferred transit modes may not be honoured. The application's next weekly Singapore occurrence lies within that future window. Timetable coverage/results remain conditional. Retain BUS leg validation; do not substitute departure or untimed estimates for arrival routing. The adapter sends origin/destination coordinates, mode and arrival time, not child names/tags.

Implementation findings:

- `/shortlist/compare-modes` accepts childId/centreIds/modes, not entryIds/sessionIds. It loads valid saved child preferences and chooses a representative compatible Session. It cannot promise the exact lesson selected in the new lesson cart/comparison, including different slots at the same centre.
- Multi-centre selection checks only legacy centre-only saved entries (`session_id IS NULL`). Two centres saved only through lesson entries therefore fail NOT_SHORTLISTED. The one-public-centre path works independently of saved membership.
- Representative selection calls MatchingControl.evaluateCandidate before comparing modes. With eligible lessons and an origin this already routes the primary mode, potentially for several Sessions, then routes again for comparison. Viewing does not save the primary mode, but it performs extra matching/provider work. Fallback ordering uses weekday strings rather than calendar order.
- If no compatible Session exists, the response contains an empty estimates array, without a per-mode lesson-unavailable explanation. Without an origin the existing no-routing/Add origin behaviour is retained, subject to valid owned preferences loading first.
- Each computeTravel call independently derives its arrival reference. Usually all modes agree, but crossing the lesson start while calls are being created can select different weeks. Freeze the occurrence once per lesson for a comparison request.
- PUBLIC_TRANSPORT currently accepts a duration-only response with no legs and asserts honoursArrival=true. BUS rejects it. A synthetic probe reproduced this; arrival support is inferred from the request contract, not validated from returned schedule information. Review malformed-response handling without assuming that every valid TRANSIT request must contain motorised transit legs.
- Only the first provider route is inspected. A rejected BUS result does not prove that no bus-only alternative exists. Non-2xx failures are collapsed to PROVIDER_FAILURE, obscuring configuration/quota/request failures.
- Primary-mode confirmation requires membership in saved comparison_modes, while mode comparison accepts any two to four valid modes. A displayed mode can therefore be rejected on confirmation. The mode is committed before nationwide matching runs; recomputation failure can occur after a successful save. Recovery must distinguish those outcomes and invalidate old results.

Proposed journey for review: centre discovery → select a specific published lesson in centre details, or explicitly launch Travel from a saved lesson/lesson-comparison page → separate travel screen → explicitly choose an owned child's saved travel settings → show exact lesson, origin, next Singapore occurrence and buffer → choose at least two modes and request comparison → display every mode's estimate or reason → optionally confirm a primary-mode change for that named child's matching and recompute nationwide results. Missing preferences/origin lead to setup; device location is offered only through an explicit origin action. Child settings are a separate travel context, never inferred from tags and never filter UC-09 columns. No automatic request runs when UC-09 opens.

Proposed scope: first harden capability/configuration reporting, exact lesson/occurrence selection, explicit empty/failure outcomes and save/recompute recovery; then add the context-owned travel UI and entry points after agreeing the journey. Retain legacy endpoints and unavailable CAR/WALKING outcomes. Exact lesson travel with saved child settings must explicitly agree whether academic/availability/region/budget rules can block an estimate; the current API selects through matching and cannot silently become unrestricted lesson travel. Provider replacement and timing-policy changes remain under review. The subsequently approved saved departure input has its own additive migration and feature contract above; hosted development application/status and preservation are recorded in WORKFLOW.md. Production work remains unauthorised.

Initial R01 investigation verification: 19 existing domain/matching tests passed using synthetic gateways; an additional temporary mocked-fetch probe reproduced duration-only transit acceptance, BUS missing-leg rejection, static capabilities without configuration, and CAR/WALKING rejection without fetch. At that initial checkpoint no application/test source was changed and no live Routes request, authenticated browser journey, database status/acceptance check or production check was run. Subsequent OneMap and saved-departure verification are recorded separately. R01 live verification remains open until development Routes credentials/service configuration are available; fake success is not four-mode acceptance.

Google cost check (20 October 2026): these APIs are pay-as-you-go with monthly free allowances, not unlimited free services. Under the published global pricing, the current basic Compute Routes request maps to Essentials (10,000 free monthly events, then US$5 per 1,000 in the first paid tier). Traffic-aware driving would trigger Pro (5,000 free, then US$10 per 1,000). Existing Places search requests include rating/userRatingCount and therefore trigger Text Search Enterprise (1,000 free, then US$35 per 1,000); existing details fields trigger Place Details Enterprise (1,000 free, then US$20 per 1,000). The legacy Google locate fallback requests location and falls under Text Search Pro (5,000 free, then US$32 per 1,000); current configured address selection uses OneMap. Free allowances are per SKU, with billing-account usage aggregation, not per user or UI comparison. Routes and Places require enabled billing and credentials even within free usage. No billing account, quotas or remaining allowance were inspected or changed. Sources: [global prices](https://developers.google.com/maps/billing-and-pricing/pricing), [Routes SKU triggers](https://developers.google.com/maps/billing-and-pricing/sku-details), [Places field tiers](https://developers.google.com/maps/documentation/places/web-service/data-fields), [Routes billing](https://developers.google.com/maps/documentation/routes/usage-and-billing), [Places billing](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing). Public map display currently uses Leaflet/OneMap, so no Google map-display API is required by this implementation. Free-tier use would need explicit usage controls; this review does not guarantee a zero bill or authorise billing setup.

Alternative-provider research (20 October 2026; documentation only, no live route calls):

- **OneMap is the recommended first capability probe.** SLA's [official workshop](https://www.onemap.gov.sg/apidocs/static/media/OneMap_API_Workshop_Presentation_260825.04f72136081dd249c5ee.pdf) lists routing as free to use and publishes 300 calls/minute for token-based APIs. That is published rate-limit guidance, not verified current account/endpoint allowance or unlimited capacity. [Routing documentation](https://www.onemap.gov.sg/apidocs/routing) and the [official tool reference](https://www.onemap.gov.sg/apidocs/mcp) cover drive/walk and public transport with bus/transit/rail choices, route geometry and duration. Public transport accepts date/time; this alone does not establish arrive-by semantics. Four-mode lesson-arrival support, bus-leg fidelity, entrance access and actual route quality remain unverified. Existing OneMap authentication is reusable in principle; the application has no OneMap RoutingGateway yet.
- **Geoapify has a larger free daily allowance for basic road routes:** [3,000 credits/day, 5 requests/second, no credit card](https://www.geoapify.com/pricing/). A simple short two-waypoint route normally costs one credit; extras can cost more. Its [routing reference](https://apidocs.geoapify.com/docs/routing/) calls transit approximated and based on available OpenStreetMap transit routes, so it cannot be presented as verified timetable-based Singapore lesson-arrival routing. Driving/walking are candidates for a separately agreed estimate policy, not automatic replacements for arrival estimates.
- **Self-hosted OSRM removes provider per-call billing**, but hosting, maintenance and data updates remain project costs. Its [profiles/API](https://project-osrm.org/docs/v26.6.1/http) provide road routing, not a ready scheduled bus/rail journey planner. The [public demo](https://map.project-osrm.org/about.html) is limited to one request/second and disallows heavy usage; it is not an unlimited hosted backend.
- **HERE warrants further timing investigation if arrival semantics remain mandatory.** Its [road-routing reference](https://docs.here.com/routing/reference/routing-api-v8-calculateroutes) documents arrivalTime for vehicle/pedestrian routing, and transit is a separate API. Singapore transit coverage, bus-only enforcement, current enrolment/pricing and live performance must be verified before selection. Published legacy free-plan limits are not treated as a confirmed current offer. A road-routing bus vehicle profile is not a scheduled public-bus itinerary.

Providers can supply paths and durations; no custom road/transit route-construction algorithm is proposed. Rendering geometry is separate from validating arrival estimates. The live probe below verifies sampled routes, not full compliance with the existing lesson-arrival requirement.

#### OneMap live capability probe — 20 October 2026

Shawn authorised OneMap testing and clarified the product purpose: gauge whether a future recurring lesson journey is suitable, rather than provide immediate live navigation. Non-live planning estimates fit that intent in principle. Shawn subsequently approved retaining persistent preferences and adding optional saved departure readiness per availability window; see the [saved departure contract](PREFERENCE_RANKING.md#saved-departure-time--approved-20-october-2026). Routing integration remains separate. This does not make departure-based or generic estimates arrival-aware; the exact weekly input shape and matching policy still need agreement before application changes.

Used the existing development OneMap credentials through OneMapTokenProvider, with tokens kept in memory and Authorization headers. No credentials were printed, accounts changed or database accessed. Eight live route requests used public points `1.2990,103.7870` (one-north area) → `1.2833,103.8607` (Bayfront area), not a saved child's home or a tuition-centre acceptance fixture. Transit reference: **27 October 2026, 3:00 pm Asia/Singapore**. All eight returned HTTP 200. Initial sandbox network restriction was resolved with authorised network access; it was not a provider outage.

| Live request               | Observed result                                                                                                                     | Supported conclusion / limit                                                                             |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| drive                      | 972 seconds (16.2 minutes), 11,022 metres; geometry and instructions                                                                | Sampled road route/duration works; no arrival guarantee or verified live/future traffic model            |
| walk                       | 7,584 seconds (126.4 minutes), 10,528 metres; geometry and instructions                                                             | Sampled walking route/duration works; not an arrival-time service                                        |
| pt, BUS                    | Three itineraries: 3,214 / 3,251 / 3,367 seconds; WALK/BUS legs, per-leg timestamps, walking/waiting/transit breakdown and geometry | Sampled bus-only journey works; all returned legs have realTime=false                                    |
| pt, TRANSIT                | One itinerary: 1,726 seconds (28 minutes 46 seconds); WALK/SUBWAY/WALK with Circle Line, per-leg timestamps and geometry            | Sampled train-containing journey works; all returned legs have realTime=false                            |
| pt, TRANSIT, arriveBy=true | Response requestParameters says arriveBy=false; journey starts 3:01:16 pm and ends 3:30:02 pm                                       | Requested arrive-by behaviour was not honoured; cannot label this as arriving for a 3 pm lesson          |
| pt, BUS, arriveBy=true     | Same three departure-based itineraries; earliest returned arrival 3:56:33 pm                                                        | No verified BUS arrive-by support; do not silently subtract a duration and claim a checked arrival route |
| drive with date/time, 8 am | Same 972 seconds / 11,022 metres as the untimed request                                                                             | Added time parameters do not establish time-sensitive road estimates                                     |
| drive with date/time, 6 pm | Same 972 seconds / 11,022 metres                                                                                                    | No observed peak-hour distinction; traffic-awareness remains unverified                                  |

Transit timestamps are **provider-planned estimates**, not observed actual vehicle arrivals. realTime=false establishes non-live results in this sample; it does not establish whether underlying predictions use exact published departures, service frequencies or other assumptions. WaitingTime is returned separately; do not assume duration includes the interval from the requested departure reference to the itinerary's actual start. The shortest-duration BUS itinerary departed later and arrived later than the other returned options, so shortest trip duration and earliest arrival are different choices.

Recommended contract for further review: label results as planning estimates, retain provider duration plus explicit Parent buffer, and display the actual reference basis (planned departure for transit; generic road/walking estimate unless timing support is verified). Agree how a departure reference is selected before the lesson and how estimates affect matching. Preserve SRS 18.9 bus-leg validation and unavailable outcomes; reconcile SRS 7.3/18.3/18.10 and UC-07a/13 before relaxing mandatory lesson-arrival semantics. Never submit lesson start as departure and present the result as arrival at lesson start. No application adapter/UI change, migration or production work was performed. This one public origin/destination pair does not establish nationwide coverage, tuition-building entrance accuracy, live disruptions, all-day/weekend behaviour, performance targets or human-account acceptance. The 19 earlier synthetic tests remain separate evidence.

## Centre workspace and review (UC-10/11/16)

| Method | Path                                       | Role / request                                                                                                            |
| ------ | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/workspace`                               | Centre representative; own drafts/listings/applications                                                                   |
| POST   | `/workspace/drafts`                        | Centre; `{ "profile": { ... } }` for a new target; optional `centreId` or provider `placeId` to claim an existing listing |
| PUT    | `/workspace/:centreId/draft`               | Centre; incomplete identity/contact/geography fields only; lesson/protected fields rejected                               |
| PUT    | `/workspace/:centreId/lessons/draft`       | Current ACTIVE approved owner; private partial offerings/Sessions/academic sets/legacy fee only; empty buffers allowed    |
| POST   | `/workspace/:centreId/submit`              | Centre; `{ "representativeName": "Alex", "authorityEvidence": "Authority evidence/reference" }`                           |
| GET    | `/workspace/registrations/:registrationId` | Centre; own snapshot, decision and own history                                                                            |
| PUT    | `/workspace/:centreId/profile`             | Approved active owner; complete shape, unchanged reviewed identity                                                        |
| GET    | `/admin/registrations?limit=50&offset=0`   | Administrator; pending queue                                                                                              |
| GET    | `/admin/registrations/:id`                 | Administrator; evidence and decision history                                                                              |
| POST   | `/admin/registrations/:id/decision`        | Administrator; `{ "decision": "APPROVED", "reason": "Reviewed evidence", "version": 1 }`                                  |

Illustrative complete hourly profile shape (required for publication only, not registration). In a real request, use the address, postal code and coordinates returned by an explicitly selected OneMap result; these example coordinates are not a substitute for that selection. The server rechecks geography and derives the official region. No real centre is represented by this example.

```json
{
  "businessIdentifier": "BUSINESS-ID",
  "name": "Example Tuition Centre",
  "address": "Actual Singapore address",
  "postalCode": "238801",
  "latitude": 1.3521,
  "longitude": 103.8198,
  "contactEmail": "centre@example.com",
  "phoneNumber": "61234567",
  "description": "Optional description",
  "openingHours": { "MONDAY": "14:00–20:00" },
  "region": "CENTRAL",
  "levelsOffered": ["P3"],
  "subjectsOffered": ["MATHEMATICS"],
  "offerings": [
    {
      "subject": "MATHEMATICS",
      "level": "P3",
      "tutoringType": "GROUP",
      "hourlyRate": 40,
      "feeComments": "Minimum 2 hours per session."
    }
  ],
  "sessions": [
    {
      "day": "MONDAY",
      "startTime": "15:00",
      "endTime": "16:00",
      "level": "P3",
      "subject": "MATHEMATICS",
      "tutoringType": "GROUP"
    }
  ]
}
```

The complete example above is for approved-owner `PUT /workspace/:centreId/profile`, not registration drafts. For `POST /workspace/drafts` and `PUT /workspace/:centreId/draft`, omit `offerings`, `sessions`, `levelsOffered`, `subjectsOffered` and `feePerMonth`. Submit only representative authority to `/submit`; the server copies a complete identity-only snapshot from the saved draft. `placeId` is optional/null for centres with no provider listing; claims retain the existing identifier. Protected ownership/approval/rating fields are rejected. Approved owners use `PUT /workspace/:centreId/details` for immediate contact email, telephone, description and opening-hours edits; strict validation rejects name, address, business-identifier, ownership and lesson fields. The update preserves approved identity/location, ownership, offerings, Sessions and visibility. Business name, address, business-identifier and authority changes need a new review. Approval/identity/ownership/audit commit together, preserving existing lessons and visibility. First valid lesson publication separately saves rates/Sessions/public visibility atomically. Private lesson draft changes do not publish or alter immutable submissions. A version/expected-owner conflict rejects review; last-complete-lesson deletion or a failed publication write leaves the previous public state intact.

## Conversations (UC-12)

| Method | Path                                   | Request / behaviour                                                                             |
| ------ | -------------------------------------- | ----------------------------------------------------------------------------------------------- |
| GET    | `/conversations?limit=50&offset=0`     | Participant inbox with unread count/can_send                                                    |
| GET    | `/conversations/changes`               | Participant inbox metadata fingerprint; no message bodies or unread count calculation           |
| GET    | `/conversations/:id/changes`           | Participant thread activity/access fingerprint                                                  |
| GET    | `/conversations/:id/updates?limit=50`  | Forward chronological catch-up; optional paired `after` UTC timestamp and `afterMessageId` UUID |
| POST   | `/conversations`                       | Parent; `{ "centreId": "uuid" }`; opens/reuses one approved-centre conversation                 |
| GET    | `/conversations/:id/messages?limit=50` | Participant history, oldest-to-newest within page                                               |
| POST   | `/conversations/:id/messages`          | `{ "body": "Hello", "clientSendKey": "client-generated-uuid" }`                                 |
| POST   | `/conversations/:id/read`              | `{ "throughMessageId": "uuid" }`; acknowledges that viewed message                              |

Automatic-update endpoints require current active Parent/centre authentication and participant ownership/approval; admins have no content or thread-fingerprint bypass. They send `Cache-Control: no-store`, reject unknown query fields and cap update pages at 100 (default 50). `/changes` returns only an opaque SHA-256 `version`, computed from authorised conversation activity, names, account/approval/ownership metadata; inbox versions also include the requesting side’s read marker. Change checks never select message bodies or calculate unread counts, but still perform authentication and metadata queries.

History and forward updates include `version`. Updates include `messages`, `conversation`, `canSend` and `nextAfter` (paired `after`/`afterMessageId`, or null). Without a cursor, updates start at the beginning; otherwise they select strictly after the composite timestamp/ID in ascending order. Preserve timestamp microseconds. The client advances a separate sequential catch-up cursor, rather than skipping to its latest own send. Background cycles fetch up to ten pages then resume on the next check; loading older history does not acknowledge unseen newer activity. Manual Refresh reloads the recent window.

History includes authorised `conversation.centre_name` and `conversation.parent_name`. History/send/replay `sent_at` values retain six fractional digits in UTC. New sends advance their conversation activity timestamp to that message time and are strictly later than prior messages under the existing send lock, without rewriting historical rows. History returns `nextCursor: { before, beforeMessageId }`; send both query fields together to retrieve older messages. The cursor preserves PostgreSQL microseconds and the message-ID tie-breaker. Send body is 1–2,000 trimmed plain-text characters. Retrying an identical sender/key/body/conversation returns the same message with `replayed: true`; reusing a key for different content returns `SEND_KEY_CONFLICT`. New sends require active participants, current ownership and effective approval. Administrators have no message-content privilege.

## Account administration (UC-15)

Current UI/acceptance contract: [Administrator accounts](ADMIN_ACCOUNTS.md).

| Method | Path                                    | Request / behaviour                                                                                                                                                   |
| ------ | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/admin/accounts`                       | Query `keyword`, `role`, `status`, `limit`, `offset`; safe account/registration state                                                                                 |
| GET    | `/admin/accounts/:id`                   | Selected account and registration state                                                                                                                               |
| GET    | `/admin/accounts/options`               | Same keyword/role/status filters; distinct dependent role/status choices plus administrator-only `invitationsConfigured` boolean; no-store                            |
| POST   | `/admin/accounts`                       | `{ "displayName": "Alex", "contactEmail": "alex@example.com", "role": "TUITION_CENTRE" }`; provider invitation, local INVITED account                                 |
| PUT    | `/admin/accounts/:id`                   | `{ "displayName": "Alex", "contactEmail": "alex@example.com" }`                                                                                                       |
| POST   | `/admin/accounts/:id/actions`           | `{ "action": "SUSPEND" }`, `REACTIVATE`, `REMOVE` or `CHANGE_ROLE`                                                                                                    |
| POST   | `/admin/centres/:id/ownership-transfer` | `{ "applicantId": "uuid", "profile": { ...complete profile... }, "representativeName": "Alex", "authorityEvidence": "Evidence", "confirmed": true }`; new review only |

REMOVE requires `confirmed: true`; CHANGE_ROLE also requires a supported `role`. Self-removal/suspension and loss of the last active administrator are blocked. Incompatible owned/historical domain records block role changes. Suspension/removal/role changes revoke old local access tokens on subsequent requests. Reactivation does not restore old sessions. Ownership transfer keeps the old owner until an administrator accepts its registration review. Administrative writes and audit save atomically. Provider invitation is an external side effect; if a database commit fails after provider acceptance, reconcile the provider invitation before retrying, rather than assuming a distributed rollback.

## Verification

`make check` runs schema validation, type checking, local domain/HTTP/OIDC tests and production compilation. `make test-db` additionally runs the PostgreSQL/HTTP acceptance suite against DATABASE_URL using fake external gateways; all fixtures roll back. Live provider credentials, interactive login/consent and routing capabilities need separate integration verification. The test suite does not claim browser responsiveness or the SRS performance benchmarks have been measured.

### Lesson cart and child assignment extension

POST `/api/shortlist/lesson-cart` accepts `{ items: [{ sessionId, note?, replaceEntryId? }], childIds: [] }` (one to twenty distinct Sessions). It saves every lesson and merges owned child tags atomically, returning the confirmed entries. PUT `/api/shortlist/entries/:id/children` accepts `{ childIds: [] }` to replace tags on an owned lesson or historical save. Both require an ACTIVE Parent; foreign children/entries fail without partial changes. Existing list/comparison entries include private `children: [{ childId, name }]`. Child deletion removes only tag links. No inferred child backfill is performed.

## T05 verification — 20 October 2026

Implementation: default OneMapRoutingGateway, departure-aware matching, exact-lesson `/shortlist/travel`, explicit details/comparison links, context-owned mode screen and primary-save/recompute recovery. No migration/schema was added by this routing cycle; read-only hosted development status confirms all ten previously applied migrations current. No production action was performed.

Automated checks: **140 backend tests and 207 frontend tests passed**, with Prisma validation, backend/frontend type checks and production compilation. Synthetic adapter/controller tests cover Singapore departure conversion, buffered arrival deadlines, late-within-duration failure, no origin/readiness/window guards, no false arrive-by claim, all returned itinerary choices, bus rail/unknown rejection, malformed/reversed/early times, generic car timing, rate-limit/timeout/configuration outcomes and bounded concurrency/in-flight deduplication. Frontend checks cover explicit-only requests, exact Session IDs, partial failure, mode confirmation, saved-mode/recompute failure without a second write, account/child stale-response isolation and settings/mode invalidation. Historical lesson-comparison tests still prove no child filtering or automatic matching/routing.

Native PostgreSQL: all 23 rollback-only acceptance tests passed, including role checks on the new endpoint, wrong-child rejection, duplicate Sessions, multi-lesson ownership, two distinct slots at the same centre, no-origin behavior and retired-lesson rejection. These tests use fake providers, not OneMap.

Live new-adapter check: four requests used the public one-north/Bayfront coordinates from the earlier probe, ready at 2 pm on 27 October 2026, lesson at 4 pm and buffer 10 minutes. CAR returned 16.2 provider / 26.2 effective minutes, approximate arrival before deadline. WALKING returned 126.4 / 136.4, approximate arrival after deadline. BUS returned 53.9 / 63.9 and planned timely arrival, with BUS-only motor legs; with the test's 60-minute effective limit this would still fail matching. PUBLIC_TRANSPORT returned 28.7667 / 38.7667 and timely planned arrival with SUBWAY. All returned honoursArrival=false, honestly separating the requested departure policy from provider-arrive-by support. This is one public pair, not proof of all Singapore locations, lesson entrances, all-day/weekend coverage, live traffic/vehicle ETAs or SRS performance targets.

Synthetic browser review: desktop and a real 320px iframe viewport covered mode selection, estimate/unavailable states, buffered-arrival labels and responsive wrapping. The subsequently removed development-only preview was `/app/dev-preview/travel.html` (`?width=320` for narrow layout); it has no database, identity or real-provider access. Human-account walkthroughs, broader provider coverage and V01–V04 remain open; scoped coursework wording reconciliation was completed at revision 3.7. Current guides govern the approved planning semantics and no-child-filter lesson comparison; historical Lab1/2 and genuine AI exchanges remain untouched.

UI scope correction verification (20 October 2026): separate travel page/provider/links removed. 141 backend and 206 frontend tests, type checks and builds passed. New coverage checks atomic JSON history, queued preference changes, exact-Session/Singapore readiness, expired estimates, differing/equal/missing origins and no comparison routing. Earlier travel-screen browser evidence above is historical and does not describe the current UI. A fresh synthetic lesson-comparison browser check confirmed the restored table, saved snapshots and differing-origin warning. No new live-provider, hosted database or production test was run in this correction; no schema/migration was added.

Tiong Bahru investigation (20 October 2026): read-only development inspection found two public KRTC Tiong Bahru records, each with one active lesson: P1 Additional Mathematics (Wednesday 19:30–21:30), and P1 History (Monday 10:00–12:00). No catalogue data was changed. These stored schedules/academic fields can fail eligibility before routing. Null travel with an early matching failure is not evidence of provider failure. Separate live probes from public one-north coordinates to one listing for 27 October 14:00 SGT succeeded: Public Transport 17.5833 provider minutes (planned SUBWAY/SUBWAY), Car 10.1667 minutes (generic approximate duration). This two-request sample does not verify a Parent's saved origin/time, all modes or broad route coverage. Synthetic regression checks verify zero routing calls for all early eligibility failures and distinguish skipped/missing/provider-failed presentation.

POST `/api/maps/reverse` accepts strict Singapore `{ latitude, longitude }` and returns `{ address: string | null }` using OneMap WGS84 reverse geocoding within 100 metres. No-store response, no gateway caching, fixed host and server token. The frontend uses the nearby address as a label only; device coordinates remain the routing origin. Empty/provider failure falls back to a generic device-location label; no automatic geolocation, preference write or migration.

T06 participant UI and acceptance: [Messaging](MESSAGING.md). Inbox centre-owner access now uses the same active-owner/applicant/approval predicates as history. Backend/native approval, send replay, read-marker ordering and cursor checks are separate from synthetic browser evidence; no real-user message or production acceptance is claimed.

T07 additions (23 October 2026): account detail responses include an administrator-only `centres` array of owned centre IDs/names/current identity-only profiles, including unpublished centres. Contact edits and lifecycle actions accept optional ISO `expectedUpdatedAt`; under the existing account lock a changed observed timestamp produces `409 ACCOUNT_STALE` with no write/audit. Existing callers remain compatible. Contact-email conflicts with another non-removed account produce `409 DUPLICATE_ACCOUNT`; invitation/contact/status operations share the existing administration advisory lock. Contact email remains distinct from provider sign-in identity. Transfer requests accept optional `expectedOwnerId`; mismatches produce `409 OWNERSHIP_CHANGED` before creating a review. No table, column or index change is involved.

Invitation lookup and acceptance reject expired/unverified identities before database work. Matching ACTIVE invitations make activation retry idempotent; no role is selected from client data and nonmatching/Suspended/Removed identities remain denied. Configure server-only SUPABASE_SERVICE_ROLE_KEY and AUTH_INVITE_REDIRECT_URL (/app/invitation; HTTPS in production, local HTTP allowed only outside production). The development redirect defaults to http://127.0.0.1:5173/app/invitation; Supabase must allow-list the exact destination. Provider redirect/configuration failures do not become administrator login failures and are never automatically retried. Availability checks are static configuration only, not proof of delivery/allow-list correctness. The initial T07 configuration snapshot lacked invitation settings; current provider/email delivery and redirect acceptance remain unverified. No credentials/dashboard settings were changed and no real invitation was sent.

T07 permanent removal (23 October 2026): confirmed `POST /admin/accounts/:id/actions` with `REMOVE` blocks access in a committed deletion checkpoint, deletes the exact bound Supabase Auth user, then transactionally removes the account/private Parent data and anonymises shared history. Success returns `{ deleted: true, accountId }` only after both systems complete. Repeating confirmed REMOVE for an absent account is idempotent and makes no provider request. `REMOVED` represents Pending deletion only; `SUSPEND` continues retaining data.

`409 CENTRE_TRANSFER_REQUIRED` blocks deletion while any centre is owned; complete reviewed transfer first. Missing credentials (`AUTH_REMOVAL_NOT_CONFIGURED`), unsupported issuer (`AUTH_REMOVAL_UNSUPPORTED`), missing identity (`ACCOUNT_IDENTITY_MISSING`), shared identity (`AUTH_IDENTITY_SHARED`), self/final-admin and observed-version conflicts fail before external deletion. `503 ACCOUNT_AUTH_REMOVAL_PENDING` leaves a blocked checkpoint when Auth deletion is unconfirmed. `503 ACCOUNT_DELETION_PENDING` leaves it when Auth deletion succeeded but local purge failed. Explicit Retry deletion repeats the reviewed phases; no automatic or bulk deletion occurs. Contact email never selects an Auth deletion target.

Shared conversations/message senders and registration/audit actors may be null after account deletion; a missing Parent is labelled Deleted parent, cannot receive new messages and cannot be inherited by another account. Null senders display Deleted account. Participant predicates/approval and admin message-content denial remain enforced; null incoming senders use `IS DISTINCT FROM` for unread counts. Registration chains/date/reason and current transferred-owner approval remain; deleted-applicant pending requests are denied. Representative/evidence/matching snapshot email and identifying audit metadata/account target IDs are cleared. Private Parent/children/preferences/slots/shortlist/tags/drafts are removed; centres and other Parents' saves remain. Message text and shared business records are retained content.

Migration `20261023120000_account_deletion_history` was applied **only to development**, with all twelve migrations current and all sixteen application table counts/checksums preserved. Old migrations remain unchanged. Verification: 163 backend / 261 frontend / 32 rollback-only native development tests, type checks/builds and synthetic browser deletion/recovery/read-only history checks pass. Auth calls are mocked in tests; no actual Auth user deletion or production action. [Administrator accounts](ADMIN_ACCOUNTS.md#synchronized-removal--approved-23-october-2026) governs failure/privacy and export-reconciliation limits.

## Discovery and API performance reconciliation — revision 3.11, 24 October 2026

Seven current Word/PDF pairs and four reviewed diagram masters/PNG exports now describe database-only centre keywords, full eligible counts, ≤200 map items, 20-centre pages, one optional coarse-to-local expansion and flat centre-detail links. Viewport refresh retains applied geography; Search this area alone applies the panned origin. Diagram geometry and historical AI/Lab1/2 originals are preserved. Transient map DTOs introduce no persistent entity or schema change.

SRS 10.3/10.10–10.12 set P2 acceptance targets: 10,000 published synthetic centres, 10 concurrent users, p95 successful API response ≤1 s, visible map ≤3 s and uncompressed JSON ≤512 KiB. Cached geometry eliminates per-centre provider calls; map reads omit Session collections. Candidate scanning remains, so **load performance is unverified**. No database/schema/migration/production change is included. The scoped T08 coursework/NFR wording gap is closed; broader D01, human/live-provider and load acceptance remain open. See the current Discovery guide and SRS for benchmark conditions and measurement requirements. Existing 177 backend/276 frontend checks are synthetic functional evidence, not a load benchmark.

## T09 centre details contract

[Centre details](CENTRE_DETAILS.md) defines the approved independent loading/recovery contract. GET /centres/:id?includeProvider=false returns public local data immediately without provider calls; the default endpoint retains legacy enrichment. GET /centres/:id/provider-details rechecks public visibility and uses the server-held place_id only, returning snapshot, providerState and retryAvailable. States: AVAILABLE, NOT_LINKED, NOT_CONFIGURED, UNAVAILABLE; local-only linked details are NOT_REQUESTED. No provider fields are persisted. Missing linkage/configuration is distinct from a transient outage. The fast view's region is published/stored, not freshly OneMap-classified. Existing public provider-only details remain available. No schema/migration is needed.

## Device-only Browse radius centre — approved 25 October 2026

[Current discovery contract](DISCOVERY.md#device-only-radius-centre--approved-25-october-2026) supersedes earlier pan/address-origin wording: only explicit successful device location moves the radius centre. Search this area, pending-pan state and Browse address-origin selection are removed. Pan/zoom/resize/Clear retain the centre; region, radius-size and viewport clustering remain. Search Preferences travel origins are separate. Earlier coursework export wording needs scoped reconciliation; human/model/provider/performance reviews remain open. No API/schema/database/production change or T11 work.

T11 hourly-only centre writes (26 October 2026): lesson-draft and published-profile endpoints reject feePerMonth even alongside offerings. Published profiles require complete hourly subject/year/format rates; incomplete hourly-only drafts remain permitted. Legacy parsers/reads and Parent monthly-budget compatibility remain unchanged. No API time representation, database/schema or provider action changes.
