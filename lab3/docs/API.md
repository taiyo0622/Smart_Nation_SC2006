# Backend API

Centre lifecycle: [details-only registration and later lesson publication](CENTRE_REGISTRATION.md). Submit/review require identity/contact/geography/authority only. Approval sets identity/ownership without publishing an empty centre. Lesson-draft management and complete profile publication require the current ACTIVE approved owner, even before first public listing.

Current requirements: [Lab 3 copied documents](../completed-documents-ver-2/README.md) and [current feature guides](README.md). These replace conflicting historical Lab 2 examples without treating unfinished APIs/screens as completed.

## Hourly pricing and address refinement

Public discovery accepts optional `radiusKm` (integer 1–20, default 5). `region` selects the whole official region and overrides radius exclusion; it is not intersected with the old point's circle. See [Discovery](DISCOVERY.md) for response scope, cap and provider rules. This public-search change does not implicitly alter Parent matching.

Centre registration uses OneMap address selection. After approval, offered-lesson management accepts `offerings` entries `{ subject, level, tutoringType: "GROUP" | "INDIVIDUAL", hourlyRate, feeComments? }`. Years include P1–P6, S1–S5 and JC1–JC2; there is no exam-pathway field or inferred exam classification. Legacy `exam` metadata in older lesson JSON is ignored/stripped during validation, including old submitted profiles; unrelated unknown/protected fields are still rejected. Future saves omit the obsolete key without rewriting historical snapshots. Each published session includes its corresponding `tutoringType`. Academic sets are derived from the offering collection. Private lesson drafts may contain a null hourly rate and unfinished time inputs; public lesson publication cannot. Registration snapshots contain no lesson fields. The backend rechecks selected geography before draft persistence; approval remains a separate administrator action.

Preferences accept `budgetUnit: "HOURLY" | "MONTHLY"`. Existing amounts/default legacy API inputs remain MONTHLY; the new frontend explicitly sends HOURLY. Matching returns `fee`, `feeUnit` and `feeComments` for the chosen lesson; `monthlyFee` is NULL in hourly mode. Discovery's `maxFee` filter now means SGD/hour. The legacy `MONTHLY_FEE` ranking identifier remains, with the UI label Fee. See [hourly offerings](HOURLY_OFFERINGS.md) for preservation and unit rules.

`GET /api/maps/boundaries` returns the five dissolved regional GeoJSON MultiPolygon features with `source: "OneMap / URA"` and `year: 2019`. This public, rate-limited endpoint accepts no query parameters. See [region boundary implementation](REGION_BOUNDARIES.md) for live OneMap sourcing, polygon union, caching and validation.

The React frontend at `/app/` uses the bearer APIs and SDK token refresh. See [frontend setup](FRONTEND.md). `/api/config` exposes only public Supabase Auth configuration; `/api/maps/search?q=...` and `/api/maps/region?latitude=...&longitude=...` proxy OneMap without exposing its server token. Search/preference regions now use official URA values: `NORTH`, `NORTH_EAST`, `EAST`, `WEST`, `CENTRAL`; `SOUTH` is no longer a valid input. Region lookup uses OneMap's 2019 planning boundaries and a name-membership table, not local GeoJSON.

See [the stakeholder access policy](AUTHORIZATION.md) for the role/ownership matrix and token validation rules.

Run `make dev` in `lab3`. The development server is `http://127.0.0.1:3000`; routes below have the `/api` prefix. All protected routes accept `Authorization: Bearer <provider-access-token>`. Local account status, role, ownership and centre approval are checked on the server. JSON inputs use camelCase; database entity projections use snake_case. Currency is SGD; lesson times are `HH:mm` in Asia/Singapore, and event timestamps are UTC.

Unknown/protected input fields are rejected. Validation errors return HTTP 400 with `error.fields` containing field paths. Other errors include a stable `error.code`, safe message and request ID. Missing authentication is 401, wrong roles are 403, inaccessible owned records are 404, and stale/conflicting changes are 409. The frontend should keep unsaved drafts on failure and render returned strings as text.

## Authentication (UC-01, UC-02, UC-10 entry)

