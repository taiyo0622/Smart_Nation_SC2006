# Lab 3 backend design and traceability

Centre lifecycle: [identity approval is separate from lesson publication](CENTRE_REGISTRATION.md). CentreRegistrationControl applies reviewed registration/ownership proposals without replacing offerings/Sessions or visibility. CentreProfileControl guards private lesson buffers, approve owner contact-detail edits, and lesson publication for the current approved ACTIVE owner. The contact edit updates only email, telephone, description and opening hours, preserving identity, location, ownership, approval, offerings, Sessions and visibility. First lesson publication saves offerings/Sessions/is_public atomically; review saves registration/ownership/decision/audit atomically. Boundary/control associations stay the same. The full runtime design redraw remains open.

For directory responsibilities and where to place new code, see the [directory guide](DIRECTORY_GUIDE.md).

The current agreed requirements are the [Lab 3 document copies](../reference/lab2-carryover/README.md), with [current feature guides](README.md) governing approved refinements. Copied Lab 2 drawings remain analysis references, not completed Lab 3 runtime design diagrams. Implementation coverage and unfinished frontend flows are tracked in [the feature audit](FEATURE_AUDIT.md).

The implementation maps the Lab 2 responsibility catalogue to a modular Express application in OOP TypeScript. `Application` is the Lab 3 startup class/composition root. Each boundary class receives named control objects through constructor injection. Controls coordinate use cases, repositories encapsulate shared entity reads/writes, the Database port executes parameterised SQL and transactions, and gateway interfaces isolate external providers. Composite control transitions use the Database port directly within their unit of work. Persisted entities are typed data projections in `domain/types.ts`; input records and collections are validated in `domain/validation.ts`.

```mermaid
flowchart LR
  Actor[Browser / API client] --> Boundary[Boundary classes]
  Boundary --> Control[Use-case control classes]
  Control --> Repository[Repository classes]
  Control --> UoW
  Repository --> UoW[PostgresDatabase transaction]
  UoW --> DB[(Supabase PostgreSQL)]
  Control --> Port[Identity / Places / Routing interfaces]
  Port --> Adapter[OIDC / Supabase / OneMap / Google adapters]
  Application[Application startup class] -. constructor injection .-> Boundary
  Application -. constructor injection .-> Control
```

## Analysis-to-code crosswalk

The detailed responsibility catalogue is used where the compact analysis picture simplifies or splits names. The picture's AccountCreationControl/SessionControl responsibilities are realised by `AccountControl`; its RegistrationReviewControl responsibility is realised by `CentreRegistrationControl.reviewRegistration`. The database `Session` entity means a recurring tuition lesson; provider authentication sessions are a separate concept, never lesson records.

| Lab 2 boundary            | HTTP boundary class           | Named control collaboration                                                                           | Use cases                        |
| ------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------- |
| AccountAccessView         | AccountAccessBoundary         | AccountControl; IdentityGateway                                                                       | UC-01, UC-02, UC-10 signup entry |
| DiscoveryView             | DiscoveryBoundary             | DiscoveryControl; PlacesGateway                                                                       | UC-03, UC-04                     |
| ChildProfileView          | ChildProfileBoundary          | ChildProfileControl; AccountControl                                                                   | UC-05                            |
| SearchPreferencesView     | SearchPreferencesBoundary     | PreferenceControl; MatchingControl for confirmed mode changes                                         | UC-06                            |
| MatchResultsView          | MatchResultsBoundary          | MatchingControl → TravelControl; DiscoveryControl                                                     | UC-07, UC-07a, UC-07b, UC-14     |
| ShortlistComparisonView   | ShortlistComparisonBoundary   | LessonShortlistControl; retained ShortlistControl → MatchingControl, TravelControl compatibility APIs | UC-08, UC-09; separate UC-13     |
| CentreWorkspaceView       | CentreWorkspaceBoundary       | CentreRegistrationControl; CentreProfileControl                                                       | UC-10, UC-11                     |
| ConversationView          | ConversationBoundary          | ConversationControl; AccountControl                                                                   | UC-12                            |
| AccountAdministrationView | AccountAdministrationBoundary | AccountControl; CentreRegistrationControl for transfer proposals                                      | UC-15                            |
| RegistrationReviewView    | RegistrationReviewBoundary    | CentreRegistrationControl                                                                             | UC-16                            |
| IdentityGateway           | IdentityGateway interface     | OidcIdentityGateway / SupabaseIdentityGateway                                                         | UC-01/02/10/15                   |
| PlacesGateway             | PlacesGateway interface       | GooglePlacesGateway                                                                                   | UC-03/04/07/09                   |
| RoutingGateway            | RoutingGateway interface      | OneMapRoutingGateway (default); retained GoogleRoutingGateway                                         | UC-07a/13                        |

