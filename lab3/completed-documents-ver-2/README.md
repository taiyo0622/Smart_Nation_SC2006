# Lab 3 coursework document set

These are the Lab 3 working copies of the coursework documents. Lab 2 originals and genuine historical AI exchanges remain unchanged. Follow [WORKFLOW.md](../../WORKFLOW.md) and the [current feature guides](../docs/README.md).

## Current models and exports

- [Complete use-case model](../use-case-model/README.md): the reviewed diagram, descriptions and their editable/exported copies now live together in `../use-case-model/`. The former copies in this folder were removed during that move.
- [Design model](../design-model/README.md): the reviewed Lab 3 design class diagrams, dialog map and architecture are the current graphical design. The copied analysis diagrams below retain their historical structure with scoped Parent amendments; they do not replace the reviewed design model.
- [Software Requirements Specification](Software_Requirements_Specification.docx) and [PDF](Software_Requirements_Specification.pdf): revision 3.10 retains the reviewed actor/registration corrections with the implemented lesson cart, optional multiple-child tags and same-subject/year comparison contract. Stable requirement and use-case identifiers are retained.

Revision 3.8 reconciles SRS 9.8, UC-09, the design/dialog notes, saved departure readiness and the OneMap planning policy with the [current comparison guide](../docs/LESSON_COMPARISON.md). Comparison shows every selected lesson and historical origin/departure/duration/timestamp fields, warns for differing origins, and runs no matching/routing. Child filtering belongs only on Shortlist; a separate UC-13 frontend remains deferred.

## Parent journey Word document review

The 20 October reconciliation uses the incoming reviewed documents and diagrams as its base. It retains the abstract User actor, provider associations, registration correction flow, separate approval/publication and buffered lesson/import navigation. The lesson amendments are integrated into the reviewed use-case, CD0/CD3/CD6 and dialog masters, and into the affected Word/PDF exports.

| Document | Current alignment |
| --- | --- |
| [Software Requirements Specification](Software_Requirements_Specification.docx) | Centre discovery leads to a lesson cart, bottom count bar and atomic confirmation; optional multiple-child tags, twenty shared items and child filters; original history/snapshots and same-subject/year comparison. |
| [Use Case Descriptions](../use-case-model/Use_Case_Descriptions.docx) | UC-04/07 lead to the lesson cart; UC-08 reviews notes/child tags and confirms a batch, edits tags or removes entries; UC-09 compares 2–4 active same-subject/year lessons with all selected columns, retained selection and historical travel snapshots. The former automatic UC-09 includes of UC-07a/07b are removed from both descriptions and diagram. Explicit optional UC-13 travel retains separate prerequisites and remains deferred. |
| [Data Dictionary](Data_Dictionary.docx) | Stable entry identity, nullable Session/snapshot for historical centre-only saves, stable Session IDs and retirement; private immutable historical contexts; composite entry/child tag identity, cascading links and transient cart state; twenty total items. |
| [Class Diagram of Entity Classes](Class_Diagram_of_Entity_Classes.docx) | Scoped analysis ownership, lesson-entry and child-tag associations. The reviewed [CD6](../design-model/class-diagram/CD6_Entity_Classes_and_Persistence.png) provides current design attributes, associations and persistence constraints. |
| [Key Boundary and Control Classes](Key_Boundary_and_Control_Classes.docx) | Scoped Parent analysis responsibilities. The reviewed [CD3](../design-model/class-diagram/CD3_Shortlist_and_Comparison.png) includes cart/tag operations on the lesson control alongside retained centre-based compatibility APIs. |
| [Initial Dialog Map](Initial_Dialog_Map.docx) | The analysis map is retained as an analysis reference. The reviewed [Lab 3 dialog map](../design-model/dialog-map/Dialog_Map.png) governs current navigation, including the bottom bar/review modal, atomic save, tag editing and all-column comparison with saved travel history. |
| [Technology Stack Report](Technology_Stack_Recommendation_Report.docx) | Current stack, provider ownership, transactional cart, private tag table and development verification; genuine historical AI exchanges remain original. |

Reviewed all eight Lab 3 Word files and fifteen diagram masters on 21 October 2026. Revision 3.8 updates seven current Word documents and eight affected masters for optional budget/timetable/region restrictions, Public Transport (bus/train), automatic travel policy, concise matching cards and readable OneMap origin labels. The historical report in `../completed-documents/` remains unchanged. Matching PDF/PNG exports, overview aliases, the Parent analysis crop and embedded figures are regenerated from the current sources. Final verification: seven Word/PDF pairs (121 rendered pages), fifteen valid Excalidraw masters, readable PNG exports and 9 synchronised embedded figures. ZIP/XML/package relationships and all 270 use-case field labels pass checks. Retained node positions, sizes and connector geometry match the reviewed source; the application, tests, schema and migrations are unchanged during this documentation continuation. Reviewed node/connector geometry, use-case identities, genuine historical AI exchanges and Lab 1/2 originals are preserved.

This closes the scoped optional-filter, compact-results, readable-origin, comparison-child-filter, saved-departure and planning-policy export mismatches. It does not close broader D01/runtime design acceptance, human-account/provider/performance/production verification or D02. No application code, schema, migration history or database was changed by this documentation cycle. Current implementation evidence and deployment requirements remain in the [feature guides](../docs/README.md) and [WORKFLOW.md](../../WORKFLOW.md).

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
