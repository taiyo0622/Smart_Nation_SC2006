# Remaining task priorities

Planning baseline: 15 October 2026; preference/matching acceptance updated 16 October 2026. Based on the current-working-tree [feature audit](FEATURE_AUDIT.md) and [current feature guides](README.md). This document orders unfinished work; it does not change requirements or authorise implementation.

Follow [WORKFLOW.md](../../WORKFLOW.md) for every selected cycle: review together → identify and agree documentation differences → complete the documents → implement the agreed scope → verify and close. Preserve the Lab 2 originals. Recheck the implementation when starting a task because this backlog is a dated snapshot.

## How to read the priorities

- **P1 — first:** correctness problems in an existing core flow, or missing required end-to-end workflows.
- **P2 — next:** remaining completeness and usability gaps. These remain required, not optional.
- **Release/submission gate:** evidence or deliverables needed before claiming the relevant milestone complete. These run alongside feature cycles, not only after them.

The order below considers dependencies as well as priority. A backend API existing is not the same as a usable screen; an untested integration is not necessarily an unimplemented feature. No new effort estimates, deadlines or owners are assumed.

## Ordered implementation backlog

Completed locally: T01 preference/ranking correctness, T02 matching presentation, T12 details-only registration with approval before lessons, and T13 rejected-registration correction. Current contracts/evidence are in [Preference and ranking](PREFERENCE_RANKING.md), [Registration](CENTRE_REGISTRATION.md) and [Management](CENTRE_MANAGEMENT.md). **T02 was accepted by Shawn on 16 October 2026 and is closed.** T03 Shortlist was accepted by Shawn on 16 October 2026 and is closed. The approved T04 cycle now uses a lesson shortlist and same-subject/year lesson comparison; implementation and local regression checks are complete; development migration is applied; user acceptance remains pending. The approved T05/R01 preference/matching and historical-snapshot scope is implemented; its standalone UC-13 UI remains deferred. T06 messaging is implemented with local/native verification; its human-account acceptance remains pending. T07 is implemented with local/native verification; invitation delivery configuration and human acceptance remain open. T08 discovery interactions are implemented and locally verified; human/live-provider acceptance remains open. T09 centre details and T10 authentication navigation are implemented locally within their recorded limits; T11 is implemented locally within its recorded scope; acceptance and documentation gates remain open.

| Order / ID | Priority | Task                                                 | Current gap                                                                             | Dependency                                                                                           |
| ---------- | -------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 1 / T01    | Done     | Correct preference defaults and ranking-only updates | Implemented; local automated verification passed                                        | None                                                                                                 |
| 2 / T02    | Done     | Complete matching results and explanations           | Implemented, locally tested and accepted 16 October 2026                                | T01 for stable result-set handling                                                                   |
| 3 / T03    | Done     | Build Shortlist                                      | Implemented, tested and accepted 16 October 2026                                        | Shared Parent list; independent subject/day filters                                                  |
| 4 / T04    | P2       | Build lesson comparison                              | Implemented and locally tested; development migration applied; user acceptance pending  | T03                                                                                                  |
| 5 / T05    | P2       | Build transport comparison                           | Scoped preferences/matching and snapshot UI implemented; full UC-13 UI deferred         | T02; R01 capability review; T04 if entered through centre comparison                                 |
| 6 / T06    | P1       | Build Parent/centre messaging                        | Implemented and locally/native-tested; human acceptance pending                         | Existing auth, ownership and approval rules; can move earlier than T04/T05 if agreed                 |
| 7 / T07    | P1       | Build administrator account management               | Implemented; local/native verification passed                                           | Invitation delivery/configuration and human acceptance remain open; coursework reconciled at revision 3.10 |
| 8 / T08    | P2       | Complete discovery interactions                      | Implemented locally: device-only radius centre, viewport clusters, marker summaries and keyword     | Human/live-provider acceptance remains open; see Discovery                                            |
| 9 / T09    | P2       | Complete centre details                              | Implemented locally: contact/provenance, external map and independent provider retry                 | Human/live-provider acceptance remains open; see Centre details                                                    |
| 10 / T10   | P2       | Resume protected actions after login                 | Implemented locally; human/live-provider acceptance open                        | Reuse existing auth/context cleanup                                                                  |
| 11 / T11   | P2       | Unify validation, cancellation and time display      | Implemented locally: child/preference validation and Cancel, shared AM/PM display | Coordinate shared API error contract across affected screens                                         |

