# Backend API

The React frontend at `/app/` uses the bearer APIs and SDK token refresh. See [frontend setup](FRONTEND.md). `/api/config` exposes only public Supabase Auth configuration; `/api/maps/search?q=...` and `/api/maps/region?latitude=...&longitude=...` proxy OneMap without exposing its server token. Search/preference regions now use official URA values: `NORTH`, `NORTH_EAST`, `EAST`, `WEST`, `CENTRAL`; `SOUTH` is no longer a valid input. Region lookup uses OneMap's 2019 planning boundaries and a name-membership table, not local GeoJSON.

See [the stakeholder access policy](AUTHORIZATION.md) for the role/ownership matrix and token validation rules.

Run `make dev` in `lab3`. The development server is `http://127.0.0.1:3000`; routes below have the `/api` prefix. All protected routes accept `Authorization: Bearer <provider-access-token>`. Local account status, role, ownership and centre approval are checked on the server. JSON inputs use camelCase; database entity projections use snake_case. Currency is SGD; lesson times are `HH:mm` in Asia/Singapore, and event timestamps are UTC.

Unknown/protected input fields are rejected. Validation errors return HTTP 400 with `error.fields` containing field paths. Other errors include a stable `error.code`, safe message and request ID. Missing authentication is 401, wrong roles are 403, inaccessible owned records are 404, and stale/conflicting changes are 409. The frontend should keep unsaved drafts on failure and render returned strings as text.

## Authentication (UC-01, UC-02, UC-10 entry)

Default development flow: direct Supabase email/password Auth. Configure `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `AUTH_EMAIL_REDIRECT_URL` (development: `http://localhost:3000/login`); leave `OIDC_DISCOVERY` empty. The browser page is `GET /login`; same-origin JSON operations are `POST /login/password` and `POST /login/signup` with `{email,password}`, `GET /login/session`, `POST /login/register` with `{displayName,role}`, and `POST /login/logout`. All browser POST operations require a matching Origin header. Signup needs at least eight password characters; provider settings may require more. Signup responds generically without revealing whether an email is registered. Confirm email at Supabase and explicitly sign in afterward. Browser sessions use short-lived HttpOnly/SameSite cookies, do not persist refresh tokens, and require another login after expiry. Confirmation fragment credentials are discarded on the landing page. Password reset and automatic session refresh are not implemented by this test page.

Allow `AUTH_EMAIL_REDIRECT_URL` in Supabase Authentication > URL Configuration. Provider sign-in/signup does not automatically create a local account; the explicit onboarding form reuses verified account registration. Passwords are forwarded to Supabase and never logged or stored by the application. Bearer-token APIs below remain available for a separate frontend.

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

The legacy OAuth callback returns credentials in the HTTPS response body for API clients, never in a redirect URL; the browser test flag stores them in an HttpOnly cookie. The frontend can complete provider login independently and call the same bearer endpoints. OAuth server consent UI is not implemented; use direct password mode for the login page.

