# Feature and requirements audit

Revision 3.2 implementation follow-up: [register first, add lessons later](CENTRE_ONBOARDING_REVISION.md) is implemented locally. Details-only submit/review, approval independent of visibility, a separate approved-owner lesson screen and first-complete-lesson publication are covered by updated frontend and rollback-only PostgreSQL acceptance tests. Older findings below remain a dated audit baseline, not current onboarding status. This does not close the broader D01 runtime design deliverable or unrelated gaps.

Reviewed: 15 October 2026. Scope: the current local working tree, not only committed code. No application code, account, registration, environment or database changes were made for this audit.

Documentation follow-up on 15 October: every Lab 2 document/supporting asset has been copied into Lab 3 and the Word/PDF text copies revised for the [agreed changes](REQUIREMENTS_REVISION.md). Use [the new document index](../completed-documents-ver-2/README.md) for future work. The findings below describe the code at review time; no implementation gap was fixed by changing the documents. Full graphical design-model reconciliation remains open.

## T01 implementation follow-up

15 October 2026: **G01/G02 are now addressed in code**, following the agreed [preference/ranking contract](PREFERENCE_RANKING.md). The original findings below remain as the review baseline, not descriptions of the updated T01 code. Other gaps, including G03's results presentation, remain open.

- PreferenceContext now retains the current result set/ID, saved preference snapshot and stale/retry state across navigation. Priority-only saves use PATCH plus cached rank; eligibility edits invalidate old classifications.
- New defaults depend on origin; explicit/saved priorities are retained. Origin removal has the required Fee fallback and remains a draft change until Save.
- Successful saves survive rank failures; cached ranking retries do not repeat the mutation. Server stale responses and local ten-minute expiry require explicit fresh matching. Child/account/search changes and late-response guards prevent old results overwriting current state.
- Verification: **63 frontend tests passed** (including 16 new T01 cases), **20 targeted backend tests passed** via `node --import tsx --test test/domain.test.ts test/hourly-offerings.test.ts`, full server/frontend TypeScript checks passed, and `npm run build` passed. Vite emitted non-fatal third-party Zod comment-annotation warnings. These are local/synthetic-provider checks, not a new live-provider or real-account browser run. Database acceptance was not rerun; building is not deployment acceptance. Formatting and `git diff --check` passed for the cycle changes.

No migration, database/account change or provider integration was introduced. Continue with T02 only after reviewing its next cycle; this follow-up does not authorise the remaining backlog.

## Basis and limits

Centre-details gate follow-up, 15 October 2026: required centre identity/contact/OneMap geography and representative authority now gate access to offered lessons via both Next and direct/history navigation. Partial draft saves remain allowed; the top-right Register a new centre button is removed. Verification: 80 frontend tests, 21 targeted backend/schema tests, full type checks and production build passed. The affected SRS, use-case and dialog-map text exports were revised and rendered before implementation. No migration or live database/provider/account change was made; real-account browser acceptance remains separate.

Exam-pathway removal follow-up, 15 October 2026: the approved hierarchy is now individual year → subject → Group/Individual format. The editor, year overview, review summaries and public details no longer select or infer an exam label. Validation strips obsolete `exam` metadata without changing stored historical snapshots and still rejects unrelated unknown/protected fields. No migration or live database write was required. The eight Lab 3 Word copies and their PDF exports were updated before application changes; Lab 2 originals and historical AI exchanges remain intact. Verification: 65 frontend tests, 20 targeted backend tests, full TypeScript checks and production build passed; database acceptance and real-account browser/provider acceptance were not rerun. This change does not close T02 or other backlog items.

The audit originally compared the Lab 2 version-2 SRS and Use Case Descriptions under `lab2/completed-documents-ver-2/`. The current working baseline is now its revised Lab 3 copy; originals remain historical. The Lab 1 revised mockup inventory defines screens 01–13. The boundary/control catalogue, entity catalogue and initial dialog map clarify responsibilities, navigation and acceptance flows. The supplied `/Users/shawn/Downloads/Lab 3 Manual.pdf` defines submission deliverables, not additional product features.

