# Documentation and implementation workflow

Use this workflow when the user asks to refer to `WORKFLOW.md` for the next edit cycle. A cycle covers one agreed set of changes, from review through verification. It does not authorise work on every remaining item in the backlog.

# 🚨 REQUIRED DATABASE MIGRATIONS — CHECK BEFORE RUNNING UPDATED CODE 🚨

> [!WARNING]
> **PULLING CODE OR GENERATING THE PRISMA CLIENT DOES NOT APPLY DATABASE MIGRATIONS.**
> **The Shortlist changes require BOTH migrations below in every database that runs this code. Without them, saves can fail because `found_contexts` is missing or the database still enforces the old ten-centre limit.**

| Required migration | Database change | Recorded application status |
| --- | --- | --- |
| `20261016064000_shortlist_found_contexts` | Adds `shortlist_entries.found_contexts` as a non-null JSONB array with default `[]` and an array constraint. Existing entries retain unknown historical context. | Applied to development on 16 October 2026; other environments require verification/application. |
| `20261016065000_shortlist_limit_twenty` | Updates the PostgreSQL capacity safeguard from ten to twenty centres while retaining the Parent-shortlist lock. | Applied to development on 16 October 2026; other environments require verification/application. |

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