Boundary classes provide API operations for the eventual screens; they do not pretend the frontend view objects have already been implemented. Request-specific actor/context objects are passed to methods rather than stored as shared boundary instance state. That avoids one user's state leaking into another request.

## Boundary, control and entity terminology

A boundary is an interaction point with an actor or an external system, not necessarily a TypeScript `interface` declaration. React pages provide the visual boundary; the Express `*Boundary` classes provide the server-side HTTP boundary. They decode requests, validate input, invoke controls and serialize responses. Controls own use-case decisions and coordinate transactions. Entity records such as `Account`, `ChildProfile` and `Preferences` represent domain objects; PostgreSQL stores their persistent state through repositories.

The tutorial's four layers distinguish Presentation, Business App Logic, Business Object and Persistent Data. This implementation follows the boundary-to-control direction, but represents business objects as TypeScript interfaces/records rather than concrete entity classes with methods. Interfaces disappear at runtime; they are not ORM objects. Repositories and the database adapter are persistence infrastructure, not substitutes for domain entities. Some controls operate on SQL directly inside transactions, so this is not a strict four-layer entity-class implementation. A separate entity-layer refactor would be required if that concrete class structure is a submission requirement.

Naming changes do not alter HTTP paths, payloads, token checks, stakeholder permissions or database migrations. For example, `ChildProfileBoundary → ChildProfileControl → ParentRepository → PostgreSQL` handles child-profile operations using the `ChildProfile` entity record.

## Class responsibilities and design patterns

`AccountControl` authenticates verified identity assertions, checks the current local role/status on each protected entry point and locks/rechecks the actor inside writes. It protects invitations, dependent records, last-admin status and logical removal. `ChildProfileControl` and `PreferenceControl` handle the Parent-owned aggregates. `DiscoveryControl` combines public local offerings and attributed live Places projections. `MatchingControl` implements progressive same-Session filtering and lexicographic ranking; its bounded account-owned result collection permits ordering-only requests without changing verdicts.

`TravelControl` computes the next Singapore lesson occurrence and adds the travel buffer without rounding the provider estimate; only whole minutes over the limit use a ceiling. Exact-lesson travel shares Session/origin/departure/deadline context across modes. OneMap supplies planned transit itineraries and approximate car/walking durations; returned arrival plus buffer must fit the lesson, separately from the effective-travel cap. Missing departure and unsupported/failed provider outcomes remain unavailable. `LessonShortlistControl` saves specific public active Sessions under the Parent shortlist lock, captures server-created snapshots and preserves/explicitly converts legacy centre-only saves. It compares 2–4 owned active lessons of one subject/year using current exact offerings and attributed rating, without matching or routing. The frontend `LessonShortlistContext` owns membership, a temporary cart with atomic confirmation, optional multiple-child tags/assignment drafts, filters, notes, conversion and comparison/recovery state. `shortlist_entry_children` links owned saved entries to child profiles; deleting a child removes only its tag links, not saved lessons. Stable Session IDs survive publication edits; omitted Sessions retire and public/management queries use active rows. The database enforces twenty total items, lesson uniqueness, legacy uniqueness, Session/centre references and snapshot nullness. `ShortlistControl` retains centre-based comparison/matching APIs for compatibility; its centre-only mutations do not affect lesson entries. Historical Found using values remain private annotations. See [Shortlist](SHORTLIST.md) and [Lesson comparison](LESSON_COMPARISON.md). `CentreRegistrationControl` preserves submitted snapshots and coordinates review, ownership, publication and audit. `CentreProfileControl` separates immediate offering/contact edits from identity changes requiring review. `ConversationControl` restricts content to participants and enforces sender-scoped idempotency keys.

Repository + Unit of Work ensure SQL parameterisation and atomic operations. Gateway/Adapter interfaces enable provider replacement and deterministic test doubles. Constructor dependency injection avoids global service lookup. The composition root makes collaboration explicit. TypeScript interfaces realise provider/database ports; concrete classes implement them. Arrays and Maps provide the analysis model's collections. Important public operations carry TSDoc comments with design intent/use-case IDs.