The implemented discovery → lesson save → comparison, messaging and account workflows retain their recorded verification limits. Local implementation does not close human, provider, performance or production acceptance gates.

### T01 — Preference and ranking correctness

Status: **implemented; local automated verification passed**. See [Preference and ranking](PREFERENCE_RANKING.md) and [verification limits](FEATURE_AUDIT.md#verification-status). Real-provider/browser acceptance remains separate; this status does not close V01–V04.

References: audit G01/G02; UC-06/14; SRS 19.5, 19.7–19.8.

- Keep the current result set, its ID and stale state in a context provider. Wire priority-only changes to the existing priority PATCH and cached ranking operation rather than a full rematch.
- Apply Fee without an origin and Travel time → Fee with an origin only when the user has not explicitly chosen priorities. Removing the origin must remove Travel time and fall back to Fee if nothing remains.
- Accept when a ranking-only change preserves verdicts/reasons and makes no new routing/classification requests. Eligibility changes must rematch; expired/stale results must have an explicit recovery path. Test child switching and origin removal.

### T02 — Matching results presentation

Status: **implemented, locally tested and accepted by Shawn on 16 October 2026; cycle closed**. Contract and evidence: [Preference and ranking](PREFERENCE_RANKING.md#matching-results-presentation). The reviewed follow-up fixes passed 150 frontend tests and 75 backend non-database tests, type checks and production builds. Personalised matching is nationwide and independent of current/map location, with optional explicit origin only; cache, save/navigation, validation/recovery and lesson/travel explanations were corrected. Synthetic desktop/narrow browser checks covered presentation and validation recovery. Live-account/provider acceptance and D01/V01–V04 remain separate. Travel implementation remains a separate T05/R01 cycle. No other backlog task is authorised.

References: audit G03; UC-07/07a/07b/14; SRS 7.7–7.9, 7.13–7.15, 7.17, 19.6.

- Current presentation refinement: show matching centres only, essential lesson/fee/region/rating information, one ETA and rounded route duration with an explicit Google Maps link. Rejected groups and buffer/limit diagnostics remain API-only; saved constraints are expandable.
- Render server-supplied explanations/no-match guidance and purposeful missing-preference actions. Distinguish unavailable values from zero or success; do not recreate matching logic in the frontend.
- Accept when users can explain a verdict from the displayed lesson/preferences and unavailable/empty/error states are covered by tests.

### T03 — Shortlist

Status: **implemented, tested and accepted by Shawn on 16 October 2026; cycle closed**. Contract and verification: [Shortlist](SHORTLIST.md). Shared capacity is twenty, subject/day filters are independent of child/preferences, and private historical tags explain saves. Final checks: 185 frontend / 91 backend non-database / 20 rollback-only PostgreSQL tests, type checks, Prisma validation, builds and synthetic desktop/narrow browser checks passed. The development context-column and twenty-entry trigger migrations were applied. Human-account browser/live-provider/production acceptance remains separate.

References: UC-08 and UC-04 extensions.

- Add a context-backed Parent-account shortlist, results/details add-remove controls and saved-list screen over the existing APIs. The approved twenty-entry limit is account-wide; Shortlist ignores child/preferences and offers independent subject/day filters.
- Accept when duplicate protection, the twenty-entry limit, subject/day filtering, historical source tags/deduplication, capacity messaging, empty/loading/retry states and removal work. Switching child/account or logging out must not expose stale private entries; server ownership remains authoritative.

### T04 — Lesson comparison

References: UC-09; [approved lesson comparison](LESSON_COMPARISON.md). The 18 October cycle also replaces T03 centre-only saves with specific lesson slots, preserving historical saves. Implementation includes the approved cart, multiple-child tags and child filters. Local and native checks pass and development migrations are applied; cart/tag and corrected travel/comparison Word and diagram reconciliation is complete at revision 3.8; user acceptance and broader D01 remain pending.

- Finish and verify selection of 2–4 owned active lesson entries of the same subject/year and the comparison screen using the new lesson API.
- Accept when selection limits, refreshed current context, known-value highlights and unavailable fields are clear. Keep hourly/monthly units explicit; do not compare incompatible prices as equivalent or borrow another lesson's price.

### T05 — Transport comparison

Status: **scoped implementation complete locally on 20 October 2026; human acceptance pending; standalone UC-13 UI deferred**. Default routing is OneMap with saved departure readiness, planned transit itineraries and explicitly approximate car/walking estimates. The corrected UI scope keeps travel inputs in Search Preferences and historical travel snapshots in the existing lesson comparison table, with warnings for different origins. No separate transport page or mode-confirmation UI is provided; backend mode APIs remain available. Full standalone UC-13 UI is outside this corrected scope. See [current travel contract](API.md#departure-aware-travel-contract-t05).

References: UC-07a/13; SRS 7.3/18.1–18.10 with the agreed planning-policy refinement. Synthetic checks, native rollback-only acceptance, desktop/320px browser checks and four new public-coordinate live calls are recorded separately in API.md. Four-mode provider-arrive-by support is not claimed. The departure migration was applied in the preceding cycle; this implementation adds no migration. Real-account acceptance, broader Singapore/day/time coverage, performance targets remain open. Scoped export reconciliation is complete at revision 3.8. No unrelated backlog task is authorised.

### T06 — Messaging

Status: **implemented and locally verified; automatic-update refinement on 23 October 2026; human-account acceptance pending**. [Messaging](MESSAGING.md) governs the context-owned inbox/thread, Message centre action, retained drafts, same-key retries, unread recovery and scoped approval/timestamp corrections. Automatic updates use visible five-second thread/fifteen-second inbox checks, forward catch-up and bounded failure backoff. Latest evidence and separate automated/native/synthetic-browser limits are recorded in MESSAGING.md; prior responsive review remains dated 21 October. No schema/migration change or production work. Revision 3.9 reconciles the scoped messaging Word/diagram status gap; broader D01 and human-account acceptance remain open. T07 is recorded separately below.

References: UC-12.

- Add Parent/centre inboxes, conversation history, Message centre entry points, unread/read state and context-backed unsent drafts.
- Accept when retries retain the draft and reuse the send key without duplicate messages. Test participant isolation, current centre approval/ownership, failure recovery and cleanup on logout/account switching. A hidden button is not an access-control check.

### T07 — Administrator Accounts

Status: **implemented and locally verified, 23 October 2026**. [Administrator accounts](ADMIN_ACCOUNTS.md) governs the reviewed Accounts and invitation journeys. 163 backend / 263 frontend / 32 rollback-only native tests, type checks/builds and scoped synthetic browser checks pass. Current development invitation credentials/allow-list and live delivery are not verified; no actual email/Auth-user deletion or production change. Permanent deletion/private purge and anonymised shared history use the approved development migration; all twelve migrations are current with pre/post data preserved. Scoped coursework Word/PDF/diagram reconciliation is complete at revision 3.10; human acceptance remains open.

References: UC-15.

- Implemented list/search/filter, invitation review, contact edits, role/status confirmations, removal and reviewed ownership-transfer proposals. Dedicated intended-identity invitation/password setup is separate from generic auth.
- Accept when dangerous actions require clear confirmation, server last-admin/ownership safeguards remain enforced, stale state is recoverable and authorised invitation onboarding is tested. Do not recreate the removed bootstrap-admin CLI.

### T08 — Discovery completeness

Implemented locally on 24 October 2026: [radius, whole-region scope, explicit map-area search, marker summaries and optional keyword](DISCOVERY.md). This does not start unrelated Parent or details work.

References: audit G04/G05; UC-03; SRS 3.6, 3.8, 3.11.

- Approved journey: pan then Search this area; zoom changes map detail only. Retain the applied point/results until activation; whole-region mode stays whole-region.
- Marker summaries show name, available rating and straight-line distance; View centre navigates. Optional keyword uses existing local name/address matching separately from address lookup. Provider-owned state and stale-response guards are retained.
- Local evidence: 176 backend / 275 frontend tests, type checks/full builds and synthetic browser checks at 320/375/414/768px. The subsequent approved server-clustering refinement removes the map cap, adds all-eligible counts and paged group expansion, and makes centre keywords database-only. Earlier T08 exports were reconciled; clustering/map-only Word/PDF/diagram wording and SRS NFR targets are now reconciled at revision 3.11; load acceptance remains open. Human/live-provider acceptance remains open. No database/schema/migration change.

### T09 — Details completeness

Status: implemented and locally verified on 25 October 2026; [Centre details](CENTRE_DETAILS.md) governs the Hallmark UI and evidence. 183 backend tests from the T09 cycle and 290 frontend tests from the pagination refinement, with their recorded type/build and scoped synthetic responsive/recovery checks. This documentation cycle reruns no functional acceptance. Live-provider/human acceptance remains open. Existing lesson/cart/messaging actions are retained; provider retry and local display are independent. T10/T11 remain separate.

References: audit G06; UC-04; SRS centre-information requirements 4.1–4.13 (section 4.4). Five-lesson pagination and equal-height complete rows are implemented. T09 Word/PDF and scoped diagram reconciliation is revision 3.12; human/model review, D01–D03 and V01–V04 remain open.

- Render available phone, hours, review count, source/timestamps/attribution and external-map action. Add targeted live-details retry without losing local information.
- Connect shortlist/message/travel actions as their workflows become available, with sign-in guidance and approval restrictions where relevant.
- Accept when missing/provider-failed data is explicit and recoverable. This is not permission for Google verification or review-text import.

### T10 — Authentication navigation

Status: implemented and locally verified 25 October 2026. [Authentication navigation](AUTH_NAVIGATION.md) records 322 frontend tests, combined TypeScript checks, frontend build and scoped synthetic browser evidence. UC-02 and Initial Dialog Map Word/PDF wording is reconciled; human/model/live-provider reviews remain open. T11 is now implemented separately within its recorded verification limits.

References: audit G07; UC-02; SRS 2.6.

- Preserve a validated internal return destination through login and required context setup; recheck current role/ownership before resuming. Reject external/open redirects.
- Navigate to public browsing after logout while retaining private-state cleanup. Test direct protected links, denied destinations and account switching.

### T11 — Form and display consistency

Status: implemented and locally verified on 26 October 2026. References: audit G08; UC-05/06; SRS 13.2/13.4; [Frontend contract and evidence](FRONTEND.md#t11-validation-cancellation-and-time-display--approved-26-october-2026).

Child forms preserve typed errors, expose adjacent accessible messages, clear corrections dynamically and cancel without writing. Existing preference validation/discard is preserved. Shared schedule formatting and associated native-input previews use AM/PM without changing machine/API values; timestamp display uses Singapore time. Child state and pending replies clear on identity/role/status changes.

Shawn additionally approved hourly-only centre pricing writes: new lesson buffers/publication reject monthly and mixed-price payloads; existing historical monthly data/Parent budgets are unchanged. 342 frontend and 186 backend tests, combined TypeScript checks and both builds pass. Scoped synthetic browser checks pass; hosted/native, human/provider/model/performance acceptance remain separate. No schema/migration/production change. Latest discovery and any T11/hourly-write coursework wording follow-up remains open under D01.

## Early integration decision — R01

R01 resolved for the approved prototype policy on 20 October 2026: OneMap supplies planned transit and generic road/walking estimates, with departure readiness and separate arrival/deadline checks. Its unsupported arrive-by query is never relied on. All four modes returned usable values through the new adapter for one public point pair; that is sampled provider evidence, not full network coverage or live traffic/vehicle-arrival verification. The legacy Google adapter remains in source, outside default runtime. See [capability evidence and current contract](API.md#departure-aware-travel-contract-t05).

## Documentation and submission lane

These are open deliverables, not frontend features. Review them early against the actual submission deadline; no deadline is assumed here.

| ID  | Remaining work                                                                               | Completion evidence                                                                                                                                                                                                                                                                                                                      |
| --- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D01 | Reconcile graphical use-case/design-class/dialog models and system architecture              | Current drawings show actual routes, composition root, boundaries, controls, repository/gateway interfaces, operations and collaborations. Unimplemented paths are labelled. For UC-11, check the approved-owner details editor against the relevant use-case, screen/dialog and design artifacts; update only stale artifacts. Decide whether record/repository entities satisfy the expected design before any entity-class refactor. Copied historical figures alone do not fulfil this. |
| D02 | Fresh Lab 3 AI prompting/comparison/critical evaluation and separate empty/TODO skeleton ZIP | Genuine new exercise, required PDF and identifiable skeleton artifact. Preserve historical prompts/responses; do not fabricate an exchange or treat copied technology reports as this deliverable.                                                                                                                                       |
| D03 | Extend requirements → design → code → acceptance-test traceability                           | Include frontend workflows and approved revisions; distinguish implemented, automated-tested, browser-checked and provider-verified. For UC-11, trace the four immediately editable contact fields, read-only identity/location fields and registration-review path through requirements, design, implementation and acceptance evidence. Update affected documents before each code cycle, then record verification afterward. |

Sequence diagrams are optional under the supplied manual. Local document existence does not establish GitHub upload/submission; check that separately when requested, without automatically pushing.

## Verification and release gates

| ID  | Gate                                   | Evidence still needed                                                                                                                                                                                                                                                  |
| --- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V01 | End-to-end actor and access acceptance | Guest, Parent, centre and administrator walkthroughs; direct forbidden requests; ownership/context switches; refresh, retry, stale state and real registration decisions using authorised test fixtures. Include Chrome/Firefox versions and 320–1920 screen coverage. |
| V02 | Real-service acceptance                | Supabase signup/confirmation/login/refresh/invitations, OneMap search/regions/token renewal and whichever optional providers are actually configured. Distinguish local/fake-provider results from real calls.                                                         |
| V03 | Measured performance                   | Evaluate the SRS loading, interaction, map, matching and transport targets/timeouts; record environment, fixtures, timings and provider conditions rather than inferring speed from passing unit tests.                                                                |
| V04 | Non-Docker production readiness        | Agree host, HTTPS and process management; verify encrypted secrets, production build/start/static serving, auth/SMTP redirect URLs, backup/restore, retention and operational-admin procedures. Document live acceptance before claiming deployment complete.          |

Run proportional automated and browser checks within every cycle; V01–V04 do not replace those checks. See the audit and feature guides for the latest scoped verification evidence. Historical test counts are not acceptance evidence for future changes or production.

## Not automatically added to the backlog

- Google address verification, automatic verified badges and Google review-text import remain deferred. OneMap geocoding does not approve a centre.
- Docker, microservices/distributed caches, booking, payments and user-authored reviews are not part of this plan.
- A demo seed workflow and password-reset UI may be useful enhancements, but require a separate scope decision; do not present them as missing baseline use cases.
- Preserve the approved hourly-fee model, five-region model, details-only registration and separate approved-owner lessons and manual approval. Do not rebuild them to match superseded Lab 2 wording.

## Recommended next cycle

T01, T02, T12 and T13 retain their documented verification limits. **T02 is accepted and closed (16 October 2026).** T03 Shortlist is accepted and closed with its final contract and documented verification limits. The approved T04 lesson cycle is implemented and locally tested; the development migration is applied and native regression checks pass; user review remains open. T05 is implemented with the approved planning semantics and verification limits; human acceptance remains open; scoped revision 3.8 export reconciliation is complete. Keep R01 and D01/D02 visible early; no later feature is authorised by this implementation.

T06–T11 are implemented within their documented scopes and verification limits. The remaining review lanes are D01–D03 documentation/submission and V01–V04 actor/provider/performance/production acceptance, including the latest discovery export wording. Agree the next lane before starting it; no deferred feature or production work is automatically authorised.


## Discovery and API performance reconciliation — revision 3.11, 24 October 2026

Seven current Word/PDF pairs and four reviewed diagram masters/PNG exports now describe database-only centre keywords, full eligible counts, ≤200 map items, 20-centre pages, one optional coarse-to-local expansion and flat centre-detail links. Viewport refresh retains applied geography; Search this area alone applies the panned origin. Diagram geometry and historical AI/Lab1/2 originals are preserved. Transient map DTOs introduce no persistent entity or schema change.

SRS 10.3/10.10–10.12 set P2 acceptance targets: 10,000 published synthetic centres, 10 concurrent users, p95 successful API response ≤1 s, visible map ≤3 s and uncompressed JSON ≤512 KiB. Cached geometry eliminates per-centre provider calls; map reads omit Session collections. Candidate scanning remains, so **load performance is unverified**. No database/schema/migration/production change is included. The scoped T08 coursework/NFR wording gap is closed; broader D01, human/live-provider and load acceptance remain open. See the current Discovery guide and SRS for benchmark conditions and measurement requirements. Existing 177 backend/276 frontend checks are synthetic functional evidence, not a load benchmark.
