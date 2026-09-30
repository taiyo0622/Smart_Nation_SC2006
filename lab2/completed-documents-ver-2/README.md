# Lab 2 Completed Documents — Version 2

This folder is the sole submission-ready Lab 2 set for **TuitionFinder SG**. Superseded documents, diagrams, previews and working files have been removed from the repository's `lab2` area.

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

- The authoritative, editable Excalidraw masters are:
  - `diagrams/Complete_Use_Case_Diagram.excalidraw`
  - `diagrams/Class_Diagram_of_Entity_Classes.excalidraw`
  - `diagrams/Key_Boundary_and_Control_Classes.excalidraw`
  - `diagrams/Initial_Dialog_Map.excalidraw`
- The three approved renders embedded in the Lab 2 documents are `diagram-renders-v2/Complete_Use_Case_Diagram.png`, `diagram-renders-v2/Entity_Model_Overview.png` and `diagram-renders-v2/Dialog_Map_Overview.png`. The boundary/control report continues to use its own required analysis-class renders.
- The conceptual model is one unified class diagram: each entity appears once and the model is not divided into contextual panels. The dialog map is a separate, connected state-machine diagram inside one TuitionFinder SG system boundary; role guards connect account access to the Parent, Centre Representative and Administrator paths. Both diagrams use straight or right-angle connectors only.

The dialog map is the required dynamic model. It is therefore delivered as one coherent document, rather than as separate competing “dynamic models” and “dialog map” reports.

The use-case master directly reuses the Lab 1 Excalidraw model and adds the missing System Administrator association to UC-02. The conceptual model, analysis class diagram and dialog map follow the supplied lecture notation while sharing the Lab 1 visual language: clean sans-serif text, zero roughness, 1.5 px strokes, a white canvas and restrained pale fills. Entity classes use UML compartments, plain association lines, and separate multiplicity labels at each association end. Boundary, control and entity classes use the lecture's graphical stereotype signs and dashed directed usage dependencies such as `<<call>>`, `<<read>>` and `<<create>>`; account registration explicitly creates the `Account`, while sign-in reads the `Account` and creates the `Session`. UI screens use rounded state shapes, UML start/end nodes, `event [guard] / action` transition labels, and short orthogonal return paths. The repository's Excalidraw skill records both the lecture notation and the Lab 1 style authority so later revisions retain the same semantics and presentation.
