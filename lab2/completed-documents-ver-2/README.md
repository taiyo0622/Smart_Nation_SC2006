# Lab 2 Completed Documents — Version 2

This folder is the submission-ready Lab 2 set for **TuitionFinder SG**. The original `completed-documents` folder is unchanged.

## Manual deliverables

1. **Complete Use Case Diagram** — `Complete_Use_Case_Diagram.pdf`
2. **Use Case Descriptions** — `Use_Case_Descriptions.docx` and `.pdf`
3. **Class Diagram of Entity Classes** — `Class_Diagram_of_Entity_Classes.docx` and `.pdf`
4. **Key Boundary and Control Classes** — `Key_Boundary_and_Control_Classes.docx` and `.pdf`
5. **Initial Dialog Map** — `Initial_Dialog_Map.docx` and `.pdf`
6. **Technology Stack Recommendation Report** — `Technology_Stack_Recommendation_Report.docx` and `.pdf`

## Supporting documents

- **Software Requirements Specification** — retained as the authoritative requirements baseline.
- **Data Dictionary** — retained to define the data model used by the entity classes.

## Diagram sources

- The four authoritative, editable Excalidraw masters are:
  - `diagrams/Complete_Use_Case_Diagram.excalidraw`
  - `diagrams/Class_Diagram_of_Entity_Classes.excalidraw`
  - `diagrams/Key_Boundary_and_Control_Classes.excalidraw`
  - `diagrams/Initial_Dialog_Map.excalidraw`
- Validated overview and detail PNGs used by the documents are in `diagram-renders-v2/`.
- Superseded version-1 diagram sources and previews are archived in `diagrams/legacy-v1/`; they are not submission artifacts.
- Selected sequence diagrams are retained only as supplementary design material in `diagrams/supplementary-sequences/`; they are not a separate required Lab 2 deliverable.

The dialog map is the required dynamic model. It is therefore delivered as one coherent document, rather than as separate competing “dynamic models” and “dialog map” reports.

The conceptual model, analysis class diagram and dialog map follow the supplied lecture notation. Entity classes use UML compartments, plain association lines, and separate multiplicity labels at each association end. Boundary, control and entity classes use the lecture's graphical stereotype signs and dashed directed usage dependencies such as `<<call>>`, `<<read>>` and `<<create>>`. UI screens use rounded state shapes, UML start/end nodes, `event [guard] / action` transition labels, and short orthogonal return paths. The repository's Excalidraw skill now records the lecture as the primary notation authority so later revisions retain the same orientation while preserving the skill's spacing, routing and rendering quality.