Without `OIDC_DISCOVERY`, direct Supabase Auth uses `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (or legacy `SUPABASE_ANON_KEY`). Provider invitations additionally require the server-only `SUPABASE_SERVICE_ROLE_KEY`. OIDC invitation/logout delegation uses these Supabase settings too. Logout reports `providerSessionEnded: false` if provider termination fails; the current bearer is still revoked locally, and the UI should clear it and retry provider logout. Existing access tokens can otherwise remain valid until expiry at Supabase, which is why local revocation is persisted.

Initial administrator setup is a deployment CLI operation, never public signup:

```bash
read -s "BOOTSTRAP_ADMIN_TOKEN?Paste a verified provider access token for an unregistered identity: "
echo
export BOOTSTRAP_ADMIN_TOKEN
make admin-bootstrap
unset BOOTSTRAP_ADMIN_TOKEN
```

This command refuses to run if an administrator has already been provisioned. Later administrators are invited by an existing active administrator. Do not paste a token into Git, a committed environment file or chat.

## Discovery (UC-03/04)

| Method | Path                       | Purpose                                                                        |
| ------ | -------------------------- | ------------------------------------------------------------------------------ |
| GET    | `/centres`                 | Public search within 5 km; at most 50 local/provider markers combined          |
| GET    | `/centres/:id`             | Published local details, Sessions, provenance, effective approval and map link |
| GET    | `/centres/places/:placeId` | Live provider-only place details                                               |

Search query fields: `latitude`, `longitude` (Singapore defaults), `location` (place name/postal code, resolves through Places), `keyword`, `level`, `subject`, `region`, `maxFee`. Unknown offerings fail explicitly selected offering filters. Private drafts and registration evidence are excluded. Results include `providerState` and recovery information; failed live data does not erase available local offerings. A provider-only result has `placeId`; its transient matching ID is not a saved database reference. Use the place shortlist/claim endpoints to save a reference.

Configure `GOOGLE_MAPS_API_KEY` with Places API (New) and Routes API enabled. No ratings are persisted as authoritative local values or writable through centre endpoints. Missing credentials leave local/curated discovery usable and live fields explicitly unavailable.

## Parent profiles/preferences/matching (UC-05/06/07/14)

| Method | Path                                     | Request / response                                                                                                                 |
| ------ | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/children`                              | Own profiles                                                                                                                       |
| POST   | `/children`                              | `{ "name": "Jamie", "level": "P3", "subjects": ["MATHEMATICS"] }`                                                                  |
| PUT    | `/children/:id`                          | Same academic shape; removing a subject used by preferences is blocked                                                             |
| DELETE | `/children/:id`                          | `{ "confirmed": true }`; deletes composed preferences/slots too                                                                    |
| GET    | `/children/:id/preferences`              | Saved preference aggregate                                                                                                         |
| PUT    | `/children/:id/preferences`              | Full preference shape below; atomically replaces availability                                                                      |
| PATCH  | `/children/:id/preferences/priorities`   | `{ "rankingPriorities": ["RATING", "MONTHLY_FEE"] }`; ordering-only change                                                         |
| PATCH  | `/children/:id/preferences/primary-mode` | `{ "mode": "BUS", "confirmed": true, "searchArea": { "latitude": 1.3521, "longitude": 103.8198 } }`; saves and runs fresh matching |
| GET    | `/children/:id/matches`                  | Area query (`latitude`, `longitude`, optional `location`); classified/ranked candidates and context                                |
| POST   | `/children/:id/matches/rank`             | `{ "resultSetId": "<matching response UUID>" }`; reapplies saved priorities without reclassification                               |

```json
{
  "subject": "MATHEMATICS",
  "budget": 300,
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

For no-travel matching use `origin: null` and omit ranking priorities to get `MONTHLY_FEE`. Omitted priorities with an origin default to `TRAVEL_TIME, MONTHLY_FEE`. Comparison modes default to `PUBLIC_TRANSPORT, CAR, BUS`. `DELETE /children/:id/preferences/origin` atomically removes the origin/travel constraints and TRAVEL_TIME ranking, retains other priorities (or MONTHLY_FEE if none remain), and returns fresh matching. It accepts an optional search-area query. In full preference saves, explicitly supplied priorities must be valid for the supplied origin. Priority-only updates preserve classified results; changing actual matching constraints makes them stale. Result sets are private to the account/child, retained in bounded memory for ten minutes, and invalidated by changed matching context or offerings; expiry/restart returns `RESULTS_STALE` and requires fresh matching.

Failure categories follow the dictionary exactly: TIME_SLOT_UNAVAILABLE, LEVEL_NOT_OFFERED, SUBJECT_NOT_OFFERED, REGION_NOT_PREFERRED, OVER_BUDGET, TRAVEL_TIME_EXCEEDED, TRAVEL_TIME_UNAVAILABLE. Every condition must pass for one Session. Provider-only candidates without timetable data fail at the time-slot stage. Matches/non-matches rank separately; unknown values sort last and centre ID breaks ties.

## Shortlist and comparison (UC-08/09/13)

| Method | Path                         | Request / behaviour                                                                                                                |
| ------ | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/shortlist?childId=...`     | Own saved references; current matching when child context supplied                                                                 |
| PUT    | `/shortlist/:centreId`       | Idempotent add; maximum ten                                                                                                        |
| PUT    | `/shortlist/places/:placeId` | Retrieve live details, save a local reference and shortlist it atomically                                                          |
| DELETE | `/shortlist/:centreId`       | Idempotent remove                                                                                                                  |
| POST   | `/shortlist/compare`         | `{ "childId": "uuid", "centreIds": ["uuid", "uuid"] }`; 2–4 owned entries                                                          |
| POST   | `/shortlist/compare-modes`   | `{ "childId": "uuid", "centreIds": ["uuid"], "modes": ["PUBLIC_TRANSPORT", "BUS"] }`; one public centre or 2–4 shortlisted centres |

