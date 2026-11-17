# Lab 5 — Submission documents and final demo

These are the Lab 3 working copies of the coursework documents. Lab 2 originals and genuine historical AI exchanges remain unchanged. Follow [WORKFLOW.md](../../../WORKFLOW.md) and the [current feature guides](../../docs/README.md).

## Section 3.3 — Final demo

- [Final demo overview and flow](3.3/README.md)
- [Final demo script](3.3/TuitionFinder-Final-Demo-Script.pdf)
- [Presentation slides](3.3/TuitionFinder-Final-Demo-Slides.pdf)
- [Application demo video](3.3/TuitionFinder-Final-Demo-Video.mp4)

## Current models and exports

- [Complete use-case model](../../deliverables/1-use-case-model/README.md): the reviewed diagram, descriptions and their editable/exported copies now live together in `../../deliverables/1-use-case-model/`. The former copies in this folder were removed during that move.
- [Design model](../../deliverables/2-design-model/README.md): the reviewed Lab 3 design class diagrams, dialog map and architecture are the current graphical design. The copied analysis diagrams below retain their historical structure with scoped Parent amendments; they do not replace the reviewed design model.
- [Software Requirements Specification](Software_Requirements_Specification.docx) and [PDF](Software_Requirements_Specification.pdf): revision 3.12 retains the reviewed actor/registration corrections with the implemented lesson cart, optional multiple-child tags and same-subject/year comparison contract. Stable requirement and use-case identifiers are retained.

Revision 3.8 reconciles SRS 9.8, UC-09, the design/dialog notes, saved departure readiness and the OneMap planning policy with the [current comparison guide](../../docs/LESSON_COMPARISON.md). Comparison shows every selected lesson and historical origin/departure/duration/timestamp fields, warns for differing origins, and runs no matching/routing. Child filtering belongs only on Shortlist; a separate UC-13 frontend remains deferred.

## Parent journey Word document review

The 20 October reconciliation uses the incoming reviewed documents and diagrams as its base. It retains the abstract User actor, provider associations, registration correction flow, separate approval/publication and buffered lesson/import navigation. The lesson amendments are integrated into the reviewed use-case, CD0/CD3/CD6 and dialog masters, and into the affected Word/PDF exports.

| Document | Current alignment |
| --- | --- |
| [Software Requirements Specification](Software_Requirements_Specification.docx) | Centre discovery leads to a lesson cart, bottom count bar and atomic confirmation; optional multiple-child tags, twenty shared items and child filters; original history/snapshots and same-subject/year comparison. |
| [Use Case Descriptions](../../deliverables/1-use-case-model/Use_Case_Descriptions.docx) | UC-04/07 lead to the lesson cart; UC-08 reviews notes/child tags and confirms a batch, edits tags or removes entries; UC-09 compares 2–4 active same-subject/year lessons with all selected columns, retained selection and historical travel snapshots. The former automatic UC-09 includes of UC-07a/07b are removed from both descriptions and diagram. Explicit optional UC-13 travel retains separate prerequisites and remains deferred. |
| [Data Dictionary](Data_Dictionary.docx) | Stable entry identity, nullable Session/snapshot for historical centre-only saves, stable Session IDs and retirement; private immutable historical contexts; composite entry/child tag identity, cascading links and transient cart state; twenty total items. |
| [Class Diagram of Entity Classes](Class_Diagram_of_Entity_Classes.docx) | Scoped analysis ownership, lesson-entry and child-tag associations. The reviewed [CD6](../../deliverables/2-design-model/class-diagram/CD6_Entity_Classes_and_Persistence.png) provides current design attributes, associations and persistence constraints. |
| [Key Boundary and Control Classes](Key_Boundary_and_Control_Classes.docx) | Scoped Parent analysis responsibilities. The reviewed [CD3](../../deliverables/2-design-model/class-diagram/CD3_Shortlist_and_Comparison.png) includes cart/tag operations on the lesson control alongside retained centre-based compatibility APIs. |
| [Initial Dialog Map](Initial_Dialog_Map.docx) | The analysis map is retained as an analysis reference. The reviewed [Lab 3 dialog map](../../deliverables/2-design-model/dialog-map/Dialog_Map.png) governs current navigation, including the bottom bar/review modal, atomic save, tag editing and all-column comparison with saved travel history. |
| [Technology Stack Report](Technology_Stack_Recommendation_Report.docx) | Current stack, provider ownership, transactional cart, private tag table and development verification; genuine historical AI exchanges remain original. |

