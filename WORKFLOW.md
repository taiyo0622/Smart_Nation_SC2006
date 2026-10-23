# Documentation and implementation workflow

Use this workflow when the user asks to refer to `WORKFLOW.md` for the next edit cycle. A cycle covers one agreed set of changes, from review through verification. It does not authorise work on every remaining item in the backlog.

# 🚨 REQUIRED DATABASE MIGRATIONS — CHECK BEFORE RUNNING UPDATED CODE 🚨

## 🚨 OPTIONAL PREFERENCE BUDGET — MIGRATION REQUIRED 🚨

Shawn approved subject-only Search Preferences on 20 October 2026. The redesign requests optional filters and removal of the separate Bus choice. Review found `search_preferences.budget` is mandatory; weekly slots and regions are also required by API/matching validation. True subject-only matching therefore needs a proposed nullable budget column plus validation/matching changes. Migration: `20261020120000_optional_preference_budget`; **created and applied only to configured hosted development on 20 October 2026**. Fresh read-only hosted-development status confirmed all ten earlier migrations applied before creation. Existing budgets would remain unchanged; no backfill or deletion is proposed. Empty slots can represent unrestricted weekly availability and all five regions can represent nationwide scope without new columns. Travel remains off without an explicitly selected origin; departure-based routing still requires a day/time. Verify hosted-development migration status before any database work and keep production untouched. The approved scope permits a development migration; existing migrations must not be modified/reapplied. Prisma budget is nullable. All eleven migrations are confirmed up to date in hosted development; before/after read-only checksums/counts across all sixteen public application tables match exactly. Existing budgets and departure values are unchanged. Isolated PostgreSQL preservation/null/constraint/rollback tests passed. Final checks: 144 backend, 211 frontend and 24 rollback-only native acceptance tests passed, plus final targeted native round-trip checks, Prisma validation/type checks/builds and responsive synthetic browser review. Current feature/API notes govern; the optional-filter Word/PDF/diagram wording is reconciled at revision 3.8. Existing migrations were neither edited nor reapplied. Production remains unauthorised.


## 🚨 T05 SAVED DEPARTURE TIME — MIGRATION REQUIRED 🚨

Shawn approved retaining persistent Search Preferences and migrating the departure-time entry on 20 October 2026. Add nullable `availability_slots.departure_time` (`TIME(0)`) and the corresponding Prisma field. It represents the earliest departure from the explicitly selected saved origin on that window's weekday, separately from lesson start/end availability. New migration: `20261020090000_preference_departure_time`; **created and applied to configured hosted development on 20 October 2026**. Existing rows stay null; no inferred backfill, deletion or rewrite of existing times, preferences, shortlist/child tags, accounts or Sessions. Valid supplied values use minute precision and must be before the window end; they may precede its start. That migration cycle saved/reloaded the input only; the subsequent T05 routing implementation is recorded below and adds no migration.

Verification: fresh pre-change status confirmed all nine prior migrations applied. Isolated PostgreSQL preservation/round-trip/constraint/rollback tests passed before application. Development deploy applied only `20261020090000_preference_departure_time`; post-deploy status confirms **all ten migrations up to date**. Read-only before/after checksums and counts across all sixteen public application tables match when excluding the new column. Both existing availability rows remain unset. Existing shortlist/child-tag migrations were neither edited nor reapplied. Production remains unauthorised and unverified; other environments require application/status verification before running the updated writer. All 22 native rollback-only PostgreSQL acceptance tests passed, including departure save/clear and existing ownership, shortlist, publication and messaging regressions. Local validation/type checks/builds and 128 backend / 201 frontend tests passed.

Development commands (from `lab3/`): `npm run prisma:migrate:status`; after verification, `npx dotenvx run -f .env -- prisma migrate deploy`; then `npm run prisma:migrate:status`. Never use the `.env.production` deploy script for this cycle.

> [!WARNING]
> **PULLING CODE OR GENERATING THE PRISMA CLIENT DOES NOT APPLY DATABASE MIGRATIONS.**
> **The current shortlist and departure-time code requires ALL SIX migrations below in every database that runs this code. Missing migrations can leave absent history/lesson fields, incompatible saved-item identity or the old ten-centre limit.**

