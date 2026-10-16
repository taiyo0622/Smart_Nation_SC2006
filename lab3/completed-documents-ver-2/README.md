# Lab 3 coursework document set

These are the Lab 3 working copies of every Lab 2 document/supporting asset. Lab 2 originals and genuine historical AI exchanges remain unchanged. Use [current feature documentation](../docs/README.md) with [WORKFLOW.md](../../WORKFLOW.md); unmet requirements remain in scope even when their UI is unfinished.

## Export status and diagrams

Word/PDF text copies include hourly prices/explicit units, OneMap/five regions, JC years without exam pathways, Supabase password authentication and details-only registration followed by approval and later lessons. Their older implementation-status remarks are not current code status.

Exported centre navigation still needs My centres, separate lesson/import pages, log-only status and rejected corrections. The current [Registration](../docs/CENTRE_REGISTRATION.md) and [Management](../docs/CENTRE_MANAGEMENT.md) guides govern those flows. The copied SRS/use cases/dialog exports also need the accepted nationwide UC-07 candidate scope, map-independent preference/result state, explicit optional device-origin action and preference recovery/Cancel refinements. The [Preferences and ranking guide](../docs/PREFERENCE_RANKING.md) governs this accepted behaviour; complete travel remains a separate T05/R01 feature. Full runtime class/dialog/architecture reconciliation remains D01, not a completed deliverable.

- [Centre dialog map](diagrams/Centre_Registration_Dialog_Map.excalidraw) — [preview](diagram-renders-v3/Centre_Registration_Dialog_Map.png); retains earlier status-to-management navigation.
- [Approval/publication model](diagrams/Centre_Approval_Publication_Model.excalidraw) — [preview](diagram-renders-v3/Centre_Approval_Publication_Model.png); approval and visibility are separate, with zero lessons valid before first publication.
- [Complete use-case diagram](diagrams/Complete_Use_Case_Diagram.excalidraw) — [preview](diagram-renders-v3/Complete_Use_Case_Diagram.png), [PDF](Complete_Use_Case_Diagram.pdf); UC-11 includes offered lessons, with details-only registration and approved-owner notes. Actors/relationships are retained.

## Copied and revised documents

1. **Complete Use Case Diagram** — `Complete_Use_Case_Diagram.pdf`
2. **Use Case Descriptions** — `Use_Case_Descriptions.docx` and `.pdf`
3. **Class Diagram of Entity Classes** — `Class_Diagram_of_Entity_Classes.docx` and `.pdf`
4. **Key Boundary and Control Classes** — `Key_Boundary_and_Control_Classes.docx` and `.pdf`
5. **Initial Dialog Map** — `Initial_Dialog_Map.docx` and `.pdf`
6. **Technology Stack Recommendation Report** — `Technology_Stack_Recommendation_Report.docx` and `.pdf`

## Supporting documents

- **Software Requirements Specification** — revised Lab 3 requirements baseline, with unchanged requirements retained.
- **Data Dictionary** — retained to define the data model used by the entity classes.

## Copied historical diagram sources

- The copied editable Lab 2 analysis masters are:
  - `diagrams/Complete_Use_Case_Diagram.excalidraw`
  - `diagrams/Class_Diagram_of_Entity_Classes.excalidraw`
  - `diagrams/Key_Boundary_and_Control_Classes.excalidraw`
  - `diagrams/Initial_Dialog_Map.excalidraw`
- All seven existing PNG renders are retained as historical copies under `diagram-renders-v2/`. The complete use-case master and its `diagram-renders-v3/` export now contain the agreed Lab 3 wording/annotations; its SRS and use-case-description figures are updated too. Other copied full-system figures remain historical Lab 2 analysis references, not completed Lab 3 runtime design diagrams. Current text and focused Lab 3 revision figures supersede conflicting shorthand. Full runtime design-model reconciliation remains separate; historical diagrams must not override current fee, region or registration-route requirements.
- The conceptual model is one unified class diagram: each entity appears once and the model is not divided into contextual panels. The dialog map is a separate, connected state-machine diagram inside one TuitionFinder SG system boundary; role guards connect account access to the Parent, Centre Representative and Administrator paths. Both diagrams use straight or right-angle connectors only.

The dialog map is the required dynamic model. It is therefore delivered as one coherent document, rather than as separate competing “dynamic models” and “dialog map” reports.

The technology report preserves its original AI exchange and appends later Lab 3 decisions. It does not substitute for the manual's fresh Lab 3 AI comparison/evaluation report or separate TODO-only skeleton exercise. No Google verification/review-text flow or automatic approval is introduced by these revisions.

The use-case master directly reuses the Lab 1 Excalidraw model and adds the missing System Administrator association to UC-02. The conceptual model, analysis class diagram and dialog map follow the supplied lecture notation while sharing the Lab 1 visual language: clean sans-serif text, zero roughness, 1.5 px strokes, a white canvas and restrained pale fills. Entity classes use UML compartments, plain association lines, and separate multiplicity labels at each association end. Boundary, control and entity classes use the lecture's graphical stereotype signs and dashed directed usage dependencies such as `<<call>>`, `<<read>>` and `<<create>>`; account registration explicitly creates the `Account`, while sign-in reads the `Account` and creates the `Session`. UI screens use rounded state shapes, UML start/end nodes, `event [guard] / action` transition labels, and short orthogonal return paths. The repository's Excalidraw skill records both the lecture notation and the Lab 1 style authority so later revisions retain the same semantics and presentation.
