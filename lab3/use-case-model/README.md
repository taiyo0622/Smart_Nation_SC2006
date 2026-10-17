# Lab 3 Use Case Model — TuitionFinder SG

This folder holds the Lab 3 **Complete Use Case model (diagram and descriptions)** deliverable (Lab 3 manual §4).
The `.excalidraw` file is the editable master of the diagram, and the `.png` and `.pdf` beside it are its exports.
The descriptions' Appendix A embeds the same diagram.

## Contents

| File | What it is |
|---|---|
| [Complete_Use_Case_Diagram.pdf](Complete_Use_Case_Diagram.pdf) | The complete use case diagram (UC-01 – UC-16, UC-07a, UC-07b), revision 3.4. |
| [Complete_Use_Case_Diagram.png](Complete_Use_Case_Diagram.png) | PNG export of the same diagram. |
| [Complete_Use_Case_Diagram.excalidraw](Complete_Use_Case_Diagram.excalidraw) | Editable master. |
| [Use_Case_Descriptions.pdf](Use_Case_Descriptions.pdf) | One description per use case, in the course template (Lec 4 slide 17). |
| [Use_Case_Descriptions.docx](Use_Case_Descriptions.docx) | Editable source of the descriptions. |

Related documents stay where they were: the SRS and Data Dictionary in [`../completed-documents-ver-2/`](../completed-documents-ver-2/README.md), and the design model in [`../design-model/`](../design-model/README.md).
The Lab 2 versions are in `../../lab2/completed-documents-ver-2/`, and the old Lab 2 render is `../completed-documents-ver-2/diagram-renders-v2/Complete_Use_Case_Diagram.png`.

## Regenerating

Edit the `.excalidraw` master in Excalidraw (or the VS Code extension) and export the PNG and PDF.
To render from the command line, starting at the repository root:

```bash
cd excalidraw-diagram-skill/references
uv run python render_excalidraw.py ../../lab3/use-case-model/Complete_Use_Case_Diagram.excalidraw --width 1820 --scale 4
```

After changing the diagram, replace the Appendix A figure in `Use_Case_Descriptions.docx` and regenerate its PDF.
Every «include» and «extend» drawn on the diagram must also appear in the Includes field of the matching description, and the other way round.