## Persistence and access control

Prisma owns schema/migration history; the runtime uses `pg` through typed repositories. The 14 domain tables follow the entity model, with a fifteenth infrastructure table containing only revoked token hashes/expiry. Access-revocation timestamps and intended invitation identities are infrastructure metadata on accounts. Expected prior ownership guards stale registration reviews.

Row Level Security is enabled without public Data API policies on application tables. Frontend data access goes through Express's guards; the configured database-owner connection serves repositories/migrations. Live ratings, route estimates, guest filters, matching results and provider snapshots remain transient. An explicit provider shortlist/claim operation may save a minimal listing reference, while academic/fee/timetable fields remain missing until supplied by reviewed/curated data.

Confirmed child deletion removes composed preferences/availability. Account removal first commits a blocked Pending deletion checkpoint, then deletes the bound Supabase Auth identity, then transactionally purges the application account/private Parent data and anonymises shared history. Successful removal leaves no account row; suspension retains it. Failed provider or purge phases keep the blocked checkpoint for explicit idempotent recovery, without a cross-system atomicity claim. Nullable SET NULL history references are introduced by the development account-deletion migration; owned centres must transfer first. Registration status is separate from account status. Effective approval derives from a current APPROVED registration, matching ownership and an active centre-role owner. Draft edits cannot mutate submitted evidence. Approved permanent account deletion is the explicit exception that redacts representative/evidence and matching account email while preserving registration chains/decisions. Review identity/ownership/decision/audit commit together; first lesson publication/Sessions/visibility is a separate transaction. Denial keeps prior published state.

Public routes exclude evidence/drafts. Administrators cannot access child profiles or message content. Suspended/removed accounts are denied; changed roles/reactivation invalidate older access tokens. Input validation rejects unknown ownership/approval/rating fields, trims text and produces field paths. SQL and provider secrets are excluded from API errors. CORS uses an explicit origin list; the single-process lab server has a bounded rate limiter. Use HTTPS termination at the production host. Multiple Node processes would need shared rate-limit/OIDC-state/result-cache storage; that topology is outside the current single-process setup.

## Interactions suitable for sequence diagrams

These names are the actual code collaborations, suitable for tracing or a debugger:

```mermaid
sequenceDiagram
  actor Admin
  participant Boundary as RegistrationReviewBoundary
  participant Control as CentreRegistrationControl
  participant Auth as AccountControl
  participant UoW as PostgresDatabase
  participant Centres as CentreRepository
  participant Accounts as AccountRepository
  Admin->>Boundary: POST decision(reason, version)
  Boundary->>Auth: authenticate(bearer), authorise(SYSTEM_ADMIN)
  Boundary->>Control: reviewRegistration(actor, id, decision)
  Control->>Auth: transaction(actor, SYSTEM_ADMIN, work)
  Auth->>UoW: BEGIN, lock/recheck actor
  Control->>UoW: lock registration, verify PENDING/version
  Control->>Centres: lock centre, check expected owner/duplicate
  Control->>Accounts: lock/check active applicant
  alt approve
    Control->>Centres: approveIdentity(reviewed identity, owner, registration)
  else deny
    Note over Control,Centres: Existing publication retained
  end
  Control->>Accounts: audit(reason, metadata)
  UoW-->>Boundary: COMMIT result (ROLLBACK on failure)
  Boundary-->>Admin: Accepted decision
```

Matching follows `MatchResultsBoundary → MatchingControl.findMatches → PreferenceControl.context → CentreRepository.publicCentres → MatchingControl.evaluateCentres/evaluateCandidate → TravelControl.computeTravel → RoutingGateway → MatchingControl.rankResults`. Candidates are all published persisted centres across Singapore; browser/device location and public discovery filters are not part of matching scope. DiscoveryControl is reused for centre-region resolution, public projection and optional per-centre snapshots, not nearby candidate selection. Without origin, TravelControl returns without a provider call. Cached ranking compares persistent catalogue projections, excluding transient OneMap enrichment, and makes no new region/routing calls. The explicit T05 journey uses ShortlistComparisonBoundary → ShortlistControl.compareLessonModes → TravelControl → OneMapRoutingGateway without representative matching, then revalidates saved settings/public Sessions. This remains a backend capability without a separate frontend travel screen. LessonShortlistContext captures historical travel annotations from PreferenceContext at queue time; existing found_contexts JSONB stores them atomically, and lesson comparison only displays them. Message sending follows `ConversationBoundary → ConversationControl.sendMessage → participant/current-status checks → idempotency lookup → message insert/conversation update → commit`.