Later explicit user decisions supersede the older baseline where they conflict: no Docker; direct Supabase password authentication; OneMap address/region resolution; five official regions including North-East instead of South; hourly subject/year/Group-or-Individual fees rather than a new centre-wide monthly fee; P1–P6, S1–S5 and JC1–JC2; two-page registration and separate status tab. The subsequently requested exam-pathway removal supersedes the earlier exam-layer decision: years now lead directly to subjects. The Google verification/review-import proposal was explicitly deferred. None of these intentional differences is classified as a missing implementation.

“Backend implemented” means routes, controls and persistence logic exist. It does not mean that a browser screen, real-provider configuration or production acceptance has been completed. This is a feature-coverage/static review with regression checks, not an exhaustive security audit or a new full browser acceptance run.

## Coverage by use case

| Use case                        | Backend                                                                                                                       | Frontend / remaining qualification                                                                                                                                                                                                        |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UC-01 Parent registration       | Implemented: verified identity, local role/account, Parent and Shortlist creation                                             | Implemented Supabase signup, email-confirmation landing and local onboarding. Direct password authentication is the later chosen flow, not hosted-provider redirection.                                                                   |
| UC-02 Login/logout              | Implemented: provider verification, ACTIVE role/status, revocation and ownership guards                                       | Login, logout and automatic token refresh implemented. Requested-action return navigation and logout-to-public navigation are incomplete.                                                                                                 |
| UC-03 Map discovery             | Implemented: five-kilometre search, combined 50-result cap, public filters, local-data fallback                               | Map, list, address selection, explicit geolocation and regional highlights exist. Pan/zoom search refresh, keyword filtering UI and full marker summary are missing.                                                                      |
| UC-04 Centre details            | Implemented: published profile, sessions, live snapshot, approval label and external map URL                                  | Basic details exist. Contact/opening-hours/review-count display, external-map action, detailed provenance and Parent action entry points are incomplete.                                                                                  |
| UC-05 Child profiles            | Implemented with Parent ownership and confirmed composition deletion                                                          | Create/edit/select/delete screens implemented. Adjacent server-field validation messages and broader browser acceptance remain.                                                                                                           |
| UC-06 Preferences               | Implemented aggregate, slots, origin, modes, priorities and dedicated update operations                                       | Main form exists. Ranking defaults, priority-only flow, origin-removal fallback, cancel and field-level validation need completion.                                                                                                       |
| UC-07 Matching                  | Implemented classification, counts, failure reasons and ranked outputs                                                        | Results exist but combine both groups in one grid and omit much of the required match/travel/context information.                                                                                                                         |
| UC-07a Travel computation       | Implemented interface, next Singapore lesson occurrence, buffer and explicit unavailable outcomes                             | Live integration is limited: current Google adapter cannot provide requested arrival timing for CAR/WALKING. Not a four-mode working journey feature.                                                                                     |
| UC-07b Evaluate match           | Implemented progressive same-Session filtering and deterministic representative selection                                     | Backend result is consumed by the results screen; missing explanation context is a presentation gap.                                                                                                                                      |
| UC-08 Shortlist                 | Implemented saved references, unique entries, ten-entry limit, own-record access and current matching                         | Missing: provider, add/remove controls on results/details, saved list screen and capacity/empty/retry states.                                                                                                                             |
| UC-09 Centre comparison         | Implemented 2–4 owned selections, refreshed comparison columns and known-value highlights                                     | Missing: selection flow and side-by-side comparison screen.                                                                                                                                                                               |
| UC-10 Centre registration       | Implemented private drafts, duplicate/ownership checks, immutable PENDING submissions and resubmission                        | Implemented details → offered lessons → status table; OneMap address/region autofill and claims of existing local public listings. No automatic approval.                                                                                 |
| UC-11 Centre profile management | Implemented owned publication, private edits and re-review for identity/address changes                                       | Implemented editing, overview, hourly prices, formats, timetable, preview and save/cancel. Pending snapshots stay immutable.                                                                                                              |
| UC-12 Messaging                 | Implemented participant-only conversation/history/send/read, unread state, send-key replay and approval checks                | Missing entire inbox/conversation UI, Message centre entry point, unsent-draft retention and safe retry interaction.                                                                                                                      |
| UC-13 Transport comparison      | Implemented comparison API, consistent lesson context, mode-specific outcomes and confirmed primary-mode API                  | Missing comparison UI, Add origin guidance in that flow and confirmation/recompute interaction. Real routing capability remains partial.                                                                                                  |
| UC-14 Ranking                   | Implemented lexicographic sorting and cached ordering-only reapplication                                                      | Priority controls exist, but frontend reruns matching instead of using cached ranking and sets a non-baseline initial priority order.                                                                                                     |
| UC-15 Account administration    | Implemented account list/search/invite/edit/status/role/remove, last-admin protections, audit and reviewed ownership transfer | Missing Accounts screen, filters, action confirmations and ownership-transfer interaction. Invitation acceptance has backend support, but a clear invitation/password-setup onboarding experience is not implemented as a dedicated flow. |
| UC-16 Registration review       | Implemented queue/evidence/version checks, reason, atomic publication/ownership/audit and history                             | Implemented paginated queue, immutable snapshot, approve/deny, reason, cancellation and stale-decision recovery. End-to-end real-account walkthrough remains separate.                                                                    |

