# Frontend implementation

See [Centre registration](CENTRE_REGISTRATION.md) for registration/review/correction, [Centre management](CENTRE_MANAGEMENT.md) for My centres and lesson editing/import, and [Hourly offerings](HOURLY_OFFERINGS.md) for prices and academic years. These feature guides own their contracts; this guide covers frontend setup, state, authentication and common UI behaviour.

Design reference: **Lab 1 revised desktop mockups**, `lab1/completed-documents/ui-mockup-new/`.
These are design references, not executable instructions. Fictional mockup centres/ratings are not inserted into the database.

## Run without Docker

In `lab3`, run `make install` once. In separate terminals:

```bash
make dev       # Start Express (3000) and React / Vite (5173) together
```

Open `http://127.0.0.1:5173/app/`. Ctrl+C stops both processes started by `make dev`; if either process exits, the other is stopped too. `make stop` stops both project servers from another terminal; `make stop-frontend` stops only Vite. An unrelated port occupant is never killed. Use `make backend` or `make frontend` when you need just one server.

`make build` builds Express and the frontend. `make start-local` serves the compiled app at `http://127.0.0.1:3000/app/`; `make start` uses encrypted `.env.production`. No separate frontend server is needed in production. `/` and `/health` remain available; the retired `/login` test page and its cookie endpoints return 404. Use `/app/auth` for login/signup.

`make test` runs backend unit/API tests, isolated PostgreSQL lesson/migration tests and frontend context tests. The isolated tests use the development-only PGlite dependency, do not load a hosted database, and do not verify multi-connection locking. `make test-db` runs the database acceptance suite with synthetic fixtures rolled back. The frontend suite uses a mock SDK/API and verifies account-role resolution, token refresh, private-state cleanup, onboarding, official-region saves and failure recovery without creating real accounts.

## Implemented screens and remaining scope

| Lab 1 screen        | Implemented slice                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 01 — map browse     | OneMap basemap, address/postal lookup, explicit candidate choice, filters, unnumbered map pins, location permission on button click, provider failures/empty state |
| 02 — centre details | Published local contact/description/offerings/timetable, Maps and Parent lesson/message guidance |
| 03 — account access | Supabase email/password signup/login, confirmation landing, explicit Parent/Centre onboarding, logout                                                              |
| 04 — children       | Create/edit/delete with explicit confirmation, subject selection, shared selected-child context                                                                    |
| 05 — preferences    | Official regions/budget/slots, validated saves, inline errors/retry/Cancel, optional address or explicit device origin, travel modes and priorities                |
| 06 — matching       | Matching cards only; concise lesson/fee/region, one ETA/rounded duration, Maps link, expandable saved settings and recovery |

Screens 09/10 (centre registration/profile workspace) and 13 (administrator registration review) are implemented at `/app/workspace`, with role-specific views. See [centre registration and review](CENTRE_REGISTRATION.md) for the flow, privacy/publication rules and testing. Screens 07/08 are implemented locally at `/app/shortlist` and `/app/shortlist/compare`: centre discovery leads to explicit lesson selection, twenty shared saved items and same-subject/year lesson comparison. [Shortlist](SHORTLIST.md) and [Lesson comparison](LESSON_COMPARISON.md) own their current contracts/evidence; development migration and native regression checks passed; human acceptance remains pending. Participant messaging is implemented at `/app/messages` and `/app/messages/:id`; [Messaging](MESSAGING.md) governs its current scope/evidence. Administrator Accounts is implemented at `/app/admin/accounts`, with intended-identity invitation/password setup at `/app/invitation`; see [administrator accounts](ADMIN_ACCOUNTS.md) for configuration and acceptance limits.