## 🚨 CHILD TAGS SCHEMA MIGRATION REQUIRED 🚨

The approved lesson cart and multiple-child tagging change requires a new `shortlist_entry_children` join table with `(entry_id, child_id)` identity and foreign keys to saved entries and child profiles. Migration: `20261018090000_shortlist_children`; applied to the configured Supabase development database on 18 October 2026 after isolated PostgreSQL checks; all 21 rollback-only native acceptance tests passed. Existing saves remain unassigned; no child is inferred and no existing saves/history are deleted. Removing a saved entry or deleting a child cascades only its tag links. Child ownership is checked transactionally on every assignment. Cart confirmation must save all selected lessons/tags atomically under the Parent shortlist lock; one Session still counts once toward twenty total items. No existing table columns need changing. The nine migrations from that cycle remain required on other databases; the current preference writer additionally requires the departure-time migration above. No production application is authorised. The migration creates only the tag table/index and its foreign keys/RLS; existing rows remain unassigned. The earlier two-centre-save checksum baseline predates current lesson saves and is not a current preservation baseline; do not restore it over Parent changes.

## 🚨 LESSON SHORTLIST SCHEMA MIGRATION REQUIRED 🚨

The approved centre-discovery → lesson-shortlist cycle changes `shortlist_entries` identity/lesson references and adds Session lifecycle state. **`20261018070000_lesson_shortlist` was applied to the configured Supabase development database on 18 October 2026.** Its active-Session index uses `NULLS NOT DISTINCT` to retain uniqueness for legacy null tutoring formats. All eight committed migrations also pass isolated PostgreSQL-engine tests. Before/after preservation checks confirmed that both existing centre saves (including timestamps/history) and all nine existing Session IDs/data were unchanged. All 21 rollback-only native PostgreSQL acceptance tests passed after application. Other databases must verify/apply the migrations before using this code. No production migration is authorised.

Existing rows must remain centre-only saves with their original centre, timestamp and historical contexts; assign only a new entry identifier, never an inferred lesson. The migration adds lesson references/snapshots and constraints, preserves Parent ownership, and retains the twenty-item transaction safeguard. Sessions are retired rather than deleted, and publications preserve stable lesson IDs. There is no planned deletion of existing saves or lesson data. Parents, children, preferences, centre identity, registrations, conversations and accounts require no table changes. Shared session queries/publication and shortlist APIs still require regression checks despite those unchanged schemas.

Before running the updated application, apply the committed migration to the intended development database using the commands below and verify status. Keep this warning current when migrations are added, changed or applied during any cycle.

| Required migration                        | Database change                                                                                                                                                  | Recorded application status                                                                                                                     |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `20261016064000_shortlist_found_contexts` | Adds `shortlist_entries.found_contexts` as a non-null JSONB array with default `[]` and an array constraint. Existing entries retain unknown historical context. | Applied to development on 16 October 2026; other environments require verification/application.                                                 |
| `20261016065000_shortlist_limit_twenty`   | Updates the PostgreSQL capacity safeguard from ten to twenty centres while retaining the Parent-shortlist lock.                                                  | Applied to development on 16 October 2026; other environments require verification/application.                                                 |
| `20261018070000_lesson_shortlist`         | Adds entry identity, nullable lesson reference/snapshot and Session retirement; retains twenty total items and null-safe active lesson uniqueness.               | Applied to configured Supabase development on 18 October 2026; preservation checks passed. Other environments require verification/application. |
| `20261018090000_shortlist_children` | Adds multiple-child tag links, cascading tag deletion and private RLS; no rewrite or backfill of saved lessons. | Applied to configured Supabase development on 18 October 2026; isolated and native acceptance checks pass. Other environments require application. |
| `20261020090000_preference_departure_time` | Adds nullable minute-precision departure time per saved availability window, with a before-end constraint. | Applied to configured hosted development on 20 October 2026; all ten migrations up to date; existing data preserved. Other environments require verification/application. |
| `20261020120000_optional_preference_budget` | Makes budget nullable; null means no price exclusion. No data rewrite/backfill. | Applied to configured hosted development on 20 October 2026; all eleven migrations up to date; all sixteen application tables preserved. Other environments require verification/application. |

Run from `lab3/` with the appropriate environment keys available. For a local/development database, inspect and apply the existing migration files:

```sh
npm run prisma:migrate:status
npx dotenvx run -f .env -- prisma migrate deploy
npm run prisma:migrate:status
```

For an authorised production deployment, `npm run prisma:migrate:deploy` applies committed migrations using `.env.production`. The normal status script above reads `.env`, so production status must instead be checked with `npx dotenvx run -f .env.production -- prisma migrate status`. Confirm the intended database before applying anything. Do not use `migrate reset`, replace migration history or mark migrations applied without running them to bypass a failure. This notice does not authorise a production migration.

**For every future database-affecting cycle, update this warning before handoff:** list the exact required migration names, what they change, confirmed application status per environment, and commands for any remaining application. Keep required deployment steps visible until application to the relevant environment is verified; never describe development application as production completion.

## 🚨 SCHEMA CHANGE DISCOVERED DURING A CYCLE — WARN IMMEDIATELY 🚨

**As soon as any schema or database-structure change becomes necessary, give the user a prominent warning in the conversation and update this document BEFORE editing the schema, creating a migration or changing the database. Do not wait until testing, handoff or deployment.** This applies even when the cycle is already authorised, the change is small, or the need is discovered midway through implementation. Include Prisma model changes and SQL changes to columns, tables, constraints, indexes, triggers or functions, even when `schema.prisma` itself does not change.

Use a large heading such as **🚨 DATABASE SCHEMA CHANGE / MIGRATION REQUIRED 🚨**. Explain what must change, why, the affected data and environments, whether existing data needs a backfill or could be lost, and which migration/application steps are required. If the migration has not yet been created, mark its name and application status as pending rather than inventing them; update the warning once they are known. Distinguish an on-disk schema edit, a generated migration and an applied database change.

The warning is required even when the exact change is already approved; it is not a request for repeated approval. If it introduces an unapproved requirement, material scope change or destructive action, follow the applicable approval rules before that work. Keep unaffected authorised work moving. Repeat any unapplied or unverified migration requirements prominently in the final handoff.

## Current T05 implementation scope — 20 October 2026

The subsequent compact-results refinement is authorised: show matching centres only, one ETA and rounded route duration, an explicit Google Maps link and a single approximate/non-live notice. Remove Parent buffer/maximum controls; use an internal 5/10/15-minute allowance for ≤20/≤40/>40 route minutes and a fixed 60-minute effective cap. Existing preference columns and historical values remain untouched and backwards compatible; runtime policy overrides legacy buffer/limit inputs. No schema/migration/database change is required. Verification: 147 backend, 213 frontend and 24 rollback-only PostgreSQL acceptance tests, type checks/full builds and 320/375/414/768px synthetic browser review pass. No new live provider or production work is claimed. Current feature/API guides govern; revision 3.8 coursework exports include this later presentation/policy update.

Shawn authorised departure-aware OneMap matching after retaining saved preferences/departure migration. The 20 October UI correction removes the separate travel page: travel remains declared in Search Preferences; lesson comparison retains its table and displays historical per-lesson origin/departure/duration snapshots with differing-origin warnings. Snapshot annotations use existing found_contexts JSONB, with no schema change or migration. Preserve queued settings through cart confirmation; never reroute or substitute current preferences on comparison. Use planned transit and explicitly approximate car/walking estimates; do not claim provider-arrive-by support. No additional migration or production change is planned. Preserve all prior migrations/data, shortlist/cart/tag decisions and no automatic routing on lesson comparison. Fresh verification is recorded in API.md: 23 native rollback-only tests passed; four additional live public-coordinate calls verified the new adapter separately from synthetic and desktop/320px browser checks. Scoped coursework wording reconciliation is complete at revision 3.7 (seven revised Word/PDF documents, ten diagram masters, 121 rendered pages); package/relationship, use-case field-label, embedded-figure and geometry checks pass. This documentation cycle makes no application/schema/migration/database change; preserve reviewed graphical layouts and historical Lab1/2/AI exchanges.

## Current documentation reconciliation — 21 October 2026