Primary code evidence: `frontend/src/App.tsx`, `src/Application.ts`, `src/boundaries/`, `src/controls/`, `src/repositories/`, `frontend/src/pages/`, `frontend/src/contexts/` and their corresponding tests. `docs/FRONTEND.md` also explicitly records the four unfinished screen areas.

## Concrete gaps in already-present screens

### G01 — Ranking-only changes rerun classification

**Priority: high.** UC-06.AC.2, UC-14 and SRS 19.8 require a priorities-only change to reorder current classifications without changing verdicts/reasons or requesting new routing. `PreferenceContext.save()` always uses the full preferences PUT. `ResultsPage` holds results in local state, does not retain/use `resultSetId`, and always GETs fresh matches on mount. The dedicated priority PATCH and matches/rank POST already exist but are not wired into this frontend flow. A new provider response can therefore change verdicts during what the user intended as reordering.

Evidence: `frontend/src/contexts/PreferenceContext.tsx:145`, `frontend/src/pages/ResultsPage.tsx:25`, `src/boundaries/SearchPreferencesBoundary.ts`, `src/boundaries/MatchResultsBoundary.ts`.

### G02 — Default priorities and origin-removal recovery differ from requirements

**Priority: high.** SRS 19.5/19.7 require Fee alone without an origin, Travel time → Fee with an origin, and Fee if removing the origin leaves no priorities. New frontend drafts explicitly start Rating → Fee, overriding the server's intended defaults. Choosing an origin does not introduce the origin-dependent default. Removing an origin only filters out TRAVEL_TIME; when that was the only criterion it leaves an invalid empty array instead of the required fallback. The backend has an origin-removal operation implementing the fallback; this UI does not use it.

Evidence: `frontend/src/contexts/PreferenceContext.tsx:35`, `frontend/src/pages/PreferencesPage.tsx` Remove origin action, `src/boundaries/SearchPreferencesBoundary.ts`.

### G03 — Matching output is only partially presented

**Priority: high.** SRS 7.7–7.9, 7.13–7.15, 7.17 and 19.6 require separate sections and explanation context. The UI concatenates matches/non-matches into one grid. It shows verdict/reason, fee and effective time but not the selected Session day/time, matched availability, region, current provider rating, effective centre approval, primary mode, provider time, separate buffer or exact origin. It does not render the server's no-matches suggestion. The selected child is visible, but not a useful summary of the saved constraints used. Missing-preference errors have a generic error/retry state and a general Edit preferences link, not a dedicated required-action state.

