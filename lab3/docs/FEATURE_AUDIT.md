# Feature coverage and remaining gaps

Coverage baseline reviewed 15 October 2026, updated for preference/ranking, Shortlist and centre workflows through 16 October. This is not a new exhaustive code/security/provider audit. Current contracts are indexed in [Documentation](README.md); outstanding work is ordered in [Task priorities](TASK_PRIORITIES.md).

G01/G02 are resolved by [Preference and ranking](PREFERENCE_RANKING.md): context-owned classifications, origin-dependent defaults, priority-only PATCH/cached ranking, explicit stale recovery and late-response isolation. Centre registration now submits details only; corrections reuse the same centre, status is log-only, and approved-owner lessons/import/publication are separate. See [Registration](CENTRE_REGISTRATION.md) and [Management](CENTRE_MANAGEMENT.md).

No Docker, direct Supabase password auth, five OneMap regions, individual academic years without an exam layer and compatible-unit hourly prices are intentional requirements, not gaps. Google verification/review-text import remains deferred. The Lab 3 Manual defines submission deliverables, not additional product features. Lab 1 mockups and Lab 2 originals remain reference material.

“Backend implemented” means API/control/persistence exists, not that a screen or live/production acceptance is complete.

## Coverage by use case

| Use case                        | Backend                                                                                                                       | Frontend / remaining qualification                                                                                                                                                                                                                                                                                             |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| UC-01 Parent registration       | Implemented: verified identity, local role/account, Parent and Shortlist creation                                             | Implemented Supabase signup, email-confirmation landing and local onboarding. Direct password authentication is the later chosen flow, not hosted-provider redirection.                                                                                                                                                        |
| UC-02 Login/logout              | Implemented: provider verification, ACTIVE role/status, revocation and ownership guards                                       | Login, logout and automatic token refresh implemented. Requested-action return navigation and logout-to-public navigation are incomplete.                                                                                                                                                                                      |
| UC-03 Map discovery             | Implemented: adjustable-radius or whole-region search, combined 50-result cap, public filters, local fallback                 | Radius slider/circle, whole-region results, automatic filters, map/list, address selection and explicit geolocation exist. Pan/zoom search refresh, keyword filtering UI and full marker summary are missing.                                                                                                                  |
| UC-04 Centre details            | Implemented: published profile, sessions, live snapshot, approval label and external map URL                                  | Basic details exist. Contact/opening-hours/review-count display, external-map action, detailed provenance remain incomplete. Shortlist entry points are implemented; messaging/travel entry points remain open.                                                                                                                |
| UC-05 Child profiles            | Implemented with Parent ownership and confirmed composition deletion                                                          | Create/edit/select/delete screens implemented. Adjacent server-field validation messages and broader browser acceptance remain.                                                                                                                                                                                                |
| UC-06 Preferences               | Implemented aggregate, slots, origin, modes, priorities and dedicated update operations                                       | Defaults, cached ranking, origin recovery, nationwide matching, explicit device-origin action, preference inline validation/retry and Cancel implemented. Child-form inline validation remains incomplete.                                                                                                                     |
| UC-07 Matching                  | Implemented classification, counts, failure reasons and ranked outputs                                                        | Implemented separate groups/counts, saved context, lesson/travel details and setup guidance. Accepted by Shawn on 16 October after local tests; live-account/provider acceptance remains.                                                                                                                                      |
| UC-07a Travel computation       | Implemented interface, next Singapore lesson occurrence, buffer and explicit unavailable outcomes                             | Live integration is limited: current Google adapter cannot provide requested arrival timing for CAR/WALKING. Complete travel journey is a separate unimplemented feature under T05/R01; existing APIs/adapter and origin controls do not complete it.                                                                          |
| UC-07b Evaluate match           | Implemented progressive same-Session filtering and deterministic representative selection                                     | Backend result is consumed by the results screen; missing explanation context is a presentation gap.                                                                                                                                                                                                                           |
| UC-08 Shortlist                 | Implemented saved references, unique entries, twenty-entry limit, own-record access and optional explicit API matching        | T03 implemented locally: provider, discovery/results/details save/remove, saved list, twenty-entry account-wide capacity, subject/day filters, private historical Found using tags and unavailable/retry states without live child/preference evaluation; accepted by Shawn on 16 October 2026. See [Shortlist](SHORTLIST.md). |
| UC-09 Centre comparison         | Implemented 2–4 owned selections, refreshed comparison columns and known-value highlights                                     | Missing: selection flow and side-by-side comparison screen.                                                                                                                                                                                                                                                                    |
| UC-10 Centre registration       | Implemented private drafts, duplicate/ownership checks, immutable PENDING submissions and resubmission                        | Implemented details-only submission, OneMap selection, local-listing claims, log-only status and eligible rejected corrections. No automatic approval.                                                                                                                                                                         |
| UC-11 Centre profile management | Implemented owned publication, private edits and re-review for identity/address changes                                       | Implemented My centres, separate lesson entry/import, populated-year overview and explicit publication. No draft-save UI. Approval/current ownership required.                                                                                                                                                                 |
| UC-12 Messaging                 | Implemented participant-only conversation/history/send/read, unread state, send-key replay and approval checks                | Missing entire inbox/conversation UI, Message centre entry point, unsent-draft retention and safe retry interaction.                                                                                                                                                                                                           |
| UC-13 Transport comparison      | Implemented comparison API, consistent lesson context, mode-specific outcomes and confirmed primary-mode API                  | Missing comparison UI, Add origin guidance in that flow and confirmation/recompute interaction. Real routing capability remains partial.                                                                                                                                                                                       |
| UC-14 Ranking                   | Implemented lexicographic sorting and cached ordering-only reapplication                                                      | Implemented context-owned result sets, origin-dependent defaults, cached ranking-only changes and explicit stale/failure recovery.                                                                                                                                                                                             |
| UC-15 Account administration    | Implemented account list/search/invite/edit/status/role/remove, last-admin protections, audit and reviewed ownership transfer | Missing Accounts screen, filters, action confirmations and ownership-transfer interaction. Invitation acceptance has backend support, but a clear invitation/password-setup onboarding experience is not implemented as a dedicated flow.                                                                                      |
| UC-16 Registration review       | Implemented queue/evidence/version checks, reason, atomic identity/ownership/decision/audit and history                       | Implemented paginated queue, immutable snapshot, approve/deny, reason, cancellation and stale-decision recovery. End-to-end real-account walkthrough remains separate.                                                                                                                                                         |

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

