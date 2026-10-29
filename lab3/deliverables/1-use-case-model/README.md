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

Related documents stay where they were: the SRS and Data Dictionary in [`../../reference/lab2-carryover/`](../../reference/lab2-carryover/README.md), and the design model in [`../2-design-model/`](../2-design-model/README.md).
The Lab 2 versions are in `../../../lab2/completed-documents-ver-2/`, and the old Lab 2 render is `../../reference/lab2-carryover/diagram-renders-v2/Complete_Use_Case_Diagram.png`.

## Merged lesson revision

Revision 3.8 uses the reviewed revision 3.4 diagram and descriptions as its base. Reviewed actors, provider links, registration flows and explicit extension points remain. UC-08 queues published lessons in a provider-owned cart, reviews optional notes/multiple-child tags and confirms one atomic batch under the twenty-item shared limit; UC-09 compares 2–4 owned active lessons of the same subject/year, showing every selected column without child filtering, child preferences or automatic matching/travel, as governed by LESSON_COMPARISON.md. The Word/PDF descriptions and diagram exports are reconciled with all-column comparison, historical travel snapshots and saved departure planning. The two former UC-09 includes of UC-07a/UC-07b are removed consistently from the graph and descriptions. UC-13 remains a separate optional requirements extension with deferred frontend. Existing centre-only saves are preserved until explicit conversion. Current implementation, migration and acceptance evidence are recorded in the feature guides.

## Regenerating

Edit the `.excalidraw` master in Excalidraw (or the VS Code extension) and export the PNG and PDF.
To render from the command line, starting at the repository root:

```bash
cd excalidraw-diagram-skill/references
uv run python render_excalidraw.py ../../lab3/deliverables/1-use-case-model/Complete_Use_Case_Diagram.excalidraw --width 1820 --scale 4
```

After changing the diagram, replace the Appendix A figure in `Use_Case_Descriptions.docx` and regenerate its PDF.
Every «include» and «extend» drawn on the diagram must also appear in the Includes field of the matching description, and the other way round.

Revision 3.8 (21 October 2026) aligns the affected masters and exports with optional Search Preferences, Public Transport (bus/train), internal travel allowance/limit, matching-only concise cards and readable OneMap origin labels. Saved comparison history remains descriptive; no automatic comparison routing or child filtering is introduced. Reviewed geometry and unrelated model content remain unchanged.


The descriptions are revision 3.9 (23 October 2026): UC-12 now includes visible-page periodic updates, preserved drafts/history, read acknowledgement after display and bounded failure recovery. Stable identifiers, template fields, actors and include/extend relationships are preserved. The use-case graph has no semantic change and retains its existing master/exports; current design status is shown in CD5 and the reviewed dialog map. The refreshed Word/PDF pair is included in the 128-page coursework rendering/integrity review. No implementation, schema or database change is made in this documentation cycle.


## Account administration reconciliation

Revision 3.10, begun 23 October and verified 24 October 2026, reconciles public Auth-only signup before verified role/profile completion, the Accounts table and dedicated `/app/admin/accounts/:id` configuration page, intended-identity invitations, and permanent account/Auth/private-data deletion with anonymised shared history. Centre registrations are on the account page; the Accounts collection has no Registrations column. Returning preserves provider-owned list state. Suspend retains data; failed removal remains Pending deletion with explicit retry. Current centre ownership must transfer first. No roleless-account schema or signup persistence change is introduced.

Seven current Word/PDF pairs are refreshed. Nine diagram masters/PNG exports update account navigation, provider responsibilities, nullable identity links and deletion policy; all fifteen masters retain every existing element ID, position, size and connector. Six matching embedded figures are refreshed. The unchanged use-case graph needs no new actor or relationship. DOCX package/XML/relationship/template checks pass; genuine technology-report AI paragraphs and the separate historical report are preserved. The rendered set contains 129 pages. Lab1/2 and all migration files are unchanged. No database, provider or production action occurs in this reconciliation. Current UI evidence is 263 frontend tests plus type checks/build and a synthetic account list/detail/back-navigation check. Earlier 163 backend/32 rollback-only native tests remain separate dated evidence; live invitation delivery, actual Auth deletion, human-account, performance/release and broader D01 acceptance remain open.