Revision 3.8 reconciles seven current Word documents, affected diagram masters and matching exports with subject-only preferences, automatic travel allowance/limit, matching-only concise cards and readable OneMap device-origin labels. Comparison retains all selected columns and historical travel warnings without child filtering or routing. This documentation-only cycle changes no application code, schema, migration or database. Existing development migration records above remain historical evidence; no migration was reapplied and no production work is authorised. Final checks passed: eight valid Word packages, seven refreshed Word/PDF pairs (121 pages), fifteen valid diagram masters, readable PNGs, 9 synchronised embedded figures and 270 preserved use-case field labels. Reviewed geometry, historical AI material and Lab1/2 originals are preserved. Application/schema/migration file hashes are unchanged during this documentation continuation.

## 1 Review the proposed cycle together

Read this file, the relevant current Lab 3 documents and the implementation before editing. Summarise what already works, what is incomplete, the proposed change and its affected user flows. Review the implementation and proposed edits with the user. Resolve choices that materially affect behaviour or scope before proceeding.

## 2 Check the documents and agree on differences

Compare the agreed change with the SRS, use cases, data dictionary, relevant diagrams/dialog map and implementation guides. Use the working copies under `lab3/`; the original Lab 1/2 submissions are historical references.

If anything does not match, explain:

- Which document and requirement or flow is affected.
- What the document currently says.
- What the implementation does or the proposed change would do.
- Whether the proposed action is to change the document, change the code to match it, or defer the item.

Ask the user which direction to take and wait for an answer before making an unapproved requirement change or implementing it. Do not silently rewrite a requirement to make an incomplete implementation appear compliant. If the user has already explicitly approved the exact document change in the current cycle, record that decision without asking the same question again.

## 3 Finish documentation first

Update the approved Lab 3 working documents before changing application code. Preserve stable requirement/use-case IDs and update related examples, data definitions, diagrams and exported formats where affected. Focused current feature notes may govern approved frontend changes without wholesale Word/PDF rewrites when that scope is agreed; explicitly retain any export-reconciliation gap instead of claiming it complete. Keep historical AI prompts/responses intact; record subsequent decisions separately. Preserve the original `lab2/` files.

Check consistency, links and any Word/PDF rendering. Present the document changes and any remaining mismatches to the user. Resolve outstanding decisions before implementation. An unresolved documentation decision pauses code work; it is not permission to choose a requirement on the user's behalf.

The current [documentation index](lab3/docs/README.md) points to one current guide per feature and explains authority/export limits. Update the relevant feature document in place: replace superseded wording, merge useful correction/revision notes, and remove obsolete note files after repairing links. Do not create a new revision document for each cycle or duplicate the feature contract across guides. Keep concise verification evidence with its limits, not an accumulating diary of overriding instructions. Coursework exports remain in the [coursework index](lab3/completed-documents-ver-2/README.md); historical Lab 1/2 originals and genuine AI exchanges remain intact. The [feature audit](lab3/docs/FEATURE_AUDIT.md) records coverage and gaps, not new scope approval.

## 4 Implement only the agreed changes

Once the documents are complete and code work is authorised for this cycle, implement the agreed scope. Keep shared frontend workflow state in context providers and define typed props only where necessary. Preserve server-side role, ownership, account-state and approval rules. Do not implement deferred integrations or unrelated backlog items automatically.