A saved provider reference requires a name, address, six-digit postal code and coordinates; missing identity/location fields return `PLACE_INCOMPLETE`. Missing offerings stay missing. Centre comparison returns columns and IDs with the lowest available fee, highest available rating and shortest available primary-mode time. Mode comparison uses the same representative Session/origin/arrival time for each mode, reports buffer/effective times, and never changes the saved primary mode. Without an origin it returns Add origin/no routing.

The reference occurrence is the next lesson occurrence in Asia/Singapore. The Google adapter honours arrival-time semantics for transit only. CAR/WALKING return `UNSUPPORTED_TIMING`; BUS outcomes containing rail or unverifiable transit are rejected. Each Google request has a ten-second timeout. Successful mode estimates survive failures in other modes. Do not interpret an unavailable integration as a successful route.

## Centre workspace and review (UC-10/11/16)

| Method | Path                                       | Role / request                                                                                                            |
| ------ | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/workspace`                               | Centre representative; own drafts/listings/applications                                                                   |
| POST   | `/workspace/drafts`                        | Centre; `{ "profile": { ... } }` for a new target; optional `centreId` or provider `placeId` to claim an existing listing |
| PUT    | `/workspace/:centreId/draft`               | Centre; incomplete editable profile shape                                                                                 |
| POST   | `/workspace/:centreId/submit`              | Centre; `{ "representativeName": "Alex", "authorityEvidence": "Authority evidence/reference" }`                           |
| GET    | `/workspace/registrations/:registrationId` | Centre; own snapshot, decision and own history                                                                            |
| PUT    | `/workspace/:centreId/profile`             | Approved active owner; complete shape, unchanged reviewed identity                                                        |
| GET    | `/admin/registrations?limit=50&offset=0`   | Administrator; pending queue                                                                                              |
| GET    | `/admin/registrations/:id`                 | Administrator; evidence and decision history                                                                              |
| POST   | `/admin/registrations/:id/decision`        | Administrator; `{ "decision": "APPROVED", "reason": "Reviewed evidence", "version": 1 }`                                  |

Complete profile example (required before submission/publication):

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
  "feePerMonth": 200,
  "sessions": [
    {
      "day": "MONDAY",
      "startTime": "15:00",
      "endTime": "16:00",
      "level": "P3",
      "subject": "MATHEMATICS"
    }
  ]
}
```

`placeId` is optional/null for centres with no provider listing. Submitting a claim draft must include the target's provider placeId. Protected ownership/approval/rating fields are rejected. Sessions must use offered levels/subjects. Business identity, name, placeId or physical address/location changes go through draft + submission + a new review; published contact/fee/timetable edits can save immediately. Later draft edits never alter pending snapshots. One pending application per centre; denial retains earlier publication and resubmission preserves decision history. A version or expected-owner conflict rejects the whole review. Approval, sessions, ownership and audit commit together.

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
