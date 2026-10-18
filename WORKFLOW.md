# Documentation and implementation workflow

Use this workflow when the user asks to refer to `WORKFLOW.md` for the next edit cycle. A cycle covers one agreed set of changes, from review through verification. It does not authorise work on every remaining item in the backlog.

# 🚨 REQUIRED DATABASE MIGRATIONS — CHECK BEFORE RUNNING UPDATED CODE 🚨

> [!WARNING]
> **PULLING CODE OR GENERATING THE PRISMA CLIENT DOES NOT APPLY DATABASE MIGRATIONS.**
> **The Shortlist changes require ALL FOUR migrations below in every database that runs this code. Missing migrations can leave absent history/lesson fields, incompatible saved-item identity or the old ten-centre limit.**

## 🚨 CHILD TAGS SCHEMA MIGRATION REQUIRED 🚨

The approved lesson cart and multiple-child tagging change requires a new `shortlist_entry_children` join table with `(entry_id, child_id)` identity and foreign keys to saved entries and child profiles. Migration: `20261018090000_shortlist_children`; applied to the configured Supabase development database on 18 October 2026 after isolated PostgreSQL checks; all 21 rollback-only native acceptance tests passed. Existing saves remain unassigned; no child is inferred and no existing saves/history are deleted. Removing a saved entry or deleting a child cascades only its tag links. Child ownership is checked transactionally on every assignment. Cart confirmation must save all selected lessons/tags atomically under the Parent shortlist lock; one Session still counts once toward twenty total items. No existing table columns need changing. All nine migrations are required on other databases before running this code. No production application is authorised. The migration creates only the tag table/index and its foreign keys/RLS; existing rows remain unassigned. The earlier two-centre-save checksum baseline predates current lesson saves and is not a current preservation baseline; do not restore it over Parent changes.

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
