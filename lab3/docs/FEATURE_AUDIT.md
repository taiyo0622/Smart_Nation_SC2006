# Feature coverage and remaining gaps

Coverage baseline reviewed 15 October 2026, updated for preference/ranking, Shortlist and centre workflows through 16 October. This is not a new exhaustive code/security/provider audit. Current contracts are indexed in [Documentation](README.md); outstanding work is ordered in [Task priorities](TASK_PRIORITIES.md).

G01/G02 are resolved by [Preference and ranking](PREFERENCE_RANKING.md): context-owned classifications, origin-dependent defaults, priority-only PATCH/cached ranking, explicit stale recovery and late-response isolation. Centre registration now submits details only; corrections reuse the same centre, status is log-only, and approved-owner lessons/import/publication are separate. See [Registration](CENTRE_REGISTRATION.md) and [Management](CENTRE_MANAGEMENT.md).

No Docker, direct Supabase password auth, five OneMap regions, individual academic years without an exam layer and compatible-unit hourly prices are intentional requirements, not gaps. Google verification/review-text import remains deferred. The Lab 3 Manual defines submission deliverables, not additional product features. Lab 1 mockups and Lab 2 originals remain reference material.

“Backend implemented” means API/control/persistence exists, not that a screen or live/production acceptance is complete.

## Coverage by use case