Reviewed all eight Lab 3 Word files and fifteen diagram masters on 21 October 2026. Revision 3.8 updates seven current Word documents and eight affected masters for optional budget/timetable/region restrictions, Public Transport (bus/train), automatic travel policy, concise matching cards and readable OneMap origin labels. The historical report in `../completed-documents/` remains unchanged. Matching PDF/PNG exports, overview aliases, the Parent analysis crop and embedded figures are regenerated from the current sources. Final verification: seven Word/PDF pairs (121 rendered pages), fifteen valid Excalidraw masters, readable PNG exports and 9 synchronised embedded figures. ZIP/XML/package relationships and all 270 use-case field labels pass checks. Retained node positions, sizes and connector geometry match the reviewed source; the application, tests, schema and migrations are unchanged during this documentation continuation. Reviewed node/connector geometry, use-case identities, genuine historical AI exchanges and Lab 1/2 originals are preserved.

This closes the scoped optional-filter, compact-results, readable-origin, comparison-child-filter, saved-departure and planning-policy export mismatches. It does not close broader D01/runtime design acceptance, human-account/provider/performance/production verification or D02. No application code, schema, migration history or database was changed by this documentation cycle. Current implementation evidence and deployment requirements remain in the [feature guides](../../docs/README.md) and [WORKFLOW.md](../../../WORKFLOW.md).

## Retained documents and supporting assets

- Class Diagram of Entity Classes, Key Boundary and Control Classes, Initial Dialog Map, Data Dictionary and Technology Stack Recommendation Report remain in this folder with their Word/PDF copies.
- `diagrams/` and `diagram-renders-v3/` hold copied analysis masters/exports with scoped Lab 3 amendments. `diagram-renders-v2/` and the original `lab2/` submission remain historical.
- [Centre registration analysis map](diagrams/Centre_Registration_Dialog_Map.excalidraw) and [approval/publication analysis model](diagrams/Centre_Approval_Publication_Model.excalidraw) remain supporting analysis references. The reviewed Lab 3 dialog/design model supersedes old navigation shorthand.
- Historical AI exchanges in the technology report are preserved; they do not substitute for the manual’s fresh Lab 3 AI comparison/evaluation or skeleton exercise.

Diagram edits retain the reviewed UML notation, sans-serif typography, clean strokes, restrained fills and straight/orthogonal connectors. Exported and embedded figures must be regenerated from the matching editable master when that model changes.


## Messaging reconciliation

Revision 3.9 (23 October 2026) reviews all eight Lab 3 Word files and fifteen editable diagram masters. Seven current Word/PDF pairs now record the implemented participant inbox/thread, context-owned safe retries/read acknowledgement, five-second thread/fifteen-second inbox checks, visibility cleanup, metadata fingerprints and sequential forward catch-up. The historical technology report in `../completed-documents/` remains unchanged; the current technology report records the subsequent implementation decision after its original AI material.

Four design masters and matching PNGs are updated: CD0, CD5, the reviewed dialog map and System Architecture. UI-09/UI-10 now show implemented MessagesPage states with solid borders; ConversationRepository and unrelated planned work retain their labels. The SRS embeds the refreshed dialog map. No entity schema or use-case relationship changes are necessary, so those masters and exports remain unchanged. All reviewed positions, dimensions, element IDs and connector geometry are preserved.

