# Lab 3 Design Model — TuitionFinder SG

This folder holds the Lab 3 **Design Model** deliverable (the design class diagram and the dialog map) and the **System architecture** deliverable (Lab 3 manual §4).
Each `.excalidraw` file is the editable master, and the `.png` and `.pdf` beside it are its exports.
The original Lab 2 submission remains unchanged. Copied analysis diagrams in `../../reference/lab2-carryover/` have scoped Lab 3 Parent amendments; this reviewed design model governs current runtime design.

## Contents

| File | What it shows |
|---|---|
| [CD0 Overview](class-diagram/CD0_Overview.png) | The start-up class `Application` and every class in the design model, grouped by layer. Also shows the layer dependencies and the table of design patterns. |
| [CD1 Accounts & Access Control](class-diagram/CD1_Accounts_and_Access_Control.png) | Sign-up, sign-in and sign-out, and administrator account management. Includes the `IdentityGateway` Strategy, the `createIdentityGateway()` factory function, and the **access-control matrix**. |
| [CD2 Parent Discovery & Matching](class-diagram/CD2_Parent_Discovery_and_Matching.png) | Browsing and the map, child profiles, preferences, matching and travel. Covers the Google and OneMap adapters. |
| [CD3 Shortlist & Comparison](class-diagram/CD3_Shortlist_and_Comparison.png) | The lesson shortlist (0..20 total items including historical centre-only saves), the new lesson control and same-subject/year comparison alongside retained centre/travel compatibility APIs. |
| [CD4 Centre Onboarding & Review](class-diagram/CD4_Centre_Onboarding_and_Review.png) | Draft, then submit, then admin approve or deny (identity only). Publishing lessons is a later step the centre owner takes. Also covers editing the profile and lessons. |
| [CD5 Conversation](class-diagram/CD5_Conversation.png) | Parent–centre messaging. |
| [CD6 Entity Classes & Persistence](class-diagram/CD6_Entity_Classes_and_Persistence.png) | Every `«entity»` with typed attributes and multiplicities, the enumerations, `Database` / `PostgresDatabase` / pool, and the **persistent-data** decisions. |
| [Dialog Map](dialog-map/Dialog_Map.png) | UI navigation as a UML state machine. States are React pages; transitions are written `event(args) [guard] / Boundary.operation()`. |
| [System Architecture](../3-system-architecture/README.md) | Components and connectors: deployment nodes (browser, Node server, Supabase, Google, OneMap), the five subsystems × three layers, protocol-labelled connectors, and the five deviations from strict layering with their justification. |

## How the Lab 3 procedure is covered

| Manual step | Where |
|---|---|
| 3.1.1 Analysis → draft design model | Every Lab 2 analysis class maps to a design class. Lab 2 names were replaced with the implemented names: `AccountCreationControl` and `SessionControl` became `AccountControl`; `RegistrationReviewControl` became `CentreRegistrationControl`; `*View` became `*Boundary`. |
| 3.1.2 System architecture | [System Architecture](../3-system-architecture/README.md): a client–server style with a strict three-layer server (Lec 12 §5–6), derived in the order FR → NFR → principles → patterns → constraints. CD0 shows the same server at class level, but splits it into four bands: presentation, application logic, data access, and a separate persistent-data «entity» band. In this architecture view the entity records live in the shared Domain model module, and the stored tables sit in the PostgreSQL node. |
| 3.1.3 Fox heuristics | Start-up class: `Application` (CD0). Controls: one or more per use-case group. Containers: `Shortlist` holds 0..20 `ShortlistEntry`, and each entry holds 0..* `FoundUsingContext` values, and multiplicities on each `*` end. Data types: the enumerations (CD6). Patterns: the CD0 table. |
| 3.1.4 Use the dialog map to add attributes and operations | Every dialog-map transition and `entry/do` names a boundary operation. Every boundary operation lists its HTTP route and the control it calls. |
| 3.2.1 Persistent data and access control | Persistent data: the CD6 note (Supabase PostgreSQL, Prisma migrations, DAO, Unit of Work, delete policy). Access control: the CD1 matrix plus the shared `HttpBoundary.protectedAction` wrapper. The dialog map's `Signed in` composite adds `sessionExpired / accessRevoked`. |
| 3.2.2 Design patterns | Strategy, Adapter, Facade, Singleton (module form), DAO with Unit of Work, and Dependency Injection, plus two idioms: a simple factory function and a protected-action wrapper. Observer was considered and rejected (CD0, CD5). |
| 3.2.3 Detail | Visibility (`+ - #`), typed signatures, `[0..1]`, `{id}`, `{unique}`, `{readOnly}`, defaults and constraints. |

