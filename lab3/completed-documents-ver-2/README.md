# Lab 3 working document set

## Approved revision 3.3 — reconciliation pending

See [implemented centre management navigation and confirmed overwrite import](../docs/CENTRE_MANAGEMENT_REVISION.md). My centres is the management entry point; Registration status is a log only; lesson entry is a separate page. Import replaces the destination's editable lesson buffer after a warning if any draft/listings exist, without changing the source or publishing automatically. Word/PDF files and dialog-map exports below still reflect revision 3.2; broader export reconciliation is deferred by agreement, not an implementation prerequisite. The focused revision's navigation sketch governs this delta.

## Latest centre onboarding revision 3.2

Approved documentation and locally implemented flow: [register details first → administrator approval → add offered lessons separately](../docs/CENTRE_ONBOARDING_REVISION.md). New approved centres stay hidden until the first complete lesson is published. The revised text copies supersede the older registration wizard/approval-publication coupling. Word/PDF “implementation pending” remarks record the earlier documentation-signoff stage; the linked implementation record now supersedes those status remarks. The diagrams remain the approved contract, not a production-deployment claim.

New editable, scope-specific UML diagrams:

- [Centre registration dialog map](diagrams/Centre_Registration_Dialog_Map.excalidraw) — [PNG preview](diagram-renders-v3/Centre_Registration_Dialog_Map.png).
- [Centre approval/publication data model](diagrams/Centre_Approval_Publication_Model.excalidraw) — [PNG preview](diagram-renders-v3/Centre_Approval_Publication_Model.png).
- [Complete use-case diagram](diagrams/Complete_Use_Case_Diagram.excalidraw) — [PNG preview](diagram-renders-v3/Complete_Use_Case_Diagram.png) and [PDF](Complete_Use_Case_Diagram.pdf). UC-11 now explicitly includes offered lessons; notes clarify details-only registration, approved-owner access and approval versus publication. Actors and relationships are unchanged. Updated figures are embedded in the SRS and use-case descriptions.

These are focused replacements for the centre flow/invariants, not a claim that all historical full-system diagrams are now complete runtime designs. The use-case diagram topology is unchanged; UC-10/11/16 descriptions change. Updated scoped figures are appended to the dialog-map and entity-model Word/PDF documents. Original Lab 2 files and historical AI exchanges remain unchanged.

Copied from every file in `lab2/completed-documents-ver-2/`, then revised on 15 October 2026 for the agreed Lab 3 changes. The originals remain unchanged. The earlier technology report also has a complete copy in [completed-documents](../completed-documents/README.md).

Use this set with [WORKFLOW.md](../../WORKFLOW.md), the [agreed revision record](../docs/REQUIREMENTS_REVISION.md) and [implementation audit](../docs/FEATURE_AUDIT.md). Requirements describe intended behaviour; unmet requirements are not removed because their frontend is unfinished. Word/PDF text revisions incorporate hourly offered lessons, explicit budget units, OneMap geography, North-East, JC years, Supabase password authentication and separate registration/status routes. The later 15 October revision removes exam pathways: configuration is year → subject → format. Legacy metadata is ignored, not used to classify years.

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