## Discovery interaction reconciliation — 24 October 2026

T08 updates UC-03, SRS 3.6/3.8/3.11 and the existing initial/design dialog-map wording: pan then Search this area; zoom changes view only; whole-region scope remains whole-region; marker summary precedes View centre; optional centre keyword is distinct from address lookup. DiscoveryProvider retains pending/applied map state and filters. Three affected Word/PDF pairs and two existing diagram masters/PNGs are refreshed; matching embedded figures are current. Other documents require no T08 changes. All element IDs, positions, sizes and connectors are preserved. The 74 rendered pages in these three documents are reviewed (61 byte-identical to the previous reviewed render, 13 changed pages visually checked). Package/XML/relationship checks pass. Historical AI material, Lab1/2, environment and migrations remain unchanged. No database or production action; broader D01 and real-provider/human acceptance remain open.


## Discovery and API performance reconciliation — revision 3.11, 24 October 2026

Seven current Word/PDF pairs and four reviewed diagram masters/PNG exports now describe database-only centre keywords, full eligible counts, ≤200 map items, 20-centre pages, one optional coarse-to-local expansion and flat centre-detail links. Viewport refresh retains applied geography; Search this area alone applies the panned origin. Diagram geometry and historical AI/Lab1/2 originals are preserved. Transient map DTOs introduce no persistent entity or schema change.

SRS 10.3/10.10–10.12 set P2 acceptance targets: 10,000 published synthetic centres, 10 concurrent users, p95 successful API response ≤1 s, visible map ≤3 s and uncompressed JSON ≤512 KiB. Cached geometry eliminates per-centre provider calls; map reads omit Session collections. Candidate scanning remains, so **load performance is unverified**. No database/schema/migration/production change is included. The scoped T08 coursework/NFR wording gap is closed; broader D01, human/live-provider and load acceptance remain open. See the current Discovery guide and SRS for benchmark conditions and measurement requirements. Existing 177 backend/276 frontend checks are synthetic functional evidence, not a load benchmark.


T09 scoped UC-04 correction (25 October 2026): the current Word/PDF pair removes the obsolete details transport action in favour of Search Preferences and historical comparison travel, retains lesson cart/approved messaging and records the current update date. The 29-page render remains stable; the UC-04 page was inspected at full size and the package/XML validates. The embedded use-case figure, diagram masters/layouts and historical material are unchanged. This is a scoped wording correction, not a new full-document/diagram reconciliation or closure of broader D01 acceptance. CENTRE_DETAILS.md owns current runtime recovery/provenance and verification limits.


T09 revision 3.12 follow-up (25 October 2026): UC-04 now references SRS centre-information requirements 4.1–4.13 and specifies independent local/provider loading, targeted retained-state retry, missing/unpublished recovery, five-lesson equal-height timetable pages and unchanged Parent/approval rules. Stable use-case IDs, template fields and the use-case graph remain preserved. Human review and model acceptance remain open; no new functional/provider acceptance is asserted.

## T10 scoped authentication reconciliation — 25 October 2026

Within revision 3.12, UC-02 and Initial Dialog Map Word/PDF wording now records safe internal continuation, required setup only, fresh role checks, no mutation replay and public Browse logout recovery. Existing UC-02 alternative-flow IDs, template fields, invitation/pending-centre restrictions and diagram relationships are preserved. SRS 2.6 already specifies the behaviour; no SRS or diagram master/PNG/embedded-figure change is required. Reviewed diagram geometry and historical material remain unchanged.

The two refreshed pairs total 44 pages: eight changed pages visually reviewed, 36 pixel-identical to baseline. Package/XML/CRC and PDF bounds checks pass. This is scoped wording reconciliation, not a new full-document model approval. Word/PDF, diagram/model, human-account and live-provider reviews remain **OPEN**; D01–D03/V01–V04 remain open. Local implementation evidence is recorded separately in AUTH_NAVIGATION.md; T11 is not started.