UI policy for future cycles: collection filters list only values present in their declared data scope, respecting other active filters where appropriate; recover selections after deletion/reload. Creation/edit selectors still offer supported values for new records. Corrected validation warnings/errors disappear dynamically. See [shared UI policy](lab3/docs/FRONTEND.md#shared-ui-policy).

If implementation reveals a new document mismatch or requires a material change in scope, return to step 2 within the same cycle. Explain it and ask before proceeding.

## 5 Verify and close the cycle

Run checks proportionate to the change and verify the agreed user flows. Keep these distinctions explicit: implemented code, automated tests, browser checks, real-provider checks and production verification. Do not claim an unrun check passed.

For database-affecting changes, verify migration status for the database used by the checks and update the prominent migration warning above. Call out any required migrations that remain unapplied or unverified in the handoff.

Report what changed, which documents/code were affected, what was verified, and what remains incomplete or deferred. Update the relevant audit/implementation notes without deleting unmet requirements. A documentation-only cycle can close without code changes; say so explicitly.

This completes one cycle. Stop at the agreed outcome. When the user starts the next cycle and asks to refer to `WORKFLOW.md`, read it again and begin at step 1; do not treat the prior cycle as blanket approval for new work.

## Current T06 messaging cycle — 21 October 2026

Shawn approved the reviewed [messaging scope](lab3/docs/MESSAGING.md): context-owned participant inbox/thread UI, centre-details entry, unread/read acknowledgement, retained drafts and same-key retry recovery. Align inbox/thread approval rules and ensure monotonic per-conversation message timestamps within the existing send transaction; add authorised counterpart names to history. Existing tables and migrations are retained; no schema change or production action is proposed. Verify current development status before native database checks, keep fixtures rollback-only, and warn immediately if any schema change becomes necessary. T07/T10 and unrelated backlog items are excluded.

T06 verification: implemented participant UI and scoped approval/timestamp fixes; 150 backend, 227 frontend and 26 rollback-only development PostgreSQL tests, type checks and full builds pass. Read-only development status confirmed eleven migrations up to date; no schema/migration/data rewrite or production action. Synthetic desktop and 320/375/414/768px browser checks are separate from human-account acceptance, which remains open. Final D01 graphical runtime/status labels remain outstanding; no claim of regenerated UC-12 diagram status labels. A pre-existing dynamic node:events import in the reverse-address test was changed to an equivalent static import to pass the current TypeScript check, without changing test behaviour.

## T06 automatic updates — 23 October 2026

Shawn approved visibility-aware five-second thread/fifteen-second inbox polling with lightweight authenticated change fingerprints, forward message paging, preserved drafts/history/scroll and failure backoff. Current MESSAGING.md governs this scoped refinement. Existing tables/indexes/migrations remain unchanged; verify development status before any native database tests, use rollback fixtures, and keep production untouched. No WebSocket, new provider, unrelated backlog or graphical-layout change is authorised.


Automatic-update verification: 150 backend, 240 frontend (13 new polling regressions), 27 rollback-only native PostgreSQL tests, type checks and full builds pass. Native checks cover authenticated fingerprints, precise forward paging, own-side read markers, no-store/strict inputs and approval/privacy boundaries. The test HTTP helper now exposes headers for cache-policy assertions. Fresh read-only development status confirmed all eleven migrations current before testing; schema/migration files remain unchanged and production was untouched. Synthetic browser evidence shows an incoming message appearing automatically with the unsent draft intact and no console errors; human-account delivery and broader performance acceptance remain open. API, frontend, architecture, feature audit/priority and the existing messaging guide are updated. Word requirements remain applicable; D01 diagram status-label reconciliation remains outstanding, without changes to reviewed layouts, coursework exports, historical AI or Lab1/2 originals.

## T06 coursework reconciliation — 23 October 2026

Shawn authorised reviewing all current Word documents and diagram masters and updating those affected by implemented messaging and automatic updates. Reconcile actual MessagesPage/ConversationProvider routes, participant access, immutable retries, read acknowledgement and visible five-second thread/fifteen-second inbox polling. Preserve repository refactor labels, all unrelated planned work, reviewed node/connector geometry, Lab1/2 originals and genuine historical AI exchanges. Refresh affected exports and verify Word packages, renders, diagram geometry and protected application/schema/migration hashes. This is documentation-only; no database access, migration or production action is needed. Broader D01 acceptance and human-account/performance verification remain separate.

Revision 3.9 reconciliation is complete: reviewed eight Word documents and fifteen diagram masters; updated seven Word/PDF pairs and four design master/PNG pairs (CD0, CD5, dialog map, architecture). Corrected implemented MessagesPage status/routes, context ownership, periodic update/catch-up contracts and the SRS embedded map; preserved planned DAO and unrelated backlog labels. Final render review covers 128 pages; all Word ZIP/XML/relationship checks and existing use-case template field labels pass. All fifteen masters preserve element IDs, positions, dimensions and connector geometry, and regenerated PNGs retain their original export dimensions. Protected hashes for 227 application/test/schema/migration, Lab1/2 and historical files match the start of this documentation cycle; genuine technology-report AI content is unchanged. Matching PDFs and indexes/feature notes are current. No database access, migration, application edit or production action occurred. Scoped T06 coursework wording/status reconciliation is closed; broader D01/D02 and human-account/performance/release acceptance remain tracked separately.