Verification: eight valid Word packages, seven refreshed PDF pairs with 128 rendered pages, all existing use-case template field labels retained, fifteen valid masters and readable PNGs, and a byte-identical SRS embedded dialog-map image. Protected application/test/schema/migration files, Lab1/2 originals and historical AI content are unchanged. This closes the scoped messaging export/status gap; broader D01, human-account, performance and production acceptance remain separate. No database or production action was performed.


## Account administration reconciliation

Revision 3.10, begun 23 October and verified 24 October 2026, reconciles public Auth-only signup before verified role/profile completion, the Accounts table and dedicated `/app/admin/accounts/:id` configuration page, intended-identity invitations, and permanent account/Auth/private-data deletion with anonymised shared history. Centre registrations are on the account page; the Accounts collection has no Registrations column. Returning preserves provider-owned list state. Suspend retains data; failed removal remains Pending deletion with explicit retry. Current centre ownership must transfer first. No roleless-account schema or signup persistence change is introduced.

Seven current Word/PDF pairs are refreshed. Nine diagram masters/PNG exports update account navigation, provider responsibilities, nullable identity links and deletion policy; all fifteen masters retain every existing element ID, position, size and connector. Six matching embedded figures are refreshed. The unchanged use-case graph needs no new actor or relationship. DOCX package/XML/relationship/template checks pass; genuine technology-report AI paragraphs and the separate historical report are preserved. The rendered set contains 129 pages. Lab1/2 and all migration files are unchanged. No database, provider or production action occurs in this reconciliation. Current UI evidence is 263 frontend tests plus type checks/build and a synthetic account list/detail/back-navigation check. Earlier 163 backend/32 rollback-only native tests remain separate dated evidence; live invitation delivery, actual Auth deletion, human-account, performance/release and broader D01 acceptance remain open.


## Discovery interaction reconciliation — 24 October 2026

T08 updates UC-03, SRS 3.6/3.8/3.11 and the existing initial/design dialog-map wording: pan then Search this area; zoom changes view only; whole-region scope remains whole-region; marker summary precedes View centre; optional centre keyword is distinct from address lookup. DiscoveryProvider retains pending/applied map state and filters. Three affected Word/PDF pairs and two existing diagram masters/PNGs are refreshed; matching embedded figures are current. Other documents require no T08 changes. All element IDs, positions, sizes and connectors are preserved. The 74 rendered pages in these three documents are reviewed (61 byte-identical to the previous reviewed render, 13 changed pages visually checked). Package/XML/relationship checks pass. Historical AI material, Lab1/2, environment and migrations remain unchanged. No database or production action; broader D01 and real-provider/human acceptance remain open.


## Discovery and API performance reconciliation — revision 3.11, 24 October 2026

Seven current Word/PDF pairs and four reviewed diagram masters/PNG exports now describe database-only centre keywords, full eligible counts, ≤200 map items, 20-centre pages, one optional coarse-to-local expansion and flat centre-detail links. Viewport refresh retains applied geography; Search this area alone applies the panned origin. Diagram geometry and historical AI/Lab1/2 originals are preserved. Transient map DTOs introduce no persistent entity or schema change.

SRS 10.3/10.10–10.12 set P2 acceptance targets: 10,000 published synthetic centres, 10 concurrent users, p95 successful API response ≤1 s, visible map ≤3 s and uncompressed JSON ≤512 KiB. Cached geometry eliminates per-centre provider calls; map reads omit Session collections. Candidate scanning remains, so **load performance is unverified**. No database/schema/migration/production change is included. The scoped T08 coursework/NFR wording gap is closed; broader D01, human/live-provider and load acceptance remain open. See the current Discovery guide and SRS for benchmark conditions and measurement requirements. Existing 177 backend/276 frontend checks are synthetic functional evidence, not a load benchmark.

Revision 3.11 verification: 135 rendered pages across seven Word/PDF pairs; 58 identical to previously reviewed renders, 77 changed pages visually checked. Package/XML/relationship/template and PDF bounds checks pass. Four diagram PNG exports preserve original dimensions; all fifteen master layouts and two refreshed embedded figures are verified. Protected historical/application/migration files are unchanged. No load-performance result is claimed.