## Requirements-to-tests traceability

| Requirements / use cases                   | Representative automated coverage                                                                                                                                                                                                                                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| UC-01/02; SRS 1.2, 2.2, 2.8–2.9            | Idempotent registration/Parent/Shortlist; no public admin role; invalid bearer; local logout revocation; signed OIDC/JWKS/issuer/audience/client validation                                                                                                                                                                    |
| UC-03/04; SRS 3.12, 4.6, 4.8               | Private targets excluded; local fields retained on fake Places failure; effective approval changes with owner status                                                                                                                                                                                                           |
| UC-04; SRS 4.1, 4.5–4.10, 4.13             | `DiscoveryBoundary`/`DiscoveryControl`, `CentreDetailsContext` and presentation helpers → `test/centre-details.test.ts` and `frontend/test/centre-details.test.tsx`: public local-only reads, server-held linkage, provider states/retry/snapshots, attribution, missing/zero values, route races and access guidance.         |
| UC-04; SRS 4.3, 4.11–4.12                  | `CentreLessonContext`/`CentreLessonTable` → `frontend/test/centre-lesson-table.test.tsx` and cart-retention case in `centre-details.test.tsx`: five-item pages, dependent full-list options, filter resets, refresh clamping and cart preservation. Equal row heights have the separately recorded synthetic browser evidence. |
| UC-05/06; SRS 5.7–5.8, 6.2–6.10            | Cross-Parent/admin denial; budget/subject/mode/origin/overlap validation; persistence; confirmed child composition deletion                                                                                                                                                                                                    |
| UC-07/07a/07b/14; SRS 7.6, 7.16, 19.2–19.8 | Same-Session proof; every early failure stage; no-origin/no routing; decimal effective time/ceiling excess; missing-last/rating ordering; cached ranking preserves counts/verdicts                                                                                                                                             |
| UC-08/09; SRS 8.2–8.9, 9.7                 | Idempotent additions, twentieth/twenty-first-entry boundary, own shortlist, 2-centre comparison, non-owned comparison rejection                                                                                                                                                                                                |
| UC-10/11/16; SRS 15.4, 16.6, 21.4–21.7     | Immutable snapshots, pending conflict, stale/duplicate decisions, Sessions/publication/audit, denied identity preservation, injected audit failure rolls back approval                                                                                                                                                         |
| UC-12; SRS 17.3–17.8                       | Reused conversation, participant-only read, send-key replay/conflict, unread/read marker precision, suspension blocks send                                                                                                                                                                                                     |
| UC-13; SRS 18.6, 18.9–18.10                | BUS rail rejection, unsupported arrival, primary mode preserved, next Singapore lesson occurrence                                                                                                                                                                                                                              |
| UC-15; SRS 20.5–20.8                       | Self-suspension blocked, suspension/reactivation, badge and send revocation, audit writes                                                                                                                                                                                                                                      |

`test/domain.test.ts` exercises pure rules. `test/oidc.test.ts` exercises signed tokens and PKCE against a local identity server. `test/backend.integration.test.ts` runs repository/control/HTTP acceptance on actual PostgreSQL, with fake external providers, an outer transaction and savepoints; it rolls back every fixture. `test/app.test.ts` covers process/database-health baseline behaviour. The preference/matching follow-up is covered by `test/matching-correctness.test.ts`, `frontend/test/preference-correctness.test.tsx`, `frontend/test/preference-ranking.test.tsx` and `frontend/test/results-presentation.test.tsx`: nationwide/no-map scope, weekday saves, comparable cache projections, representative prices/diagnostics, explicit origin actions, validation/recovery and unsaved-result warnings. Their fake-provider checks do not replace PostgreSQL or real-routing acceptance. See API.md for commands and current integration capabilities.

## Lab 3 submission crosswalk

Manual 3.1/3.2: startup class, explicit architecture, distributed controls, collection classes, persistence and access control are represented in this design and code. Manual 3.4: typed top-level declarations, imports, folder structure, use-case behaviour and TSDoc are implemented. The requested full backend extends the manual's initial implementation milestone; the manual's separate AI-only empty/TODO skeleton exercise is a distinct deliverable and is not substituted by this implemented codebase.