**Priority: medium.** SRS 4.1, 4.5–4.7 and 4.10 require available phone, review count, opening hours, attribution/update information, recoverable provider failure and an external-map action. `DetailsPage` renders name/address/rating and local academic/fee/timetable data, but not the other supplied fields or `mapUrl`. Generic source copy does not expose specific source/timestamps/attributions. Local details survive snapshot failure, but there is no dedicated retry-live-details action. Parent shortlist/message/compare-travel actions are absent along with their unfinished screens (4.9 and UC-04 extensions). Do not add Google review-text import to solve these display gaps; it remains deferred.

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

The current feature guides replace conflicting historical shorthand. Copied Lab 3 text exports include the hourly/year/region/authentication refinements, but exported navigation still needs the latest centre management/correction flows. D01 remains open; no missing frontend requirement is removed by updating documentation.

## Lab 3 submission gaps

The manual accepts an in-progress prototype; it does not require every product feature finished during Lab 3. Repository evidence does not show these separate submission-ready Lab 3 artifacts:

1. Current **use-case/navigation reconciliation**: retain the UC-11 title and details-only approval rules already reflected in exports; reconcile My centres, separate entry/import, log-only status and rejected correction. Unchanged actors/relationships are not proof of complete runtime design.
2. Updated **design class diagram**: startup/composition root, boundaries/controls, persistence/gateway interfaces, key attributes/operations and actual collaborations.
3. Updated **dialog map**, including the new routes and unfinished UI paths clearly identified.
4. A submission-ready system-architecture artifact. `docs/ARCHITECTURE.md` is a useful existing foundation, but must be reconciled with current features/integrations.
5. Manual 3.3.5 **AI prompting/comparison/critical-evaluation PDF** and separately identifiable **AI-only empty/TODO skeleton ZIP**. The implemented application does not substitute for either item.
6. Explicit requirements → current design → code → acceptance-test mapping, extended from the existing backend traceability to frontend workflows and changed requirements.

The implementation has concrete Boundary/Control classes, typed entity records and Prisma persistence. It does not have one runtime business-entity class with methods per conceptual UML entity. This is a design-model reconciliation issue: show the actual record/repository approach honestly, or decide on a scoped entity-class refactor if the course's expected design demands it. It does not make the HTTP API invalid.

The manual explicitly says sequence diagrams are no longer compulsory/examinable. They are optional here, not a missing required deliverable. GitHub submission/upload state was not verified; local files do not prove they were pushed.

## Verification status

- Accepted Parent implementation baseline (16 October 2026): **185 frontend / 91 backend non-database / 20 rollback-only PostgreSQL tests**, type checks, Prisma validation and server/frontend builds passed. T01/T02 and T03 are accepted; tests cover preference/ranking correctness, Shortlist filters, historical tags, capacity, recovery and ownership. Development migrations for tags and the twenty-entry database trigger are applied. See [Shortlist](SHORTLIST.md#verification-and-coursework-alignment) and [Preferences](PREFERENCE_RANKING.md#verification).
- Synthetic desktop/320-pixel checks covered Preferences/Results and Shortlist presentation, validation/clearing, source tags/notes and context reuse. Public discovery checks covered radius and whole-region behaviour. These checks do not establish full authenticated human-account journeys, live Places/routing capability or production readiness.
- Real-account centre correction/import/publication walkthroughs, full cross-browser/OS/performance coverage and V01–V04 remain open. The [scoped Parent Word/PDF/diagram alignment](../completed-documents-ver-2/README.md#parent-journey-word-document-review) is complete for accepted Preferences/Matching and Shortlist contracts. D01 remains open for centre-navigation and full runtime-design/architecture reconciliation.

## Suggested implementation order

The companion [task priorities](TASK_PRIORITIES.md) expands this recommendation into an ordered backlog with dependencies, completion criteria and separate submission/release gates. Neither document authorises implementation.

1. T02 is accepted and closed (16 October 2026); G01/G02/G03 are implemented with the verification limits above.
2. T03 Shortlist is accepted and closed; [final contract and verification](SHORTLIST.md). Review T04 centre comparison next.
3. Build centre comparison (UC-09). Review and implement the complete travel journey separately under T05/R01 (UC-07a/13); existing optional-origin controls and backend plumbing do not complete that feature.
4. Build participant inbox/conversation UI and retry-draft behavior (UC-12).
5. Build administrator Accounts UI, safe confirmations and invitation onboarding (UC-15).
6. Complete map/details/navigation/validation gaps (G04–G08), then execute the full dialog-map walkthroughs and production acceptance.
7. Reconcile the design/submission documents alongside implementation; do not wait until the end to record changed requirements.

This order is a review recommendation, not authorization to begin implementation.
