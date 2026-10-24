# Lab 3 Use Case Model — TuitionFinder SG

This folder holds the Lab 3 **Complete Use Case model (diagram and descriptions)** deliverable (Lab 3 manual §4).
The `.excalidraw` file is the editable master of the diagram, and the `.png` and `.pdf` beside it are its exports.
The descriptions' Appendix A embeds the same diagram.

## Contents

| File | What it is |
|---|---|
| [Complete_Use_Case_Diagram.pdf](Complete_Use_Case_Diagram.pdf) | The complete use case diagram (UC-01 – UC-16, UC-07a, UC-07b), revision 3.8. |
| [Complete_Use_Case_Diagram.png](Complete_Use_Case_Diagram.png) | PNG export of the same diagram. |
| [Complete_Use_Case_Diagram.excalidraw](Complete_Use_Case_Diagram.excalidraw) | Editable master. |
| [Use_Case_Descriptions.pdf](Use_Case_Descriptions.pdf) | One description per use case, in the course template (Lec 4 slide 17). |
| [Use_Case_Descriptions.docx](Use_Case_Descriptions.docx) | Editable source of the descriptions. |

Related documents stay where they were: the SRS and Data Dictionary in [`../completed-documents-ver-2/`](../completed-documents-ver-2/README.md), and the design model in [`../design-model/`](../design-model/README.md).
The Lab 2 versions are in `../../lab2/completed-documents-ver-2/`, and the old Lab 2 render is `../completed-documents-ver-2/diagram-renders-v2/Complete_Use_Case_Diagram.png`.

## Merged lesson revision

Revision 3.8 uses the reviewed revision 3.4 diagram and descriptions as its base. Reviewed actors, provider links, registration flows and explicit extension points remain. UC-08 queues published lessons in a provider-owned cart, reviews optional notes/multiple-child tags and confirms one atomic batch under the twenty-item shared limit; UC-09 compares 2–4 owned active lessons of the same subject/year, showing every selected column without child filtering, child preferences or automatic matching/travel, as governed by LESSON_COMPARISON.md. The Word/PDF descriptions and diagram exports are reconciled with all-column comparison, historical travel snapshots and saved departure planning. The two former UC-09 includes of UC-07a/UC-07b are removed consistently from the graph and descriptions. UC-13 remains a separate optional requirements extension with deferred frontend. Existing centre-only saves are preserved until explicit conversion. Current implementation, migration and acceptance evidence are recorded in the feature guides.

## Regenerating

Edit the `.excalidraw` master in Excalidraw (or the VS Code extension) and export the PNG and PDF.
To render from the command line, starting at the repository root:

```bash
cd excalidraw-diagram-skill/references
uv run python render_excalidraw.py ../../lab3/use-case-model/Complete_Use_Case_Diagram.excalidraw --width 1820 --scale 4
```

After changing the diagram, replace the Appendix A figure in `Use_Case_Descriptions.docx` and regenerate its PDF.
Every «include» and «extend» drawn on the diagram must also appear in the Includes field of the matching description, and the other way round.

Revision 3.8 (21 October 2026) aligns the affected masters and exports with optional Search Preferences, Public Transport (bus/train), internal travel allowance/limit, matching-only concise cards and readable OneMap origin labels. Saved comparison history remains descriptive; no automatic comparison routing or child filtering is introduced. Reviewed geometry and unrelated model content remain unchanged.


The descriptions are revision 3.9 (23 October 2026): UC-12 now includes visible-page periodic updates, preserved drafts/history, read acknowledgement after display and bounded failure recovery. Stable identifiers, template fields, actors and include/extend relationships are preserved. The use-case graph has no semantic change and retains its existing master/exports; current design status is shown in CD5 and the reviewed dialog map. The refreshed Word/PDF pair is included in the 128-page coursework rendering/integrity review. No implementation, schema or database change is made in this documentation cycle.


## Account administration reconciliation

Revision 3.10, begun 23 October and verified 24 October 2026, reconciles public Auth-only signup before verified role/profile completion, the Accounts table and dedicated `/app/admin/accounts/:id` configuration page, intended-identity invitations, and permanent account/Auth/private-data deletion with anonymised shared history. Centre registrations are on the account page; the Accounts collection has no Registrations column. Returning preserves provider-owned list state. Suspend retains data; failed removal remains Pending deletion with explicit retry. Current centre ownership must transfer first. No roleless-account schema or signup persistence change is introduced.

Seven current Word/PDF pairs are refreshed. Nine diagram masters/PNG exports update account navigation, provider responsibilities, nullable identity links and deletion policy; all fifteen masters retain every existing element ID, position, size and connector. Six matching embedded figures are refreshed. The unchanged use-case graph needs no new actor or relationship. DOCX package/XML/relationship/template checks pass; genuine technology-report AI paragraphs and the separate historical report are preserved. The rendered set contains 129 pages. Lab1/2 and all migration files are unchanged. No database, provider or production action occurs in this reconciliation. Current UI evidence is 263 frontend tests plus type checks/build and a synthetic account list/detail/back-navigation check. Earlier 163 backend/32 rollback-only native tests remain separate dated evidence; live invitation delivery, actual Auth deletion, human-account, performance/release and broader D01 acceptance remain open.