| Use case                        | Backend                                                                                                                                                       | Frontend / remaining qualification                                                                                                                                                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UC-01 Parent registration       | Implemented: verified identity, local role/account, Parent and Shortlist creation                                                                             | Implemented Supabase signup, email-confirmation landing and local onboarding. Direct password authentication is the later chosen flow, not hosted-provider redirection.                                                                               |
| UC-02 Login/logout              | Implemented: provider verification, ACTIVE role/status, revocation and ownership guards                                                                       | Login, logout and automatic token refresh implemented. Requested-action return navigation and logout-to-public navigation are incomplete.                                                                                                             |
| UC-03 Map discovery             | Implemented: adjustable-radius or whole-region search, combined 50-result cap, public filters, local fallback                                                 | Radius slider/circle, whole-region results, automatic filters, map/list, address selection and explicit geolocation exist. Pan/zoom search refresh, keyword filtering UI and full marker summary are missing.                                         |
| UC-04 Centre details            | Implemented: published profile, sessions, live snapshot, approval label and external map URL                                                                  | Basic details exist. Contact/opening-hours/review-count display, external-map action, detailed provenance remain incomplete. Shortlist entry points are implemented; messaging/travel entry points remain open.                                       |
| UC-05 Child profiles            | Implemented with Parent ownership and confirmed composition deletion                                                                                          | Create/edit/select/delete screens implemented. Adjacent server-field validation messages and broader browser acceptance remain.                                                                                                                       |
| UC-06 Preferences               | Implemented aggregate, slots, origin, modes, priorities and dedicated update operations                                                                       | Defaults, cached ranking, origin recovery, nationwide matching, explicit device-origin action, preference inline validation/retry and Cancel implemented. Child-form inline validation remains incomplete.                                            |
| UC-07 Matching                  | Implemented classification, counts, failure reasons and ranked outputs                                                                                        | Implemented separate groups/counts, saved context, lesson/travel details and setup guidance. Accepted by Shawn on 16 October after local tests; live-account/provider acceptance remains.                                                             |
| UC-07a Travel computation       | Implemented interface, next Singapore lesson occurrence, buffer and explicit unavailable outcomes                                                             | Live integration is limited: current Google adapter cannot provide requested arrival timing for CAR/WALKING. Complete travel journey is a separate unimplemented feature under T05/R01; existing APIs/adapter and origin controls do not complete it. |
| UC-07b Evaluate match           | Implemented progressive same-Session filtering and deterministic representative selection                                                                     | Results render the server verdict and failure explanation with saved search context, compatible Session and matched availability where supplied. The scoped T02 presentation gap is closed; real-account/provider acceptance remains separate.        |
| UC-08 Lesson shortlist          | Implemented stable entry/Session references, private snapshots, explicit legacy conversion, twenty-item enforcement and owner checks; isolated SQL tests pass | Implemented centre-details cart, atomic confirmation, optional multiple-child tags/filtering, subject/year/day filters, changed/unavailable/history states and provider-owned recovery. Development migration applied; human acceptance pending.      |
| UC-09 Lesson comparison         | Implemented 2–4 distinct owned active lessons of one subject/year, refreshed public values and compatible known-value highlights; centre APIs retained        | Implemented selection and side-by-side lesson comparison at `/app/shortlist/compare`, without child/preferences or automatic routing. Local automated and synthetic browser checks pass; development migration applied; human acceptance pending.     |
| UC-10 Centre registration       | Implemented private drafts, duplicate/ownership checks, immutable PENDING submissions and resubmission                                                        | Implemented details-only submission, OneMap selection, local-listing claims, log-only status and eligible rejected corrections. No automatic approval.                                                                                                |
| UC-11 Centre profile management | Implemented owned publication, private edits and re-review for identity/address changes                                                                       | Implemented My centres, separate lesson entry/import, populated-year overview and explicit publication. No draft-save UI. Approval/current ownership required.                                                                                        |
| UC-12 Messaging                 | Implemented participant-only conversation/history/send/read, unread state, send-key replay and approval checks                                                | Missing entire inbox/conversation UI, Message centre entry point, unsent-draft retention and safe retry interaction.                                                                                                                                  |
| UC-13 Transport comparison      | Implemented comparison API, consistent lesson context, mode-specific outcomes and confirmed primary-mode API                                                  | Missing comparison UI, Add origin guidance in that flow and confirmation/recompute interaction. Real routing capability remains partial.                                                                                                              |
| UC-14 Ranking                   | Implemented lexicographic sorting and cached ordering-only reapplication                                                                                      | Implemented context-owned result sets, origin-dependent defaults, cached ranking-only changes and explicit stale/failure recovery.                                                                                                                    |
| UC-15 Account administration    | Implemented account list/search/invite/edit/status/role/remove, last-admin protections, audit and reviewed ownership transfer                                 | Missing Accounts screen, filters, action confirmations and ownership-transfer interaction. Invitation acceptance has backend support, but a clear invitation/password-setup onboarding experience is not implemented as a dedicated flow.             |
| UC-16 Registration review       | Implemented queue/evidence/version checks, reason, atomic identity/ownership/decision/audit and history                                                       | Implemented paginated queue, immutable snapshot, approve/deny, reason, cancellation and stale-decision recovery. End-to-end real-account walkthrough remains separate.                                                                                |

Primary code evidence: `frontend/src/App.tsx`, `src/Application.ts`, `src/boundaries/`, `src/controls/`, `src/repositories/`, `frontend/src/pages/`, `frontend/src/contexts/` and their corresponding tests. `docs/FRONTEND.md` also explicitly records the remaining comparison, messaging and account-administration screens.

## Concrete gaps in already-present screens

### G01/G02 — Resolved preference/ranking correctness

Defaults and ordering-only updates are implemented. See [Preference and ranking](PREFERENCE_RANKING.md) for the current contract/evidence. G03 presentation is also implemented locally; G04 and later gaps remain open.

### G03 — Matching presentation implemented locally

