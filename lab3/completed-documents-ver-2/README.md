# Lab 3 coursework document set

These are the Lab 3 working copies of every Lab 2 document/supporting asset. Lab 2 originals and genuine historical AI exchanges remain unchanged. Use [current feature documentation](../docs/README.md) with [WORKFLOW.md](../../WORKFLOW.md); unmet requirements remain in scope even when their UI is unfinished.

## Export status and diagrams

Word/PDF text copies include hourly prices/explicit units, OneMap/five regions, JC years without exam pathways, Supabase password authentication and details-only registration followed by approval and later lessons. Revision 3.3 also includes the accepted Parent preference/matching and Shortlist contracts below.

Exported centre navigation still needs My centres, separate lesson/import pages, log-only status and rejected corrections. The current [Registration](../docs/CENTRE_REGISTRATION.md) and [Management](../docs/CENTRE_MANAGEMENT.md) guides govern those flows. The SRS/use cases/dialog exports include nationwide UC-07 candidate scope, map-independent preference/result state, explicit optional device-origin action and preference recovery/Cancel refinements. The [Preferences and ranking guide](../docs/PREFERENCE_RANKING.md) governs this accepted behaviour; complete travel remains a separate T05/R01 feature. Full runtime class/dialog/architecture reconciliation remains D01, not a completed deliverable.

- [Centre dialog map](diagrams/Centre_Registration_Dialog_Map.excalidraw) — [preview](diagram-renders-v3/Centre_Registration_Dialog_Map.png); retains earlier status-to-management navigation.
- [Approval/publication model](diagrams/Centre_Approval_Publication_Model.excalidraw) — [preview](diagram-renders-v3/Centre_Approval_Publication_Model.png); approval and visibility are separate, with zero lessons valid before first publication.
- [Complete use-case diagram](../use-case-model/Complete_Use_Case_Diagram.excalidraw) — [preview](../use-case-model/Complete_Use_Case_Diagram.png), [PDF](../use-case-model/Complete_Use_Case_Diagram.pdf); now in [`../use-case-model/`](../use-case-model/README.md). Revision 3.4 adds the abstract User actor, every include/extend relationship from the descriptions, named extension points and the missing provider associations.

## Parent journey Word document review

The six Word documents and matching PDFs were aligned with the accepted Parent Preferences/Matching and Shortlist contracts on 16 October 2026 (revision 3.3). Stable requirement/use-case IDs are retained; new requirements use 6.13–6.14 and 8.10–8.15, and new dialog actions use T65–T67.
On 17 October 2026 the SRS moved to revision 3.4 alongside the use case model: 15.1 now names the Tuition Centre Representative (who may not yet be signed in), and 16.6 and the scope no longer mention user-facing private drafts.

| Document | Final alignment |
| --- | --- |
| [Software Requirements Specification](Software_Requirements_Specification.docx) | Nationwide published matching candidates; explicit device-origin selection and Clear origin Save/Cancel; ranking independent of travel eligibility; shared 20-centre list, same-Session subject/day filters, private historical contexts, notes, deduplication, unavailable/legacy recovery and no Context saved feedback. |
| [Use Case Descriptions](../use-case-model/Use_Case_Descriptions.docx) | UC-04/07 capture the actual source; UC-06 covers optional origin and ranking-only recovery; UC-08 is independent of children/preferences. UC-09/13 retain their separate comparison prerequisites. |
| [Data Dictionary](Data_Dictionary.docx) | Capacity `0..20`; `foundContexts` JSONB/default empty; server IDs/times, MATCHING/DISCOVERY/DETAILS values, optional note up to 200 characters, privacy, immutable history and deletion/deduplication rules; independent transient filters/note drafts. |
| [Class Diagram of Entity Classes](Class_Diagram_of_Entity_Classes.docx) | Shared ownership, `0..20`, context collection and immutable value type, append/deduplicate responsibility; updated master and embedded model. |
| [Key Boundary and Control Classes](Key_Boundary_and_Control_Classes.docx) | List/filter state is independent of comparison context; owner-scoped list, snapshot validation, atomic append/deduplication and capacity enforcement; request-scoped actors and provider-owned workflow state; updated Parent analysis band. |
| [Initial Dialog Map](Initial_Dialog_Map.docx) | UI-07 independence, 20-centre guard, distinct-context saves at capacity, filters/history, note/retry states and origin draft actions; updated connected master and embedded map. |