Default development flow: direct Supabase email/password Auth in the React frontend at `/app/auth`. Configure `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`; leave `OIDC_DISCOVERY` empty. The frontend SDK handles sign-in, signup, confirmation and automatic token refresh, then attaches bearer tokens to the APIs below. Allow the frontend confirmation URL in Supabase Authentication > URL Configuration; see [frontend setup](FRONTEND.md). Provider sign-in/signup does not automatically create a local account: explicit onboarding calls `/api/auth/register`. Public registration allows Parent and Tuition Centre roles, never Administrator. The retired `/login` page and cookie endpoints are removed; `AUTH_EMAIL_REDIRECT_URL` is no longer used.

Your existing `CLIENT_ID`, `CLIENT_SECRET`, `REDIRECT_URI`, `AUTH_ENDPOINT`, `TOKEN_ENDPOINT`, `JWKS_ENDPOINT`, and `OIDC_DISCOVERY` settings are supported. Both `/api/auth/callback` and your existing `http://localhost:3000/auth/callback` route are supported. Register the exact redirect URI at the provider and begin login using the same hostname (for your current settings, `http://localhost:3000/api/auth/begin`) so the state cookie reaches the callback. `OIDC_AUDIENCE` defaults to `authenticated` for Supabase OAuth access tokens. OIDC verifies the signature, issuer, audience, expiry and `client_id`, then retrieves verified email information through UserInfo. Login state/PKCE data lasts ten minutes in the current process; a restart requires a fresh login.

| Method | Path                                | Purpose / request                                                                                                |
| ------ | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| GET    | `/auth/begin`                       | Redirect browser to configured OIDC provider; sets HttpOnly, SameSite=Lax state cookie                           |
| GET    | `/auth/callback?code=...&state=...` | Verify cookie/state, exchange code with PKCE and validate ID-token nonce; return access token and expiry as JSON |
| POST   | `/auth/register`                    | Verified bearer plus `{ "displayName": "Alex", "role": "PARENT" }`; public roles are PARENT and TUITION_CENTRE   |
| POST   | `/auth/accept-invitation`           | Bind the verified intended provider identity to its INVITED local account                                        |
| POST   | `/auth/login`                       | Resolve the bearer into the current active local account                                                         |
| GET    | `/auth/me`                          | Current local account                                                                                            |
| POST   | `/auth/logout`                      | Revoke the current local bearer and request provider session termination                                         |

The optional legacy OAuth callback returns credentials in the HTTPS response body for API clients, never in a redirect URL. It no longer supports the retired browser test-page cookie or redirect. The React frontend uses direct Supabase password authentication independently. OAuth server consent UI is not implemented.