## Revision history

- **18 Oct 2026, revision 3.6:** preserved the reviewed layouts and unrelated review fixes. CD0/CD3 show `LessonShortlistControl`, atomic cart confirmation and child-tag editing alongside legacy APIs. CD6 adds `ShortlistEntryChild` with composite entry/child key, cascading links, ownership validation and private RLS; the cart is transient provider state. Child deletion removes tags only, retaining saved lessons/history. The dialog map shows the bottom selection bar, review modal and atomic save. This historical revision introduced lesson/tag changes; its later comparison-filter wording is superseded by revision 3.7 below. Architecture reflects the control, provider and updated table count. Matching analysis figures and current Word/PDF exports are aligned. Broader D01 acceptance and travel remain separate.


- **17 Oct 2026:** dialog map aligned with use case model revision 3.4 and the app. UI-12 has no Save draft loop; Submit stages the details (`prepareDraft` or `editDraft`) and then calls `submitRegistration`. Entering the form, Edit centre details, saving a lesson card and confirming an import make no draft call: cards and imports stay in a working buffer until `publishLessons`. CD4 still lists the draft endpoints because the server has them. After a Codex review: correcting a rejected application is chosen inside UI-12 (`chooseCorrection` / `chooseNew`), not on the Status → Form arrow; `openMyCentres` has no approved-centre guard; and import also covers an empty destination.

- **16 Oct 2026:** synced with Shawn's shortlist commit `feb9a29` (T03, Lab 2 rev 3.3). CD3 and CD6: the shortlist limit is now 20, and `ShortlistEntry.foundContexts` holds `FoundUsingContext` values. CD3 also gives `addCentre` / `addPlace` an optional `foundUsing` argument, adds `recordContext()`, and adds the matching planned repository methods. Dialog map: UI-07 Shortlist is now a built screen; saving stays on the same screen and records a context; the Shortlist screen gains filters and View centre.

- **16 Oct 2026, review fixes:** an independent Codex review found the following, and they were fixed:
  - CD5: `readHistory` returns `HistoryPage` and `sendMessage` returns `SendResult`.
  - CD4: approval calls `approveIdentity`; publishing is a separate owner action.
  - CD2–CD6: composition is used only where the database cascades (or the part is embedded). Links with `ON DELETE RESTRICT` are now plain associations.
  - CD6: new `BudgetUnit` enumeration; the pool is shown as module `db/pool.ts`.
  - CD0 and CD1: "Factory Method" is renamed to a simple factory function, and "Template Method" to a protected-action wrapper. The "only DAOs contain SQL" claim is now worded as the target design.
  - Dialog map:
    - UI-02 has separate entry actions for a centre (`centreDetails`) and a provider place (`placeDetails`).
    - UI-03 signs in through Supabase Auth, then calls `me()`, and calls `registerAccount` only when there is no local account.
    - UI-14 is now Centre Details (manage). Edit centre details, Add lessons and Import lessons all leave from it, and import returns to it.
    - UI-12 no longer shows a server call as a `do` activity.
    - UI-11 `viewRegistration` is marked `{planned}`.
  - Not changed: the boundary operations are named after their route handlers. This is a deliberate convention.

## Conventions

- **Stereotypes and colours:** `«boundary»` is blue, `«control»` is yellow, `«DAO»` and `«gateway»` are lavender, and `«entity»` is green. `«interface»` boxes have a white fill. Colour is always backed by a written stereotype.
- **Dependencies** are dashed open arrows labelled `«call»`, `«read»`, `«write»`, `«use»` or `«create»`, pointing from client to supplier. Realization uses a dashed hollow triangle, generalization a solid hollow triangle, and composition a filled diamond at the whole.
- **Entities** are data records: attributes only. Behaviour is in controls, and the target is that SQL lives only in repositories (DAO). Today some controls still contain inline SQL; see the Lab 4 follow-ups. This is a deliberate *Restructuring* step (Lec 13 §2) away from Lec 5's "entity = data + logic". It keeps business rules out of persistence code.
- **Planned elements:** `{planned}` marks a class and `†` marks an operation that belongs to the design model but is not yet in the code. Dashed screens in the dialog map are pages whose backend boundary already exists but whose UI does not.

