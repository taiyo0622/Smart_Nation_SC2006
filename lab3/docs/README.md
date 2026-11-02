# Lab 3 documentation

Keep one current document per feature/topic. Edit it in place when decisions change; remove superseded instructions instead of adding revision/correction files or overriding prefaces. Preserve stable requirement/use-case IDs, compatibility rules, open gaps and honest verification limits. Follow [WORKFLOW.md](../../WORKFLOW.md) for agreed cycles.

## Feature guides

[Centre details](CENTRE_DETAILS.md) owns local-centre details, approved-owner editing, description presentation, external Maps and action guidance. Its current local-only contract supersedes the earlier T09 provider-details design.

Public map/list search: [Discovery](DISCOVERY.md), including radius, full-region scope, explicit Search this area, server-side clusters, compact marker summaries and database-only centre keywords. T08 is implemented locally; synthetic checks and human/live-provider acceptance limits are recorded there. Preferences and nationwide matching were accepted on 16 October 2026; T05/R01 implements departure-aware matching with OneMap planning estimates. Travel is declared in Search Preferences; lesson comparison displays historical travel snapshots and differing-origin warnings. There is no separate travel page; human acceptance remains open. Shortlist, including historical Found using tags, was accepted on the same date. The approved 18 October cycle replaces centre saves with [lesson saves](SHORTLIST.md) and [lesson comparison](LESSON_COMPARISON.md); the replacement is implemented and locally tested, with development migration applied; user acceptance pending. See [current preference contract](PREFERENCE_RANKING.md) and [next-cycle priorities](TASK_PRIORITIES.md).

| Topic                                                                  | Current document                                |
| ---------------------------------------------------------------------- | ----------------------------------------------- |
| Registration, rejected corrections and administrator review            | [Centre registration](CENTRE_REGISTRATION.md)   |
| My centres, lesson editing/import and publication                      | [Centre management](CENTRE_MANAGEMENT.md)       |
| Academic years, hourly prices, budgets and migrations                  | [Hourly offerings](HOURLY_OFFERINGS.md)         |
| Preferences, matching presentation, cached ranking and stale recovery  | [Preference and ranking](PREFERENCE_RANKING.md) |
| Shared lesson cart/list, child tags, legacy history and lesson filters | [Shortlist](SHORTLIST.md)                       |
| Administrator Accounts, invitations and transfer proposals             | [Administrator accounts](ADMIN_ACCOUNTS.md)     |
| Roles, ownership and access checks                                     | [Authorization](AUTHORIZATION.md)               |
| OneMap credentials and automatic token renewal                         | [OneMap authentication](ONEMAP_AUTH.md)         |
| Official regions, geometry, highlights and caching                     | [Region boundaries](REGION_BOUNDARIES.md)       |

## Technical and planning references