Preferences/matching were accepted on 16 October 2026 with the evidence in [Preference and ranking](PREFERENCE_RANKING.md#verification). Travel is declared in Search Preferences. Lesson comparison retains its existing table, adding historical origin/departure/duration/timestamp fields and differing-origin warnings. No separate travel screen, child selector or automatic comparison routing. OneMap estimates are used in matching with explicit planned/approximate labels; sampled live calls do not establish broad service/human acceptance.

## Context and props policy

- `AuthContext`: SDK session, current database account/role, API adapter, onboarding and logout. Refreshed sessions keep child/form state; identity changes clear private contexts.
- `DiscoveryContext`: transient guest filters (including optional keyword), address candidates, applied search point/results, pending pan and map viewport survive navigation. Search this area applies the pending view explicitly; zoom/pan/resize refresh viewport map detail after debounce without changing the applied scope. No guest filter persistence is added.
- `ChildContext`: owned child profiles, selected child, editor drafts/validation and save/delete/cancel workflow; cleared on account/role/status changes with stale-response guards.
- `PreferenceContext`: selected-child draft/saved snapshot, origin candidates, dirty/save/error state and classified matching result set/ID with ranking/stale recovery; retained across screen navigation. See [preference/matching/ranking contract](PREFERENCE_RANKING.md) for nationwide candidates independent of the map, explicit optional origins, validation/recovery, ordering-only saves and invalidation.
- `LessonShortlistContext`: shared twenty-item lesson/legacy membership, temporary cart/review/confirmation, multiple-child tag drafts and filters, subject/year/day filters, private notes/history, explicit legacy conversion, selected entry IDs, refreshed comparison, serialized writes and stale/account-safe recovery. No child/preference prerequisite or automatic matching/routing. Filters/navigation preserve selection; refresh prunes unavailable or incompatible lessons. The older `ShortlistContext`/`ShortlistToggle` remain compatibility sources and are not mounted in the current app.
- `LessonShortlistContext` captures saved travel settings at queue time, preserves them through atomic confirmation and reads historical comparison snapshots. PreferenceContext supplies saved settings and only unexpired exact-Session estimates; unsaved drafts never supply snapshot values.
- `ConversationContext`: participant inbox, paged thread histories, drafts, immutable pending sends, read acknowledgement and recovery; private scope resets on account/role/status changes. Messaging has no selected-child/preference prerequisite. Its provider owns visible thread polling every five seconds and inbox polling every fifteen seconds, with metadata checks before loading changed data, sequential forward catch-up and preserved older pages/drafts. Hidden tabs and other routes stop checks; returning triggers an immediate check. Failed cycles back off to sixty seconds with an unobtrusive recovery notice; no WebSocket or private browser-storage persistence.
- `CentreDetailsContext`: route-scoped public local-centre reads and obsolete-response cleanup.
- `CentreLessonContext`: active centre timetable, dependent subject/year/day filters and five-lesson pages; filter/Clear resets page one and refresh clamps the page. Equal-height body rows retain full notes; shared cart state stays in LessonShortlistContext.
- `CentreContext`: owned workspace, private editor, submissions/history and administrator review; shared workflow state resets on account/role/status changes. No Google location verification is added.
- Pages read their own providers directly. No Redux/Zustand, actor props or prop drilling.
- Explicit typed props exist only for provider composition and reusable leaf components (`CentreMap`, `CentreCard`, `RoleGate`, notices/headings/empty states).
- Local state is limited to a screen's form fields or display/request state that no other screen consumes. Business authorization and matching decisions stay server-side.

## Shared UI policy

Use the established soft, friendly blue/Inter system with compact labelled controls, visible keyboard focus, native controls, reduced-motion support and readable loading/empty/error states.

Collection filters offer only values present in their declared data scope, honouring other active filters when appropriate. Recover invalid selections after deletion/reload. A neutral All option is not a category; the lesson overview specifically requires one populated year. Creation/edit selectors offer all supported values, since they create new records rather than filter existing ones.

After validation, revalidate affected fields as they change. Resolved inline errors, aggregate validation banners, duplicate warnings and missing-reason messages disappear dynamically. Do not clear an unresolved network/permission error merely because unrelated text changed; clear it on actual recovery.

Preview fixtures are explicitly synthetic and cannot authenticate, grant approval or write database records. Verify responsive controls and keyboard behaviour within each affected feature; component checks do not establish whole-application acceptance.

## Authentication configuration

Reuse the server's `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (legacy anon JWT also supported). `/api/config` returns **only these intentionally public settings** and rejects secret/service-role keys. Do not create frontend `VITE_DATABASE_URL`, `VITE_MAP_API_TOKEN` or expose `.env.keys`.

The Supabase SDK automatically refreshes tokens and keeps sessions in tab-scoped `sessionStorage`. The Express API verifies every bearer and reads the role/status from PostgreSQL. Frontend role gates are guidance only; there is no separate login-test cookie flow.

`ApiClient` also handles the expiry race between reading a session and sending a request. For specific token-validation 401s it shares one SDK `refreshSession()` call between concurrent requests, then retries each request once with the current access token. It does not retry revoked sessions, onboarding or permission denials, and does not replay a mutation across logout/account switches. Invalid refresh credentials clear the tab session and private contexts; temporary provider/network outages show a retry error without discarding the session. Selected children and unsaved preferences survive successful token refresh. Refresh tokens are sent only to Supabase by its SDK, never to Express, logged, or put in `.env`. See [Supabase session refresh](https://supabase.com/docs/reference/javascript/auth-refreshsession).

In Supabase **Authentication → URL Configuration**, allow the exact frontend email-confirmation URLs you use:

- Development: `http://127.0.0.1:5173/app/auth` (or `http://localhost:5173/app/auth` if you use localhost).
- Compiled local preview: `http://127.0.0.1:3000/app/auth`.
- Production: `https://<your-domain>/app/auth`.

Frontend signup supplies its own `emailRedirectTo`; the retired `AUTH_EMAIL_REDIRECT_URL` setting is no longer used. Confirmation requires the project's email configuration/SMTP. Password-reset UI is not included yet. No real account is created automatically during tests.

## OneMap and official regions

Default/cleared discovery fits Singapore's mainland and surrounding islands. Explicit address/device searches fit their adjustable radius circle; a selected region uses its full official area instead. See [Discovery](DISCOVERY.md) for the single current search-scope contract. Lower overview zooms reuse native zoom-11 tiles with fractional fitting. `/app/` is canonical: router links include the slash, Vite/Express redirect bare `/app`, and query/hash callback state is retained. Regression checks do not imply real login or production deployment acceptance.

Discovery uses a map-first workspace with a separate desktop filter rail and a flexible canvas with OneMap's official Default basemap. Latest requested refinement: apply greyscale only to its tile layer so coloured markers and region highlights remain prominent; keep attribution unchanged. The header uses the same wide layout rather than centring the logo inside a capped container. Unnumbered blue pins retain centre names in tooltips and accessible labels. Marker activation opens a compact name/straight-line-distance summary; View centre navigates. An optional keyword field is separate from address lookup. After a user pan, Search this area applies the viewed centre with current filters/radius; results retain their prior scope until activation, and zoom refreshes clustered map detail while retaining the applied scope. Whole-region mode stays whole-region. Viewport restoration, initial fitting, popup auto-pan and resizing must not create false pending prompts or reset a user pan. Only the inner pin silhouette is rotated, leaving Leaflet's positioning transform untouched. Filters are collapsed by default in a separate rail beside the map. Opening filters narrows the desktop map without moving it down; the rail scrolls within the map height. At 900px and below, filters expand below the map. The non-modal section supports the Filters toggle, Close and Escape (restoring trigger focus); map/radius interactions leave it open. Expanding it never hides or overlaps the search-area card or pending-area action; closing preserves drafts in `DiscoveryContext`. Address candidates are selected inside the same panel. Only panel visibility is local component state; shared filters and boundaries remain provider-owned. Desktop and small-screen layouts keep map controls and OneMap attribution visible, with reduced-motion support for the panel animation.

Server credentials: `ONE_MAP_ACC_EMAIL` and `ONE_MAP_ACC_PASSWORD`, encrypted with dotenvx. The backend obtains and caches OneMap tokens automatically; renews on the next upstream request within five minutes of expiry; and retries once after token rejection. Tokens are sent only in an Authorization header to `https://www.onemap.gov.sg`. `MAP_API_TOKEN` (also accepts `ONEMAP_TOKEN`) remains a manually managed fallback only when account credentials are absent. No OneMap credentials belong in frontend environment variables. See [token renewal](ONEMAP_AUTH.md).

Public, rate-limited proxy endpoints:

- `GET /api/maps/search?q=310008`: up to ten selectable Singapore address candidates.
- `GET /api/maps/region?latitude=1.3&longitude=103.8`: planning-area name and official region; no geometry or credential returned.
- `GET /api/maps/boundaries`: five dissolved regional MultiPolygon features for map highlights; public geometry only.

OneMap's `getPlanningarea` handles point-in-polygon lookup. The implementation pins **Master Plan 2019**, a documented available dataset, and maps all 55 returned area names to `NORTH`, `NORTH_EAST`, `EAST`, `WEST`, `CENTRAL`. Membership is a string lookup, **not a local GeoJSON dataset**. Point-lookup geometry is stripped before caching. A separate runtime `getAllPlanningarea` request provides geometry that the server dissolves into five region outlines. Selecting a region highlights it on the map; All regions removes the overlay. See [region boundary implementation and verification](REGION_BOUNDARIES.md).

Both discovery and matching derive centre regions from their coordinates. Unknown or failed lookups remain unavailable and never pass a region constraint; public responses show a region-provider warning. Existing stored centre labels are not automatically rewritten. Point results are cached for 24 hours, address searches for five minutes, with a 500-entry cap and eight-second request timeout. Database geographic metadata can be backfilled later if needed.

The new region migration refuses to run if any saved centre or preference still uses `SOUTH`; South is not renamed to North-East. Review legacy data geographically before retrying. Apply with `npm exec dotenvx -- run -f .env -- prisma migrate deploy` in development and `make db-deploy` in production.

Sources: [OneMap planning-area API](https://www.onemap.gov.sg/apidocs/planningarea), [OneMap Search](https://www.onemap.gov.sg/apidocs/search), [OneMap basemap](https://www.onemap.gov.sg/docs/maps/), [URA region definitions](https://eservice.ura.gov.sg/reis/dataDictionary), [URA Master Plan 2019 map](https://www.ura.gov.sg/-/media/Corporate/Planning/Master-Plan/MP19writtenstatement.pdf).

The dev-only `/app/dev-preview/lesson-shortlist.html` exercises the real lesson pages/providers with explicitly synthetic in-memory data; `?state=empty`, `?state=error` and `?state=full` cover recovery/capacity states. It creates no accounts or database records.

The cart uses `LessonCart.tsx` with the existing typography/palette and scoped `styles.lesson-cart.css`. `Add lesson` queues only; the bottom bar opens a native modal review, applies selected children to all pending lessons, and confirms one atomic request. `ChildLessonFilter` and `LessonChildTags` consume provider state. Comparison guidance has its own action row below filters. Development-only previews: `/app/dev-preview/lesson-shortlist.html` and `/app/dev-preview/lesson-cart-states.html` (eight interaction states). No new UI library or persistence of private drafts in browser storage is introduced.

T07: AdminAccountsProvider owns collection filters/options/pagination, selected account, contact/invitation drafts, lifecycle/transfer confirmations and recovery. Its keyed account/role/status scope clears private state on access changes and rejects late responses. InvitationProvider separately owns verified invitation lookup, memory-only password/confirmation, password-then-activation and lost-response recovery. Startup strips invitation URL credentials synchronously before config/network work and uses the SDK setSession exception on /app/invitation; other auth routes retain PKCE. Admin Accounts and invitation screens reuse current design tokens and have no child/preference prerequisite. Development-only synthetic preview: /app/dev-preview/admin-accounts.html (?state=invitation, error or empty). No real email or account is created by previews.

Accounts removal confirmation includes permanent application/Auth/private-data deletion and retained anonymised shared history. Pending provider/purge or uncertain network outcomes refresh reads without replay; the REMOVED checkpoint is labelled Pending deletion with a confirmed Retry deletion. `{deleted:true,accountId}` clears the account row/selected drafts/detail/confirmation and avoids reloading a deleted account. A lost successful response followed by a missing account clears stale private detail without claiming an unreceived provider response. Missing Parent conversations show Deleted parent without a composer, and null message senders show Deleted account. Synthetic previews: `admin-accounts.html?state=removal-pending` and `messages.html?role=centre&state=deleted-parent`; neither accesses real accounts/providers/databases.

## T07 account detail navigation and coursework reconciliation 23 October 2026

Approved scope: remove the Accounts registration summary column; View opens `/app/admin/accounts/:id` with contact/access controls, relevant centre registrations and ownership transfer. Keep provider-owned list filters/results on return and recover direct links safely. Public signup remains Auth-only until verified role/profile onboarding; no roleless application row or schema change is introduced. Centre application review remains a separate queue. Reconcile affected existing Word/PDF and diagram wording with this journey, invitations and permanent deletion with anonymised shared history, preserving reviewed geometry, Lab1/2 and genuine historical AI exchanges. No database/provider or production action is part of this scope.

T07 account navigation and revision 3.10 reconciliation (24 October 2026): View opens a dedicated account page with contact/access controls and centre registrations; the Accounts table has no registration summary column. Public incomplete signup remains Auth-only. Provider-owned filters/loaded results survive Back. 263 frontend tests and frontend type checks/build pass. Seven Word/PDF pairs, nine diagram masters/PNG exports and six embedded figures are reconciled with intended invitations and permanent deletion/anonymised history; all fifteen master geometries and historical AI/Lab1/2/migrations are preserved. 129 pages rendered; scoped T07 export follow-up is closed. Earlier native/provider-mock evidence is not a new live verification; actual provider delivery/deletion and human acceptance remain open. No database/schema/migration, provider or production action in this cycle.

The public Browse route uses `/centres/map` for published database centres only. Centre keyword is first and matches name/address/postal data without OneMap suggestions. Move search area is an explicit optional lookup; Search centres never submits that lookup. DiscoveryProvider owns cluster membership, page/selection/retry state and stale-response guards. CentreMap renders region/grid groups and minimal centre markers; A large, dispersed region group can zoom once to nearby groups; any nearby group opens DiscoveryClusterPanel directly: a non-modal, scrollable 20-centre list with direct detail links, paging and keyboard close/focus restoration. No accordion or repeated zoom chain. Counts cover the full applied scope, not just the returned markers or current page. No centre/location cards are rendered below the map.

## Discovery and API performance reconciliation — revision 3.11, 24 October 2026

Seven current Word/PDF pairs and four reviewed diagram masters/PNG exports now describe database-only centre keywords, full eligible counts, ≤200 map items, 20-centre pages, one optional coarse-to-local expansion and flat centre-detail links. Viewport refresh retains applied geography; Search this area alone applies the panned origin. Diagram geometry and historical AI/Lab1/2 originals are preserved. Transient map DTOs introduce no persistent entity or schema change.

SRS 10.3/10.10–10.12 set P2 acceptance targets: 10,000 published synthetic centres, 10 concurrent users, p95 successful API response ≤1 s, visible map ≤3 s and uncompressed JSON ≤512 KiB. Cached geometry eliminates per-centre provider calls; map reads omit Session collections. Candidate scanning remains, so **load performance is unverified**. No database/schema/migration/production change is included. The scoped T08 coursework/NFR wording gap is closed; broader D01, human/live-provider and load acceptance remain open. See the current Discovery guide and SRS for benchmark conditions and measurement requirements. Existing 177 backend/276 frontend checks are synthetic functional evidence, not a load benchmark.

## T09 centre details

[Centre details](CENTRE_DETAILS.md) owns the current local-only journey. CentreDetailsProvider reads published local centre data and rejects stale responses. The Hallmark layout shows centre identity/contact, local description and the full-width lesson timetable. Google Places details, provider-only listings, ratings/reviews and provider retry have been retired. Approved owners edit only contact email, telephone, description and opening hours through a separate centre-scoped route; name and address are read-only, while business identifier and representative authority are absent. Explicit Open in Google Maps remains a URL action; OneMap remains available for location and travel.

## T10 authentication navigation

[Authentication navigation](AUTH_NAVIGATION.md) owns the approved return/setup/logout contract. A dedicated context retains only validated, expiring tab-scoped intent, binds it to the resolved account and clears on logout/identity change/abandonment. Existing private providers and role/server guards remain authoritative. Use existing component styling, not a new page design. AuthNavigationProvider mounts above keyed private providers, retaining logout progress/failure guidance through their cleanup remounts. AuthContinuation provides explicit prerequisite/Continue/Cancel guidance; dirty preferences block Results continuation. Local evidence: 322 frontend tests, combined TypeScript checks, frontend build and scoped synthetic browser checks. UC-02/dialog Word/PDF wording is reconciled; T11 and human/model/provider acceptance reviews stay open.

## Device-only Browse radius centre — approved 25 October 2026

[Current discovery contract](DISCOVERY.md#device-only-radius-centre--approved-25-october-2026) supersedes earlier pan/address-origin wording: only explicit successful device location moves the radius centre. Search this area, pending-pan state and Browse address-origin selection are removed. Pan/zoom/resize/Clear retain the centre; region, radius-size and viewport clustering remain. Search Preferences travel origins are separate. Earlier coursework export wording needs scoped reconciliation; human/model/provider/performance reviews remain open. No API/schema/database/production change or T11 work.

## T11 validation, cancellation and time display — approved 26 October 2026

ChildContext owns child editing drafts, typed validation errors, pending requests and cancellation. Show adjacent accessible errors for name/level/subjects, including indexed server subject errors; retain drafts on failure and clear corrected errors dynamically. Unknown/unmapped failures retain general guidance. Validate before submit without silently disabling Save for missing subjects. Cancel restores the current persisted edited child, or a blank new profile, clears editing errors and writes nothing; deletion confirmation remains separate. Changing account, role or status clears private editor state and deletion confirmation; stale replies cannot restore it. Inactive accounts cannot start another child edit request. Saved-preference subject conflicts are associated with the subjects group and clear when corrected.

Preferences already owns typed errors/dynamic correction and no-write Cancel; preserve it and verify regression. Display schedules and historical availability/departure values through one deterministic 12-hour AM/PM formatter (midnight/noon included), accepting API HH:mm or stored HH:mm:ss without altering values. Native time controls retain machine values and show an associated AM/PM preview, rather than depending on browser locale. Timestamp displays use explicit Singapore timezone/12-hour format. No routing, matching, save replay or time-zone conversion of recurring local lesson times.

Reuse existing Hallmark typography/palette/form and notice styles; preserve centre-details equal-height rows and five-lesson pagination, shortlist/cart/comparison and auth context behaviour. Update focused guides before code. SRS 13.2/13.4 and UC-06 already govern validation, cancellation and formatting; any coursework wording follow-up remains separately tracked. No schema/migration or production work. Synthetic tests/browser fixtures, human and live-provider acceptance remain separate.

Local verification — 26 October 2026: **342 frontend tests and 186 backend tests pass**, together with backend/frontend TypeScript checks and both production builds. Child tests cover adjacent/indexed server errors, dynamic correction, unknown-error retry, saved-preference subject conflicts, no-write Cancel, explicit deletion, account switches and same-account suspension with late replies. Time tests cover midnight/noon, stored seconds, invalid values, Singapore timestamps and preserved machine input values/descriptions. Existing preference validation/Cancel, auth, shortlist/comparison and centre workflows remain regression coverage.

Synthetic browser checks confirm local/server child errors, dynamic correction, no-write Cancel and keyboard focus. Child-form errors and centre timetable render without root overflow at 320/375/414/768px; each five-row timetable page retains equal row heights with AM/PM times. The synthetic preview is `dev-preview/child-validation.html`, with labelled control states and optional error/server/loading scenarios; it makes no real account/database/provider calls. Prior browser evidence remains distinct from the final automated run. Hosted PostgreSQL acceptance was explicitly disabled; the native fixture was updated for hourly-only publication but not executed. Live-provider/human/model/performance and D01–D03/V01–V04 reviews remain open. No schema/migration or production change.

## Parent navigation, child bar and child profiles — 30 October 2026

The Parent menu is **Find centres · Results · Shortlist · Messages**. Children and Search Preferences keep their routes (`/children`, `/preferences`) but are no longer tabs. They are reached from the child bar, which matches the Lab 3 dialog map's transitions (`manageChildren`, `changePreferences`, `reviewMatches`).

- **Child bar** (`SearchProfileBar`, shown on Find centres, centre details and Results): the selected child, their saved search settings as tags, and **Edit preferences**. The child dropdown also lists **＋ Add a child** (`/children?add=1` opens the add form) and **Manage children**. It reads saved, not draft, preferences through `useOptionalPreferences`, and is hidden on Children, Preferences, Shortlist and Messages. Results no longer repeats the settings.
- **Preferences** has its own child switcher (`ChildSwitcher`), locked while edits are unsaved.
- **Results first-time guide:** with no child, Results shows a three-step guide (add child → set preferences → see matches) with **Add your child**; with a child but no preferences, it shows step 2 with **Set up preferences**.
- **Back to Results:** Shortlist has **Back to results**. A subject/year group matching the current search has **Find more in Results**. Compare has **Find more lessons in Results** when fewer than four lessons are compared.
- **Children page:** the add/edit form opens only on **Add child** or **Edit** (and automatically when there are no children). After adding a child, a next-step card leads to their preferences, and each child card has **Search preferences**.
- **Primary subjects:** P1–P6 children, centre listings and the Find centres subject filter allow only English, Mathematics, Science, Chinese, Malay and Tamil (`subjectsForLevel` in `src/domain/types.ts`). The server rejects other subjects for primary-level children and when centres publish lessons; older stored listings still read and display.