## Lab 4 follow-ups (design leads code)

1. Add `ShortlistRepository`, `RegistrationRepository` and `ConversationRepository`, and move the inline SQL out of `ShortlistControl`, `CentreRegistrationControl`, `ConversationControl` and `CentreProfileControl`.
2. Move the remaining inline SQL in `AccountControl` (token revocation, account list and update), `ChildProfileControl` and `PreferenceControl` into the existing repositories (the `†` operations).
3. Add `MapControl` so that `MapBoundary` stops calling `MapsGateway` directly.
4. Route OIDC `beginLogin` / `completeLogin` through `AccountControl`.
5. Review the implemented lesson Shortlist / Compare Lessons cycle with the Parent, then separately review the remaining travel and Manage Accounts scope. Messages Inbox / Thread and periodic updates are locally implemented; human-account acceptance remains open. Current verification and remaining acceptance limits are recorded in the feature guides.

## Regenerating PNGs

Open the `.excalidraw` file in Excalidraw (or the VS Code Excalidraw extension) and export it. To render from the command line, use `excalidraw-diagram-skill/references/render_excalidraw.py` with `--width 9000 --scale 1`. Larger scales exceed the browser's canvas limit on the widest sheets.

- **20 Oct 2026, revision 3.7:** reviewed all fifteen masters and revised ten while preserving nodes, positions, dimensions, connectors and unrelated layouts. Comparison always shows all selected lessons; child filtering remains on Shortlist. CD0/CD2 and architecture show default OneMap routing and retained Google adapters; CD6 and the analysis entity figure include optional saved departureTime. Dialog/class notes describe historical travel snapshots and origin warnings without a travel page or automatic routing. PNGs, the Parent analysis crop, embedded Word figures and matching PDFs were regenerated and checked. Five unaffected masters and genuine historical AI material remain unchanged; broader D01 acceptance is separate.

Revision 3.8 (21 October 2026) aligns the affected masters and exports with optional Search Preferences, Public Transport (bus/train), internal travel allowance/limit, matching-only concise cards and readable OneMap origin labels. Saved comparison history remains descriptive; no automatic comparison routing or child filtering is introduced. Reviewed geometry and unrelated model content remain unchanged.


Revision 3.9 (23 October 2026) reconciles T06 messaging: CD0 records periodic HTTP updating without Observer/push; CD5 includes metadata fingerprints, forward paging, context-owned drafts/retries and visibility/backoff rules. The dialog map marks UI-09/UI-10 implemented, uses MessagesPage for both routes and retains only unrelated planned screens. Architecture includes Messages inbox/thread, ConversationProvider and metadata/forward-paging control responsibilities. Four PNGs are regenerated with the original export dimensions; all fifteen masters retain node IDs, positions, sizes and connector geometry. ConversationRepository remains planned; entity/schema and use-case relationships are unchanged. Seven affected Word/PDF pairs are refreshed at revision 3.9; broader D01 and human-account/performance acceptance remain open.


## Account administration reconciliation

Revision 3.10, begun 23 October and verified 24 October 2026, reconciles public Auth-only signup before verified role/profile completion, the Accounts table and dedicated `/app/admin/accounts/:id` configuration page, intended-identity invitations, and permanent account/Auth/private-data deletion with anonymised shared history. Centre registrations are on the account page; the Accounts collection has no Registrations column. Returning preserves provider-owned list state. Suspend retains data; failed removal remains Pending deletion with explicit retry. Current centre ownership must transfer first. No roleless-account schema or signup persistence change is introduced.