## Centre details and timetable reconciliation — revision 3.12, 25 October 2026

The SRS and affected companions now record T09 local/provider contact, hours, rating/review count, attribution and distinct record/retrieval timestamps; independent loading, targeted provider retry with retained local/filter/page/cart state; and existing active-Parent/messaging restrictions. Stable centre-information IDs 4.1–4.10 remain; 4.11–4.13 specify five-lesson pagination, equal-height complete rows, full-timetable filters and explicit provider/missing-data recovery.

Updated working Word/PDF pairs: SRS, UC-04 in Use Case Descriptions, Data Dictionary, Key Boundary and Control Classes, Initial Dialog Map, and the current decision notes in Technology Stack Recommendation Report. The technology report's genuine original AI exchanges/version remain unchanged; its subsequent T09 decision notes are labelled 3.12. The unaffected entity analysis retains revision 3.11. Four existing diagram masters/PNGs are refreshed: CD0, CD2, the reviewed dialog map and System Architecture; the SRS embedded dialog map matches its export. The use-case graph and persistent entity model need no new relationship or schema change.

Verification: six refreshed Word/PDF pairs render to 125 pages; all 21 changed pages were visually reviewed and 104 match the prior render. The Initial Dialog Map adds one coherent T09 notes page; the full seven-pair current set now totals 136 pages. All 20 repository Word packages, XML/CRC checks, 15 diagram masters and PDF page bounds pass. Template field labels, styles, relationships, historical AI paragraphs and all existing diagram IDs/positions/dimensions/connectors are preserved; PNG dimensions match their previous exports. All 267 protected code, test, migration, credential and historical-file hashes match the cycle baseline. SRS performance requirements and time-display requirement 13.4 are unchanged. No new functional/native/live-provider/performance or production acceptance is claimed; no database or provider-account action occurred.

| Review | Status |
| --- | --- |
| T09 Word/PDF and diagram/model review | **OPEN — ready for human review** |
| Human UI/account acceptance | **OPEN** |
| Live-provider and performance acceptance | **OPEN / unverified** |
| Broader D01–D03 and V01–V04 | **OPEN** |

T10/T11 remain separate. This reconciliation does not authorise implementation of a ratings alternative or enable Google billing.

## T10 scoped authentication reconciliation — 25 October 2026

Within revision 3.12, UC-02 and Initial Dialog Map Word/PDF wording now records safe internal continuation, required setup only, fresh role checks, no mutation replay and public Browse logout recovery. Existing UC-02 alternative-flow IDs, template fields, invitation/pending-centre restrictions and diagram relationships are preserved. SRS 2.6 already specifies the behaviour; no SRS or diagram master/PNG/embedded-figure change is required. Reviewed diagram geometry and historical material remain unchanged.

The two refreshed pairs total 44 pages: eight changed pages visually reviewed, 36 pixel-identical to baseline. Package/XML/CRC and PDF bounds checks pass. This is scoped wording reconciliation, not a new full-document model approval. Word/PDF, diagram/model, human-account and live-provider reviews remain **OPEN**; D01–D03/V01–V04 remain open. Local implementation evidence is recorded separately in AUTH_NAVIGATION.md; T11 is not started.

## Latest implementation follow-up — 26 October 2026

T11 and hourly-only centre writes are implemented and locally verified under FRONTEND.md and HOURLY_OFFERINGS.md. SRS 13.2/13.4 already require adjacent validation and 12-hour time display; their normative text is unchanged. This cycle does not regenerate Word/PDF or diagram exports. Scoped wording reconciliation for device-only Browse origin, child-edit Cancel and rejection of new monthly centre writes remains **OPEN under D01**, together with existing human Word/PDF/model reviews. No previous rendered-page or diagram review count is presented as verification of this latest implementation. Historical Lab1/2/AI exchanges and reviewed graphical layouts are preserved.