The three affected editable Excalidraw masters and their current PNG exports under `diagram-renders-v3/` accompany these documents. Corresponding PDFs were regenerated from the edited Word files and visually checked. The complete use-case graph retains its actors, IDs and relationships. Technology Stack and historical AI exchanges require no change for this cycle; Lab 2 originals and `diagram-renders-v2/` remain historical.

This scoped alignment does not close D01's remaining centre-navigation, runtime design-class or architecture reconciliation, D02's fresh AI evaluation, comparison UI, or travel/provider acceptance. Current feature guides and the audit retain those gaps.

## Copied and revised documents

1. **Complete Use Case Diagram** — moved to [`../use-case-model/`](../use-case-model/README.md)
2. **Use Case Descriptions** — moved to [`../use-case-model/`](../use-case-model/README.md)
3. **Class Diagram of Entity Classes** — `Class_Diagram_of_Entity_Classes.docx` and `.pdf`
4. **Key Boundary and Control Classes** — `Key_Boundary_and_Control_Classes.docx` and `.pdf`
5. **Initial Dialog Map** — `Initial_Dialog_Map.docx` and `.pdf`
6. **Technology Stack Recommendation Report** — `Technology_Stack_Recommendation_Report.docx` and `.pdf`

## Supporting documents

- **Software Requirements Specification** — revised Lab 3 requirements baseline, with unchanged requirements retained.
- **Data Dictionary** — retained to define the data model used by the entity classes.

## Copied historical diagram sources

- The copied editable Lab 2 analysis masters are:
  - `../use-case-model/Complete_Use_Case_Diagram.excalidraw` (moved out of `diagrams/`)
  - `diagrams/Class_Diagram_of_Entity_Classes.excalidraw`
  - `diagrams/Key_Boundary_and_Control_Classes.excalidraw`
  - `diagrams/Initial_Dialog_Map.excalidraw`
- All seven existing PNG renders are retained as historical copies under `diagram-renders-v2/`. The complete use-case master and its `diagram-renders-v3/` export contain agreed Lab 3 wording/annotations. Current v3 entity, Parent boundary/control and dialog exports include the scoped Parent refinements; embedded figures in the six aligned documents use those exports. The remaining full-system analysis content is not a completed Lab 3 runtime design model. Current text and focused Lab 3 revision figures supersede conflicting shorthand. Full runtime design-model reconciliation remains separate; historical diagrams must not override current fee, region or registration-route requirements.
- The conceptual model is one unified class diagram: each entity appears once and the model is not divided into contextual panels. The dialog map is a separate, connected state-machine diagram inside one TuitionFinder SG system boundary; role guards connect account access to the Parent, Centre Representative and Administrator paths. Both diagrams use straight or right-angle connectors only.

The dialog map is the required dynamic model. It is therefore delivered as one coherent document, rather than as separate competing “dynamic models” and “dialog map” reports.

The technology report preserves its original AI exchange and appends later Lab 3 decisions. It does not substitute for the manual's fresh Lab 3 AI comparison/evaluation report or separate TODO-only skeleton exercise. No Google verification/review-text flow or automatic approval is introduced by these revisions.

The use-case master directly reuses the Lab 1 Excalidraw model and adds the missing System Administrator association to UC-02. The conceptual model, analysis class diagram and dialog map follow the supplied lecture notation while sharing the Lab 1 visual language: clean sans-serif text, zero roughness, 1.5 px strokes, a white canvas and restrained pale fills. Entity classes use UML compartments, plain association lines, and separate multiplicity labels at each association end. Boundary, control and entity classes use the lecture's graphical stereotype signs and dashed directed usage dependencies such as `<<call>>`, `<<read>>` and `<<create>>`; account registration explicitly creates the `Account`, while sign-in reads the `Account` and creates the `Session`. UI screens use rounded state shapes, UML start/end nodes, `event [guard] / action` transition labels, and short orthogonal return paths. The repository's Excalidraw skill records both the lecture notation and the Lab 1 style authority so later revisions retain the same semantics and presentation.