T02 presentation was agreed, implemented and locally tested on 16 October 2026. See [Preference and ranking](PREFERENCE_RANKING.md#matching-results-presentation) for the current contract and verification. The reviewed correctness/recovery fixes and explicit-origin-only location policy were authorised and implemented on 16 October; local verification passed and Shawn accepted the cycle on 16 October 2026.

Results now separate both groups/counts and display the returned child/saved constraints, Session/availability, compatible-unit fees, region, rating, effective approval, applied priorities and primary-mode travel breakdown/origin. Server explanations and no-match suggestions are rendered. Missing/invalid preferences lead to setup/correction; absent values remain distinct from zero or no-origin travel. Early failures without a selected Session/estimate remain explicit. Matching now evaluates all published persisted centres across Singapore independently of map/device location. Cache comparisons use equivalent persistent projections, travel failures retain diagnostics and representative-lesson context, and unsaved-result warnings/retry/refresh are explicit. Same-Session eligibility, failure precedence, routing semantics and access rules remain enforced; real-provider/authenticated Parent acceptance and broader D01 reconciliation remain open.

Evidence: `frontend/src/pages/ResultsPage.tsx`, `frontend/src/contexts/PreferenceContext.tsx`, `frontend/test/results-presentation.test.tsx` and `frontend/test/preference-ranking.test.tsx`.

### G04 — Map movement does not change the search area

**Priority: medium.** UC-03 and SRS 3.6 refer to the current map centre. Leaflet supports pan/zoom, but `CentreMap` does not register moveend/zoomend handlers or expose a Search this area action. The dotted radius circle explicitly shows the retained search point, and whole-region mode uses its boundary. Panning alone does not update that scope. A visibly moved map can therefore still represent results from the previous search point. Marker selection navigates directly to details; its tooltip contains only the name, not the requested rating/distance summary (3.8). Rating/distance do appear for local results in the separate list.

Evidence: `frontend/src/components/CentreMap.tsx:38`, `frontend/src/pages/BrowsePage.tsx`, `frontend/src/contexts/DiscoveryContext.tsx`.

### G05 — No keyword filter in the public frontend

**Priority: medium.** SRS 3.11 includes keyword as well as level, subject, region and maximum fee. The backend accepts keyword, but `SearchFilters`, `DiscoveryFilters` and `DiscoveryContext.search()` do not provide/send it. The location textbox searches addresses; it is not a centre-name keyword filter.

Evidence: `frontend/src/types.ts` SearchFilters, `frontend/src/components/DiscoveryFilters.tsx`, `src/controls/DiscoveryControl.ts`.

### G06 — Details do not render all available data/actions

**Priority: medium.** SRS 4.1, 4.5–4.7 and 4.10 require available phone, review count, opening hours, attribution/update information, recoverable provider failure and an external-map action. `DetailsPage` renders name/address/rating and local academic/fee/timetable data, but not the other supplied fields or `mapUrl`. Generic source copy does not expose specific source/timestamps/attributions. Local details survive snapshot failure, but there is no dedicated retry-live-details action. Parent shortlist save/remove actions are implemented for local and provider centre details, including optional notes and private historical context. Message centre and compare-travel entry points remain absent with their unfinished workflows (4.9 and UC-04 extensions). Do not add Google review-text import to solve these display gaps; it remains deferred.

Evidence: `frontend/src/pages/DetailsPage.tsx`, `frontend/src/types.ts` CentreDetails, `src/controls/DiscoveryControl.ts` loadCentreDetails, `src/gateways/GooglePlacesGateway.ts`.

### G07 — Navigation does not remember the protected destination

**Priority: medium.** SRS 2.6, UC-02 and dialog-map recovery expect a permitted requested action to resume after login/context setup. `RoleGate` links to `/auth` without a return target, and AuthPage redirects all Parents to Children and other roles to Workspace. Logout clears credentials/private contexts but does not explicitly navigate from a protected route to public browsing. These are workflow gaps, not missing server authorization.

Evidence: `frontend/src/components/RoleGate.tsx:21`, `frontend/src/pages/AuthPage.tsx:29`, `frontend/src/contexts/AuthContext.tsx` logout, `frontend/src/App.tsx` logout action.

### G08 — Cross-screen validation and time formatting are inconsistent

**Priority: medium.** SRS 13.2 requires adjacent field messages. ApiClient now preserves structured field errors alongside its fallback message. Centre registration/preferences have field maps, but child screens still show a general notice rather than inline messages. Preferences now retain structured field errors, validate dynamically and provide Cancel/discard; broader child-form reconciliation remains T11. SRS 13.4 requires 12-hour AM/PM display; centre details and centre-profile summaries interpolate raw start/end strings. Native time inputs are locale-dependent and are not proof of consistent display formatting.

Evidence: `frontend/src/api.ts:140`, `frontend/src/pages/ChildrenPage.tsx`, `frontend/src/pages/PreferencesPage.tsx`, `frontend/src/pages/DetailsPage.tsx:157`, `frontend/src/components/CentreOfferingsEditor.tsx`.

T02 acceptance closes preferences, nationwide matching presentation and the scoped correctness/recovery fixes. On 16 October, Shawn explicitly retained the complete travel journey as a separate future feature: origin/settings inputs and conditional result fields are present, but transport UI, capability resolution and live routing acceptance remain open. No travel completion or production acceptance is claimed.

## Integration and operational work, not missing API scaffolding

- **Routing:** GoogleRoutingGateway explicitly returns ARRIVAL_TIMING_UNSUPPORTED for CAR/WALKING. BUS/PUBLIC_TRANSPORT implementations exist but a real-provider acceptance run is needed. Successful fake-provider tests do not prove live four-mode routing. A different provider or an explicitly approved timing policy is needed before claiming those modes work for lesson arrival; do not silently substitute untimed estimates. SRS 18.9–18.10 allow honest unavailable states.
- **Google scope:** Existing optional Places/Routes adapters are in the code. The later Google-address-verification/automatic-verification/review-import proposal was not implemented and is not an outstanding agreed feature. Do not infer that OneMap location resolution verifies the centre's authority or educational quality.
- **Production:** Build/start commands, encrypted production env support and static frontend serving exist. There is no deployment/HTTPS/service-manager configuration or live production acceptance record in the reviewed repository. HTTPS termination, host configuration, SMTP/confirmation/invitation URLs, backup/restore, retention and operational-admin procedures remain deployment work or team decisions. Initial admin setup was manually handled earlier; the deleted bootstrap CLI should not be restored without a new request.
- **Scale:** Rate limiting, OAuth state and matching caches are in-process. Distributed/shared storage is needed only if moving beyond the documented single-process deployment; not a missing baseline feature.
- **Prototype data:** The baseline allows explicitly attributed curated/synthetic data. Live Google coverage is not a prerequisite for local listings. A repeatable demo fixture/seed workflow would help demonstrations, but is not itself a new use case.

## Coursework reconciliation

The reviewed use-case model is now in [use-case-model](../use-case-model/README.md), and reviewed design classes, dialog map and architecture are in [design-model](../design-model/README.md). The 18 October documentation merge preserves the teammate’s revision 3.4 fixes and incorporates the approved lesson cart and child-tag changes as revision 3.6. Centre management, buffered lesson/import publication and rejected correction navigation are represented in the reviewed map; copied analysis figures also show the current Parent cart/tag contract; unrelated historical sections remain identified. This documentation work defines the lesson contract; local implementation checks are recorded below, while human acceptance remains pending.

## Lab 3 submission gaps

The reviewed model/architecture artifacts now exist. Remaining gates include:

1. Final D01 traceability and runtime verification of the reviewed models, including the lesson changes and explicitly planned paths.
2. Manual 3.3.5 **AI prompting/comparison/critical-evaluation PDF** and separately identifiable **AI-only empty/TODO skeleton ZIP**. The implemented application does not substitute for either item.
3. Explicit requirements → current design → code → acceptance-test mapping, extended to frontend workflows and changed requirements.

The implementation has concrete Boundary/Control classes, typed entity records and Prisma persistence. It does not have one runtime business-entity class with methods per conceptual UML entity. This is a design-model reconciliation issue: show the actual record/repository approach honestly, or decide on a scoped entity-class refactor if the course's expected design demands it. It does not make the HTTP API invalid.

The manual explicitly says sequence diagrams are no longer compulsory/examinable. They are optional here, not a missing required deliverable. GitHub submission/upload state was not verified; local files do not prove they were pushed.

## Verification status

- Accepted Parent implementation baseline (16 October 2026): **185 frontend / 91 backend non-database / 20 rollback-only PostgreSQL tests**, type checks, Prisma validation and server/frontend builds passed. T01/T02 and T03 are accepted; tests cover preference/ranking correctness, Shortlist filters, historical tags, capacity, recovery and ownership. Development migrations for tags and the twenty-entry database trigger are applied. See [Shortlist](SHORTLIST.md#verification-status) and [Preferences](PREFERENCE_RANKING.md#verification).
- Synthetic desktop/320-pixel checks covered Preferences/Results and Shortlist presentation, validation/clearing, source tags/notes and context reuse. Public discovery checks covered radius and whole-region behaviour. These checks do not establish full authenticated human-account journeys, live Places/routing capability or production readiness.
- Real-account centre correction/import/publication walkthroughs, full cross-browser/OS/performance coverage and V01–V04 remain open. The [scoped Parent Word/PDF/diagram alignment](../completed-documents-ver-2/README.md#parent-journey-word-document-review) is complete for accepted Preferences/Matching and Shortlist contracts. D01 remains open for final traceability/runtime acceptance of the reviewed design and architecture, including the lesson changes.

## Current approved cycle — 18 October 2026

Lesson shortlist and lesson comparison replace the earlier centre-only UI contract. See [Shortlist](SHORTLIST.md) and [Comparison](LESSON_COMPARISON.md). Existing T03 acceptance counts remain historical baseline evidence; the replacement is implemented with 191 frontend / 120 backend tests (including 29 isolated PostgreSQL checks), type checks, Prisma validation, builds and desktop/320-pixel synthetic browser checks passing. Development migration and all 21 rollback-only native PostgreSQL acceptance tests passed; original saves and Session IDs/data were preserved. Human acceptance remains pending. No other actor workflow or full travel feature is authorised.

## Suggested implementation order

The companion [task priorities](TASK_PRIORITIES.md) expands this recommendation into an ordered backlog with dependencies, completion criteria and separate submission/release gates. Neither document authorises implementation.

1. T02 is accepted and closed (16 October 2026); G01/G02/G03 are implemented with the verification limits above.
2. T03 Shortlist is accepted and closed; [final contract and verification](SHORTLIST.md). The approved T04 cycle replaces centre-only saves with lesson saves and comparison.
3. Complete user acceptance of the implemented lesson shortlist/comparison (UC-08/09). Review and implement the complete travel journey separately under T05/R01 (UC-07a/13); existing optional-origin controls and backend plumbing do not complete that feature.
4. Build participant inbox/conversation UI and retry-draft behavior (UC-12).
5. Build administrator Accounts UI, safe confirmations and invitation onboarding (UC-15).
6. Complete map/details/navigation/validation gaps (G04–G08), then execute the full dialog-map walkthroughs and production acceptance.
7. Reconcile the design/submission documents alongside implementation; do not wait until the end to record changed requirements.

This order is a review recommendation, not authorization to begin implementation.

Cart/tag extension (18 October): 199 frontend / 126 backend / 21 rollback-only native tests pass; new child-tag migration applied to development. Feature guides are current. All seven current Word documents, affected reviewed/analysis diagram masters and matching exports now include the entry-child join relation, cart review/confirmation flow and child filters at revision 3.6. Broader D01 acceptance remains open. Human acceptance remains open.

Retry limit: ordinary Session saves are idempotent, but a legacy replacement request cannot be replayed unchanged after a lost successful response because the entry is no longer centre-only. Refresh membership before retrying a conversion; full legacy conversion replay recovery is not covered by the passing duplicate-cart test.

Comparison UI refinement: show all selected same-subject/year lessons without a child selector or inherited shortlist filtering. Child names remain read-only; tagging/filtering stay on the shortlist. No schema migration is needed. Revision 3.6 SRS 9.8, UC-09 and design/dialog comparison-filter wording require export reconciliation; current [comparison guide](LESSON_COMPARISON.md) governs.