Without `OIDC_DISCOVERY`, direct Supabase Auth uses `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (or legacy `SUPABASE_ANON_KEY`). Provider invitations additionally require the server-only `SUPABASE_SERVICE_ROLE_KEY`. OIDC invitation/logout delegation uses these Supabase settings too. Logout reports `providerSessionEnded: false` if provider termination fails; the current bearer is still revoked locally, and the UI should clear it and retry provider logout. Existing access tokens can otherwise remain valid until expiry at Supabase, which is why local revocation is persisted.

The administrator-bootstrap CLI has been removed. Existing administrator accounts are unchanged. Later administrators are invited by an existing active administrator, never through public signup. Do not paste tokens into Git, a committed environment file or chat.

## Discovery (UC-03/04)

| Method | Path                       | Purpose                                                                                     |
| ------ | -------------------------- | ------------------------------------------------------------------------------------------- |
| GET    | `/centres`                 | Public adjustable-radius (default 5 km) or whole-region search; at most 50 combined results |
| GET    | `/centres/:id`             | Published local details, Sessions, provenance, effective approval and map link              |
| GET    | `/centres/places/:placeId` | Live provider-only place details                                                            |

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

The complete example above is for approved-owner `PUT /workspace/:centreId/profile`, not registration drafts. For `POST /workspace/drafts` and `PUT /workspace/:centreId/draft`, omit `offerings`, `sessions`, `levelsOffered`, `subjectsOffered` and `feePerMonth`. Submit only representative authority to `/submit`; the server copies a complete identity-only snapshot from the saved draft. `placeId` is optional/null for centres with no provider listing; claims retain the existing identifier. Protected ownership/approval/rating fields are rejected. Business identity/name/location changes need a new review. Approval/identity/ownership/audit commit together, preserving existing lessons and visibility. First valid lesson publication separately saves rates/Sessions/public visibility atomically. Private lesson draft changes do not publish or alter immutable submissions. A version/expected-owner conflict rejects review; last-complete-lesson deletion or a failed publication write leaves the previous public state intact.

## Conversations (UC-12)

| Method | Path                                   | Request / behaviour                                                             |
| ------ | -------------------------------------- | ------------------------------------------------------------------------------- |
| GET    | `/conversations?limit=50&offset=0`     | Participant inbox with unread count/can_send                                    |
| POST   | `/conversations`                       | Parent; `{ "centreId": "uuid" }`; opens/reuses one approved-centre conversation |
| GET    | `/conversations/:id/messages?limit=50` | Participant history, oldest-to-newest within page                               |
| POST   | `/conversations/:id/messages`          | `{ "body": "Hello", "clientSendKey": "client-generated-uuid" }`                 |
| POST   | `/conversations/:id/read`              | `{ "throughMessageId": "uuid" }`; acknowledges that viewed message              |

History returns `nextCursor: { before, beforeMessageId }`; send both query fields together to retrieve older messages. The cursor preserves PostgreSQL microseconds and the message-ID tie-breaker. Send body is 1–2,000 trimmed plain-text characters. Retrying an identical sender/key/body/conversation returns the same message with `replayed: true`; reusing a key for different content returns `SEND_KEY_CONFLICT`. New sends require active participants, current ownership and effective approval. Administrators have no message-content privilege.

## Account administration (UC-15)

| Method | Path                                    | Request / behaviour                                                                                                                                                   |
| ------ | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/admin/accounts`                       | Query `keyword`, `role`, `status`, `limit`, `offset`; safe account/registration state                                                                                 |
| GET    | `/admin/accounts/:id`                   | Selected account and registration state                                                                                                                               |
| POST   | `/admin/accounts`                       | `{ "displayName": "Alex", "contactEmail": "alex@example.com", "role": "TUITION_CENTRE" }`; provider invitation, local INVITED account                                 |
| PUT    | `/admin/accounts/:id`                   | `{ "displayName": "Alex", "contactEmail": "alex@example.com" }`                                                                                                       |
| POST   | `/admin/accounts/:id/actions`           | `{ "action": "SUSPEND" }`, `REACTIVATE`, `REMOVE` or `CHANGE_ROLE`                                                                                                    |
| POST   | `/admin/centres/:id/ownership-transfer` | `{ "applicantId": "uuid", "profile": { ...complete profile... }, "representativeName": "Alex", "authorityEvidence": "Evidence", "confirmed": true }`; new review only |

REMOVE requires `confirmed: true`; CHANGE_ROLE also requires a supported `role`. Self-removal/suspension and loss of the last active administrator are blocked. Incompatible owned/historical domain records block role changes. Suspension/removal/role changes revoke old local access tokens on subsequent requests. Reactivation does not restore old sessions. Ownership transfer keeps the old owner until an administrator accepts its registration review. Administrative writes and audit save atomically. Provider invitation is an external side effect; if a database commit fails after provider acceptance, reconcile the provider invitation before retrying, rather than assuming a distributed rollback.

## Verification

`make check` runs schema validation, type checking, local domain/HTTP/OIDC tests and production compilation. `make test-db` additionally runs the PostgreSQL/HTTP acceptance suite against DATABASE_URL using fake external gateways; all fixtures roll back. Live provider credentials, interactive login/consent and routing capabilities need separate integration verification. The test suite does not claim browser responsiveness or the SRS performance benchmarks have been measured.

### Lesson cart and child assignment extension

POST `/api/shortlist/lesson-cart` accepts `{ items: [{ sessionId, note?, replaceEntryId? }], childIds: [] }` (one to twenty distinct Sessions). It saves every lesson and merges owned child tags atomically, returning the confirmed entries. PUT `/api/shortlist/entries/:id/children` accepts `{ childIds: [] }` to replace tags on an owned lesson or historical save. Both require an ACTIVE Parent; foreign children/entries fail without partial changes. Existing list/comparison entries include private `children: [{ childId, name }]`. Child deletion removes only tag links. No inferred child backfill is performed.