This code/documentation does not claim the separate 3.3.5 prompting/comparison PDF report, updated submitted UML class diagram/dialog map, all frontend screens, full browser acceptance or benchmark profile P1 measurements are finished. The implemented frontend scope includes discovery, account access, children, preferences, results, centre registration/profile/status and administrator registration review; remaining flows are in the feature audit. The manual says sequence diagrams are no longer compulsory/examinable. Supabase OAuth-server consent UI is not required by the chosen password-authentication flow. Production/provider configuration, the administrator evidence checklist and retention policy remain team decisions described in the SRS.

UC-12 frontend: ConversationProvider owns private participant inbox/thread pages, drafts, pending retry envelopes, cursor paging and read acknowledgements. App routes and the centre-details action consume it directly, without child/preference context. The backend aligns listing/thread approval predicates and assigns new sends monotonically increasing per-conversation UTC timestamps under the existing transaction lock; API timestamps retain microseconds. Existing rows/schema remain unchanged. See [Messaging](MESSAGING.md) for the contract and verification limits.

T06 automatic updates (23 October): the same ConversationProvider owns a non-overlapping visibility-aware scheduler (thread five seconds; inbox fifteen seconds; failure backoff capped at sixty seconds). ConversationBoundary exposes authenticated metadata fingerprints and forward-cursor updates; ConversationControl computes fingerprints without querying message bodies/unread counts. Message bodies are fetched only after changed metadata. Account/route cleanup aborts polling and rejects late results. Sequential catch-up retains loaded history, drafts and send envelopes, including incoming gaps around own sends. No new connection service, table, index or migration is introduced. This is periodic HTTP updating, not push or a measured performance guarantee.

T07 account administration (23 October 2026): existing AccountAdministrationBoundary/AccountControl serve context-owned Accounts UI and owned-centre transfer projections. Read-only option metadata exposes dependent role/status choices and configured invitation availability. Optional observed timestamps and owner IDs reject stale writes inside existing locks; duplicate-contact checks use the same administration lock, without schema changes. Invitation lookup/acceptance use provider-verified intended identity, not editable metadata/email. SupabaseIdentityGateway reports static configuration availability, forwards the fixed safe invitation redirect, and keeps service credentials server-side. Invitation callbacks are consumed separately from normal PKCE login. See ADMIN_ACCOUNTS.md; planned repository refactors remain separate.

T07 permanent deletion uses existing controls/repositories/gateway with three explicit phases and no tombstone account or new worker. Public onboarding shares the administration lock and revalidates fresh provider assertions before insert, preventing a pre-deletion assertion from recreating the purged identity. ConversationControl uses optional Parent/account joins while preserving owner/approval/participant restrictions. Schema changes and preservation evidence are recorded in ADMIN_ACCOUNTS.md; coursework reconciliation remains open.

## Public discovery map aggregation

DiscoveryBoundary validates `/centres/map` viewport/filter/page inputs. DiscoveryControl reads a public map projection through CentreRepository, excludes private drafts and unavailable/mismatched academic/fee/region data, classifies regions from cached boundary geometry and delegates deterministic grouping to the domain map-cluster functions. The browser receives counts/groups or minimal marker records rather than every matching centre/Session. DiscoveryProvider owns applied scope, viewport reads, membership paging, loading/retry and stale-response guards. CentreMap permits one optional region-to-nearby expansion, then opens a paged flat group list without changing the applied origin; manual zoom still changes geographic grouping. This is read-only server-side logic; OneMap supplies existing basemap/boundary/address services, not a clustering API. No new schema or provider routing call. Dataset-scale performance and SRS NFR targets remain unmeasured/deferred.

## Discovery and API performance reconciliation — revision 3.11, 24 October 2026

Seven current Word/PDF pairs and four reviewed diagram masters/PNG exports now describe database-only centre keywords, full eligible counts, ≤200 map items, 20-centre pages, one optional coarse-to-local expansion and flat centre-detail links. Viewport refresh retains applied geography; Search this area alone applies the panned origin. Diagram geometry and historical AI/Lab1/2 originals are preserved. Transient map DTOs introduce no persistent entity or schema change.