Seven current Word/PDF pairs are refreshed. Nine diagram masters/PNG exports update account navigation, provider responsibilities, nullable identity links and deletion policy; all fifteen masters retain every existing element ID, position, size and connector. Six matching embedded figures are refreshed. The unchanged use-case graph needs no new actor or relationship. DOCX package/XML/relationship/template checks pass; genuine technology-report AI paragraphs and the separate historical report are preserved. The rendered set contains 129 pages. Lab1/2 and all migration files are unchanged. No database, provider or production action occurs in this reconciliation. Current UI evidence is 263 frontend tests plus type checks/build and a synthetic account list/detail/back-navigation check. Earlier 163 backend/32 rollback-only native tests remain separate dated evidence; live invitation delivery, actual Auth deletion, human-account, performance/release and broader D01 acceptance remain open.


## Discovery interaction reconciliation — 24 October 2026

T08 updates UC-03, SRS 3.6/3.8/3.11 and the existing initial/design dialog-map wording: pan then Search this area; zoom changes view only; whole-region scope remains whole-region; marker summary precedes View centre; optional centre keyword is distinct from address lookup. DiscoveryProvider retains pending/applied map state and filters. Three affected Word/PDF pairs and two existing diagram masters/PNGs are refreshed; matching embedded figures are current. Other documents require no T08 changes. All element IDs, positions, sizes and connectors are preserved. The 74 rendered pages in these three documents are reviewed (61 byte-identical to the previous reviewed render, 13 changed pages visually checked). Package/XML/relationship checks pass. Historical AI material, Lab1/2, environment and migrations remain unchanged. No database or production action; broader D01 and real-provider/human acceptance remain open.


## Discovery and API performance reconciliation — revision 3.11, 24 October 2026

Seven current Word/PDF pairs and four reviewed diagram masters/PNG exports now describe database-only centre keywords, full eligible counts, ≤200 map items, 20-centre pages, one optional coarse-to-local expansion and flat centre-detail links. Viewport refresh retains applied geography; Search this area alone applies the panned origin. Diagram geometry and historical AI/Lab1/2 originals are preserved. Transient map DTOs introduce no persistent entity or schema change.

SRS 10.3/10.10–10.12 set P2 acceptance targets: 10,000 published synthetic centres, 10 concurrent users, p95 successful API response ≤1 s, visible map ≤3 s and uncompressed JSON ≤512 KiB. Cached geometry eliminates per-centre provider calls; map reads omit Session collections. Candidate scanning remains, so **load performance is unverified**. No database/schema/migration/production change is included. The scoped T08 coursework/NFR wording gap is closed; broader D01, human/live-provider and load acceptance remain open. See the current Discovery guide and SRS for benchmark conditions and measurement requirements. Existing 177 backend/276 frontend checks are synthetic functional evidence, not a load benchmark.


## T09 revision 3.12 pending review

CD0 and CD2 identify the centre-details/provider retry and timetable context responsibilities; CD2 distinguishes local-only details from targeted provider recovery. UI-02 notes in the dialog map record independent loading/retry, retained cart/filters and five-lesson equal-height pages. The architecture browser node names CentreDetailsProvider and CentreLessonProvider. Edits retain all existing element IDs, positions, dimensions and connector geometry. No persistent entity or use-case relationship changes are required. Matching PNGs and affected embedded figures are refreshed. Human/model review and broader D01–D03/V01–V04 remain open.

## T10 scoped authentication reconciliation — 25 October 2026

Within revision 3.12, UC-02 and Initial Dialog Map Word/PDF wording now records safe internal continuation, required setup only, fresh role checks, no mutation replay and public Browse logout recovery. Existing UC-02 alternative-flow IDs, template fields, invitation/pending-centre restrictions and diagram relationships are preserved. SRS 2.6 already specifies the behaviour; no SRS or diagram master/PNG/embedded-figure change is required. Reviewed diagram geometry and historical material remain unchanged.

The two refreshed pairs total 44 pages: eight changed pages visually reviewed, 36 pixel-identical to baseline. Package/XML/CRC and PDF bounds checks pass. This is scoped wording reconciliation, not a new full-document model approval. Word/PDF, diagram/model, human-account and live-provider reviews remain **OPEN**; D01–D03/V01–V04 remain open. Local implementation evidence is recorded separately in AUTH_NAVIGATION.md; T11 is not started.