- [Project setup](../README.md)
- [Architecture](ARCHITECTURE.md), [Directory guide](DIRECTORY_GUIDE.md) and [API](API.md)
- [T05/R01 routing review](API.md#t05--r01-routing-capability-review--20-october-2026): current departure-aware contract, historical capability findings and separate synthetic/native/browser/sampled-live evidence.
- [Frontend, auth configuration and shared UI policy](FRONTEND.md)
- [Feature coverage/open gaps](FEATURE_AUDIT.md) and [Task priorities/release gates](TASK_PRIORITIES.md)
- [Coursework document and diagram index](../reference/lab2-carryover/README.md)

## Document authority

Lab 1 mockups are design references; Lab 2 originals and historical AI exchanges remain untouched. Copied Lab 3 coursework documents retain their academic purpose and stable IDs. Current feature guides govern agreed behaviour where older exports differ. Removing an obsolete note never removes unmet requirements or authorises implementation.

The current [use-case model](../deliverables/1-use-case-model/README.md) and [design model](../deliverables/2-design-model/README.md) retain the teammate-reviewed layouts and stable IDs. Revision 3.8 reconciles the implemented cart/child tags, all-selected-column comparison, saved departure readiness, OneMap planning policy and historical travel snapshots with origin warnings. The scoped Word/PDF/diagram mismatch is closed. See the [coursework review](../reference/lab2-carryover/README.md#parent-journey-word-document-review) for the seven revised documents, affected diagram masters, rendered-page and integrity checks. Development migrations remain applied as recorded; human acceptance, broader provider/performance/production evidence and final D01/V01–V04 acceptance remain separate. A standalone UC-13 frontend is deferred.

The subsequent 20 October Search Preferences refinements support subject-only searches, remove the separate Bus and editable travel-limit/buffer controls, and use an automatic travel policy. Results now shows matching centres only with concise ETA/duration cards and Google Maps links. Its current feature guide governs; revision 3.8 coursework exports now include this optional-filter and presentation update. Development migration `20261020120000_optional_preference_budget` is applied with all eleven migrations current; production remains untouched.

The stack is OOP TypeScript Node/Express, Supabase PostgreSQL/Auth, Prisma migrations and React contexts, without Docker. Express serves compiled frontend assets in production. Boundaries mediate interaction, controls coordinate business logic, entity records represent persistent data, repositories persist records and gateways isolate providers. This is not a runtime class-with-methods claim for every conceptual entity. Google address verification, automatic approval and review-text import remain deferred.

[Parent and centre messaging](MESSAGING.md), T06 / UC-12, is implemented with local/native verification; human-account acceptance remains open. [T07 administrator account management](ADMIN_ACCOUNTS.md) is implemented with local/native verification. Invitation configuration/live delivery and human acceptance remain open; scoped T07 coursework reconciliation is complete at revision 3.10. T08–T11 are implemented locally within their recorded scopes; live-provider/human acceptance remains separate. [T11 frontend contract](FRONTEND.md#t11-validation-cancellation-and-time-display--approved-26-october-2026) covers child validation/Cancel and AM/PM display; [hourly offerings](HOURLY_OFFERINGS.md) defines hourly-only centre writes.

Revision 3.9 reconciles completed T06 messaging and periodic updating across seven affected Word/PDF pairs and four design masters/PNGs, including the SRS embedded dialog map. The scoped messaging status-label gap is closed; unchanged entity/use-case relationships and historical material are preserved. See [messaging reconciliation](../reference/lab2-carryover/README.md#messaging-reconciliation) for the 128-page render/package/geometry verification and remaining acceptance limits.

T07 permanent removal now purges the application account/private Parent data and deletes the bound Auth identity; shared history remains with account references anonymised. Suspension retains the account. Development migration `20261023120000_account_deletion_history` is applied with all twelve migrations current and sixteen application table checksums/counts preserved. [Administrator accounts](ADMIN_ACCOUNTS.md) records 163 backend / 261 frontend / 32 rollback-only native checks and separate synthetic/live-provider/export limits. No real user purge or production action occurred in verification.


T07 account navigation and revision 3.10 reconciliation (24 October 2026): View opens a dedicated account page with contact/access controls and centre registrations; the Accounts table has no registration summary column. Public incomplete signup remains Auth-only. Provider-owned filters/loaded results survive Back. 263 frontend tests and frontend type checks/build pass. Seven Word/PDF pairs, nine diagram masters/PNG exports and six embedded figures are reconciled with intended invitations and permanent deletion/anonymised history; all fifteen master geometries and historical AI/Lab1/2/migrations are preserved. 129 pages rendered; scoped T07 export follow-up is closed. Earlier native/provider-mock evidence is not a new live verification; actual provider delivery/deletion and human acceptance remain open. No database/schema/migration, provider or production action in this cycle.


## Discovery and API performance reconciliation — revision 3.11, 24 October 2026

Seven current Word/PDF pairs and four reviewed diagram masters/PNG exports now describe database-only centre keywords, full eligible counts, ≤200 map items, 20-centre pages, one optional coarse-to-local expansion and flat centre-detail links. Viewport refresh retains applied geography; Search this area alone applies the panned origin. Diagram geometry and historical AI/Lab1/2 originals are preserved. Transient map DTOs introduce no persistent entity or schema change.

SRS 10.3/10.10–10.12 set P2 acceptance targets: 10,000 published synthetic centres, 10 concurrent users, p95 successful API response ≤1 s, visible map ≤3 s and uncompressed JSON ≤512 KiB. Cached geometry eliminates per-centre provider calls; map reads omit Session collections. Candidate scanning remains, so **load performance is unverified**. No database/schema/migration/production change is included. The scoped T08 coursework/NFR wording gap is closed; broader D01, human/live-provider and load acceptance remain open. See the current Discovery guide and SRS for benchmark conditions and measurement requirements. Existing 177 backend/276 frontend checks are synthetic functional evidence, not a load benchmark.


## Centre details documentation review

The SRS and T09-reconciled companions are revision 3.12 and record the earlier provider-details proposal and review. The current approved implementation scope retires Google Places details and ratings; this historical export wording is not the current runtime contract and coursework reconciliation remains open. The unchanged entity analysis remains 3.11; historical material stays original. **Human/model review remains open**, alongside D01–D03/V01–V04. This documentation cycle does not add live-provider, functional or performance acceptance.

[Authentication navigation](AUTH_NAVIGATION.md) governs approved T10 safe return/setup/logout behaviour (25 October 2026); implementation, local verification and scoped UC-02/dialog Word/PDF follow-up are complete; human/model/live-provider reviews remain open.

Latest Browse scope: the [device-only radius-centre correction](DISCOVERY.md#device-only-radius-centre--approved-25-october-2026) supersedes pan/address-origin selection. Only explicit Use my location updates the centre; map navigation and Clear filters retain it. Earlier coursework export wording remains an explicitly open reconciliation gap.