Evidence: `frontend/src/pages/ResultsPage.tsx:95`; richer fields already come from `src/controls/MatchingControl.ts`.

### G04 — Map movement does not change the search area

**Priority: medium.** UC-03 and SRS 3.6 refer to the current map centre. Leaflet supports pan/zoom, but `CentreMap` does not register moveend/zoomend handlers or expose a Search this area action. Only selected addresses, explicit searches or device location update the discovery point. A visibly moved map can therefore still represent results from the previous search point. Marker selection navigates directly to details; its tooltip contains only the name, not the requested rating/distance summary (3.8). Rating/distance do appear for local results in the separate list.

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

**Priority: medium.** SRS 13.2 requires adjacent field messages. Centre registration has field maps, but `ApiClient` flattens server field errors into one string, and child/preferences screens show a general notice rather than inline messages. UC-06 also defines Cancel/discard, which the preferences form lacks. SRS 13.4 requires 12-hour AM/PM display; centre details and centre-profile summaries interpolate raw start/end strings. Native time inputs are locale-dependent and are not proof of consistent display formatting.

Evidence: `frontend/src/api.ts:140`, `frontend/src/pages/ChildrenPage.tsx`, `frontend/src/pages/PreferencesPage.tsx`, `frontend/src/pages/DetailsPage.tsx:157`, `frontend/src/components/CentreOfferingsEditor.tsx`.

## Integration and operational work, not missing API scaffolding

- **Routing:** GoogleRoutingGateway explicitly returns ARRIVAL_TIMING_UNSUPPORTED for CAR/WALKING. BUS/PUBLIC_TRANSPORT implementations exist but a real-provider acceptance run is needed. Successful fake-provider tests do not prove live four-mode routing. A different provider or an explicitly approved timing policy is needed before claiming those modes work for lesson arrival; do not silently substitute untimed estimates. SRS 18.9–18.10 allow honest unavailable states.
- **Google scope:** Existing optional Places/Routes adapters are in the code. The later Google-address-verification/automatic-verification/review-import proposal was not implemented and is not an outstanding agreed feature. Do not infer that OneMap location resolution verifies the centre's authority or educational quality.
- **Production:** Build/start commands, encrypted production env support and static frontend serving exist. There is no deployment/HTTPS/service-manager configuration or live production acceptance record in the reviewed repository. HTTPS termination, host configuration, SMTP/confirmation/invitation URLs, backup/restore, retention and operational-admin procedures remain deployment work or team decisions. Initial admin setup was manually handled earlier; the deleted bootstrap CLI should not be restored without a new request.
- **Scale:** Rate limiting, OAuth state and matching caches are in-process. Distributed/shared storage is needed only if moving beyond the documented single-process deployment; not a missing baseline feature.
- **Prototype data:** The baseline allows explicitly attributed curated/synthetic data. Live Google coverage is not a prerequisite for local listings. A repeatable demo fixture/seed workflow would help demonstrations, but is not itself a new use case.

## Deliberate changes requiring document reconciliation

| Older baseline                                         | Implemented user-approved refinement                                                            | Follow-up                                                                                                                                 |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Monthly fee/budget and MONTHLY_FEE ranking terminology | Per-lesson hourly prices; explicit HOURLY versus legacy MONTHLY budgets; no invented conversion | Update SRS, dictionary, use-case examples, model attributes and mockup wording. Internal compatibility identifiers may remain documented. |
| North, South, East, West, Central                      | North, North-East, East, West, Central using OneMap/URA 2019                                    | Update baseline region enum, map/preference examples and tests in the design documents.                                                   |
| P1–S5                                                  | Adds JC1/JC2; later revision removes the separate exam layer                                    | Update academic-year examples; do not infer exam pathways or add replacement streams.                                                     |
| Provider-hosted redirect descriptions                  | Direct Supabase password flow in frontend                                                       | Update account dialog/sequence descriptions; passwords are not sent to the Express application.                                           |
| Single workspace registration/dashboard presentation   | Details and Offered lessons routes, separate registration-status tab/table                      | Update dialog map and screens 09/10.                                                                                                      |

