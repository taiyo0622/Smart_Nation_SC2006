# Lab 3 coursework document set

These are the Lab 3 working copies of the coursework documents. Lab 2 originals and genuine historical AI exchanges remain unchanged. Follow [WORKFLOW.md](../../WORKFLOW.md) and the [current feature guides](../docs/README.md).

## Current models and exports

- [Complete use-case model](../use-case-model/README.md): the reviewed diagram, descriptions and their editable/exported copies now live together in `../use-case-model/`. The former copies in this folder were removed during that move.
- [Design model](../design-model/README.md): the reviewed Lab 3 design class diagrams, dialog map and architecture are the current graphical design. The copied analysis diagrams below retain their historical structure with scoped Parent amendments; they do not replace the reviewed design model.
- [Software Requirements Specification](Software_Requirements_Specification.docx) and [PDF](Software_Requirements_Specification.pdf): revision 3.6 combines the reviewed actor/registration corrections with the implemented lesson cart, optional multiple-child tags and same-subject/year comparison contract. Stable requirement and use-case identifiers are retained.

Current export limit: the later comparison-page refinement removes the child selector and always shows all selected same-subject/year lessons. Revision 3.6 SRS 9.8, UC-09 and comparison-filter diagram wording still require reconciliation; the [current comparison guide](../docs/LESSON_COMPARISON.md) governs. The cart, child-tag schema and shortlist child filters remain valid.

## Parent journey Word document review

The 18 October reconciliation uses the incoming reviewed documents and diagrams as its base. It retains the abstract User actor, provider associations, registration correction flow, separate approval/publication and buffered lesson/import navigation. The lesson amendments are integrated into the reviewed use-case, CD0/CD3/CD6 and dialog masters, and into the affected Word/PDF exports.

| Document | Current alignment |
| --- | --- |
| [Software Requirements Specification](Software_Requirements_Specification.docx) | Centre discovery leads to a lesson cart, bottom count bar and atomic confirmation; optional multiple-child tags, twenty shared items and child filters; original history/snapshots and same-subject/year comparison. |
| [Use Case Descriptions](../use-case-model/Use_Case_Descriptions.docx) | UC-04/07 lead to the lesson cart; UC-08 reviews notes/child tags and confirms a batch, edits tags or removes entries; UC-09 compares 2–4 active same-subject/year lessons with child column filters and retained selection. The former automatic UC-09 includes of UC-07a/07b are removed from both descriptions and diagram. Explicit optional UC-13 travel retains separate prerequisites and remains deferred. |
| [Data Dictionary](Data_Dictionary.docx) | Stable entry identity, nullable Session/snapshot for historical centre-only saves, stable Session IDs and retirement; private immutable historical contexts; composite entry/child tag identity, cascading links and transient cart state; twenty total items. |
| [Class Diagram of Entity Classes](Class_Diagram_of_Entity_Classes.docx) | Scoped analysis ownership, lesson-entry and child-tag associations. The reviewed [CD6](../design-model/class-diagram/CD6_Entity_Classes_and_Persistence.png) provides current design attributes, associations and persistence constraints. |
| [Key Boundary and Control Classes](Key_Boundary_and_Control_Classes.docx) | Scoped Parent analysis responsibilities. The reviewed [CD3](../design-model/class-diagram/CD3_Shortlist_and_Comparison.png) includes cart/tag operations on the lesson control alongside retained centre-based compatibility APIs. |
| [Initial Dialog Map](Initial_Dialog_Map.docx) | The analysis map is retained as an analysis reference. The reviewed [Lab 3 dialog map](../design-model/dialog-map/Dialog_Map.png) governs current navigation, including the bottom bar/review modal, atomic save, tag editing and comparison child filters. |
| [Technology Stack Report](Technology_Stack_Recommendation_Report.docx) | Current stack, provider ownership, transactional cart, private tag table and development verification; genuine historical AI exchanges remain original. |

All seven current Word documents, their matching PDF exports and affected reviewed/analysis diagram exports were regenerated and visually checked on 18 October 2026 (118 Word/PDF pages; nine affected diagram masters). They document cart review/atomic confirmation, child-tag ownership and deletion, shortlist/comparison filters and the entry-child join relation. The Technology Stack report retains its genuine historical AI exchanges and updates only its current implementation summary. The lesson implementation and development migration are complete; current verification evidence and remaining human acceptance limits are recorded in the feature guides. See [Shortlist](../docs/SHORTLIST.md), [Lesson comparison](../docs/LESSON_COMPARISON.md), [priorities](../docs/TASK_PRIORITIES.md) and the prominent migration warning in [WORKFLOW.md](../../WORKFLOW.md). Travel/provider acceptance, broader design acceptance and the fresh Lab 3 AI evaluation remain separate work.

## Retained documents and supporting assets

- Class Diagram of Entity Classes, Key Boundary and Control Classes, Initial Dialog Map, Data Dictionary and Technology Stack Recommendation Report remain in this folder with their Word/PDF copies.
- `diagrams/` and `diagram-renders-v3/` hold copied analysis masters/exports with scoped Lab 3 amendments. `diagram-renders-v2/` and the original `lab2/` submission remain historical.
- [Centre registration analysis map](diagrams/Centre_Registration_Dialog_Map.excalidraw) and [approval/publication analysis model](diagrams/Centre_Approval_Publication_Model.excalidraw) remain supporting analysis references. The reviewed Lab 3 dialog/design model supersedes old navigation shorthand.
- Historical AI exchanges in the technology report are preserved; they do not substitute for the manual’s fresh Lab 3 AI comparison/evaluation or skeleton exercise.

Diagram edits retain the reviewed UML notation, sans-serif typography, clean strokes, restrained fills and straight/orthogonal connectors. Exported and embedded figures must be regenerated from the matching editable master when that model changes.