SRS 10.3/10.10–10.12 set P2 acceptance targets: 10,000 published synthetic centres, 10 concurrent users, p95 successful API response ≤1 s, visible map ≤3 s and uncompressed JSON ≤512 KiB. Cached geometry eliminates per-centre provider calls; map reads omit Session collections. Candidate scanning remains, so **load performance is unverified**. No database/schema/migration/production change is included. The scoped T08 coursework/NFR wording gap is closed; broader D01, human/live-provider and load acceptance remain open. See the current Discovery guide and SRS for benchmark conditions and measurement requirements. Existing 177 backend/276 frontend checks are synthetic functional evidence, not a load benchmark.

## T09 details state and provider isolation

[Centre details](CENTRE_DETAILS.md) governs the current cycle. A route-scoped CentreDetailsProvider owns public local/provider loading, snapshots and retry, with abort/version guards. Existing lesson, shortlist and conversation providers retain their responsibilities. DiscoveryBoundary validates an optional local-only read and a targeted provider-details route; DiscoveryControl rechecks public visibility and obtains the persisted provider reference. No provider retry writes local data, classifies regions or routes travel. Existing default details enrichment remains compatible. Local contact/timestamp fields are typed public record data; attribution is transient safe text/link data. No persistent entity/schema is added.

T09 revision 3.12 documentation/model reconciliation updates CD0/CD2, dialog map and system architecture without changing reviewed geometry. The traceability rows refer to existing automated tests and dated synthetic browser evidence; no new test run, live-provider or performance acceptance is claimed. Human/model review and D01–D03/V01–V04 remain open.

## T10 / UC-02 navigation traceability

SRS 2.6 is realised by `authDestination.ts` (strict known-route/role validation, minimal 30-minute intent), `AuthNavigationContext.tsx` (tab-scoped recovery, identity binding, abandonment and logout workflow), `RoleGate.tsx`/`AuthPage.tsx` (current ACTIVE-role continuation) and `AuthContinuation.tsx` (only necessary child/preferences setup with explicit Continue). The auth-navigation provider mounts above keyed private providers so logout errors survive cleanup. AuthContext still owns SDK/local identity cleanup; App replaces the route with public Browse. Server access/ownership/approval guards remain unchanged; no private mutation is replayed.

`test/auth-navigation.test.tsx` and `test/contexts.test.tsx` cover these rules, including malicious targets, identity changes, required setup and failed logout across remounts. The complete frontend suite has 322 passing tests; combined TypeScript checks and frontend build pass. Synthetic browser checks and live-provider limitations are recorded in AUTH_NAVIGATION.md. UC-02/dialog Word/PDF wording is updated; existing architecture/class/dialog graph relationships and reviewed geometry require no change. Human/model acceptance and D01–D03/V01–V04 remain open.

## Device-only Browse radius centre — approved 25 October 2026

[Current discovery contract](DISCOVERY.md#device-only-radius-centre--approved-25-october-2026) supersedes earlier pan/address-origin wording: only explicit successful device location moves the radius centre. Search this area, pending-pan state and Browse address-origin selection are removed. Pan/zoom/resize/Clear retain the centre; region, radius-size and viewport clustering remain. Search Preferences travel origins are separate. Earlier coursework export wording needs scoped reconciliation; human/model/provider/performance reviews remain open. No API/schema/database/production change or T11 work.

## T11 validation/time and hourly-only centre writes

SRS 13.2 is realised by context-owned child drafts, structured/indexed field errors, dynamic correction and no-write Cancel in ChildContext/ChildrenPage, retaining existing PreferenceContext validation/discard. Account/role/status changes invalidate private editor replies and confirmation state. SRS 13.4 uses timeDisplay/TimeInput across read-only schedules, summaries and native-editor previews; stored recurring times remain Singapore wall-clock values, distinct from ISO timestamps. Existing provider opening-hours prose remains unparsed.

CentreWorkspaceBoundary and CentreProfileControl validate publication with hourlyPublicationData; lessonDraftData rejects monthly new writes. Compatibility profile parsing and historical reads remain separate, with no schema/entity/migration change. `child-validation.test.tsx`, `time-display.test.tsx`, `hourly-writes.test.ts` and existing regressions supply local evidence; FRONTEND.md owns final counts/browser limits. Updated hosted acceptance fixtures were not executed. Reviewed diagram layouts and Word/PDF files are unchanged this cycle; documentation/model/human/provider/performance gates remain open.