Resolved in the documentation cycle on 15 October: the copied Word/PDF text documents incorporate the agreed refinements; `docs/API.md` uses an hourly profile/budget example; `docs/CENTRE_REGISTRATION.md` describes OneMap and the real two-page/status routes; `docs/ARCHITECTURE.md` distinguishes implemented and unfinished frontend scope. The copied graphical models are explicitly historical until their design revision. These document changes do not resolve G01–G08 or add missing frontend features.

## Lab 3 submission gaps

The manual accepts an in-progress prototype; it does not require every product feature finished during Lab 3. Repository evidence does not show these separate submission-ready Lab 3 artifacts:

1. **Documentation update completed, implementation still separate:** the complete use-case model now has revision 3.2's UC-11 title and UC-10/11/16 registration/access/publication notes. Actors and relationships are retained; editable source, standalone PDF and embedded SRS/use-case figures are refreshed. This is no longer an unchanged Lab 2 copy, but it does not prove the target flow is implemented or complete the remaining runtime design artifacts below.
2. Updated **design class diagram**: startup/composition root, boundaries/controls, persistence/gateway interfaces, key attributes/operations and actual collaborations.
3. Updated **dialog map**, including the new routes and unfinished UI paths clearly identified.
4. A submission-ready system-architecture artifact. `docs/ARCHITECTURE.md` is a useful existing foundation, but must be reconciled with current features/integrations.
5. Manual 3.3.5 **AI prompting/comparison/critical-evaluation PDF** and separately identifiable **AI-only empty/TODO skeleton ZIP**. The implemented application does not substitute for either item.
6. Explicit requirements → current design → code → acceptance-test mapping, extended from the existing backend traceability to frontend workflows and changed requirements.

The implementation has concrete Boundary/Control classes, typed entity records and Prisma persistence. It does not have one runtime business-entity class with methods per conceptual UML entity. This is a design-model reconciliation issue: show the actual record/repository approach honestly, or decide on a scoped entity-class refactor if the course's expected design demands it. It does not make the HTTP API invalid.

The manual explicitly says sequence diagrams are no longer compulsory/examinable. They are optional here, not a missing required deliverable. GitHub submission/upload state was not verified; local files do not prove they were pushed.

## Verification status

- TypeScript checks passed for server and frontend during this review.
- Frontend tests: **47 passed**.
- Backend non-database tests: **57 passed**, using fake/local providers. The first restricted run could not open localhost test listeners (EPERM); the rerun with permission passed. This was an environment restriction, not an application-test regression.
- PostgreSQL acceptance: the separate rollback-fixture suite exists and passed 19 checks in the preceding implementation turn; **not rerun in this audit**. No real account/centre status was changed.
- No new live Supabase/OneMap/Google-provider or full real-account browser walkthrough was performed for this audit.
- SRS benchmark P1 targets (300 ms loading, interaction response, map/matching/travel timings), 320–1920 coverage across all screens, and exact Chrome/Firefox/OS version acceptance remain unverified. Existing component previews are not a substitute for this acceptance record.

## Suggested implementation order

The companion [task priorities](TASK_PRIORITIES.md) expands this recommendation into an ordered backlog with dependencies, completion criteria and separate submission/release gates. Neither document authorises implementation.

1. Correct ranking flow/defaults and complete matching explanations (G01–G03).
2. Build Shortlist provider/screen and details/results add/remove controls (UC-08).
3. Build centre comparison and transport UI over the existing APIs; keep unsupported modes explicit (UC-09/13).
4. Build participant inbox/conversation UI and retry-draft behavior (UC-12).
5. Build administrator Accounts UI, safe confirmations and invitation onboarding (UC-15).
6. Complete map/details/navigation/validation gaps (G04–G08), then execute the full dialog-map walkthroughs and production acceptance.
7. Reconcile the design/submission documents alongside implementation; do not wait until the end to record changed requirements.

This order is a review recommendation, not authorization to begin implementation.
