# Documentation and implementation workflow

Use this workflow when Shawn asks to refer to `WORKFLOW.md` for the next edit cycle. A cycle covers one agreed set of changes, from review through verification. It does not authorise work on every remaining item in the backlog.

## 1 Review the proposed cycle together

Read this file, the relevant current Lab 3 documents and the implementation before editing. Summarise what already works, what is incomplete, the proposed change and its affected user flows. Review the implementation and proposed edits with Shawn. Resolve choices that materially affect behaviour or scope before proceeding.

## 2 Check the documents and agree on differences

Compare the agreed change with the SRS, use cases, data dictionary, relevant diagrams/dialog map and implementation guides. Use the working copies under `lab3/`; the original Lab 1/2 submissions are historical references.

If anything does not match, explain:

- Which document and requirement or flow is affected.
- What the document currently says.
- What the implementation does or the proposed change would do.
- Whether the proposed action is to change the document, change the code to match it, or defer the item.

Ask Shawn which direction to take and wait for an answer before making an unapproved requirement change or implementing it. Do not silently rewrite a requirement to make an incomplete implementation appear compliant. If Shawn has already explicitly approved the exact document change in the current cycle, record that decision without asking the same question again.

## 3 Finish documentation first

Update the approved Lab 3 working documents before changing application code. Preserve stable requirement/use-case IDs and update related examples, data definitions, diagrams and exported formats where affected. Focused current feature notes may govern approved frontend changes without wholesale Word/PDF rewrites when that scope is agreed; explicitly retain any export-reconciliation gap instead of claiming it complete. Keep historical AI prompts/responses intact; record subsequent decisions separately. Preserve the original `lab2/` files.

Check consistency, links and any Word/PDF rendering. Present the document changes and any remaining mismatches to Shawn. Resolve outstanding decisions before implementation. An unresolved documentation decision pauses code work; it is not permission to choose a requirement on Shawn's behalf.

The current [documentation index](lab3/docs/README.md) points to one current guide per feature and explains authority/export limits. Update the relevant feature document in place: replace superseded wording, merge useful correction/revision notes, and remove obsolete note files after repairing links. Do not create a new revision document for each cycle or duplicate the feature contract across guides. Keep concise verification evidence with its limits, not an accumulating diary of overriding instructions. Coursework exports remain in the [coursework index](lab3/completed-documents-ver-2/README.md); historical Lab 1/2 originals and genuine AI exchanges remain intact. The [feature audit](lab3/docs/FEATURE_AUDIT.md) records coverage and gaps, not new scope approval.

## 4 Implement only the agreed changes

Once the documents are complete and code work is authorised for this cycle, implement the agreed scope. Keep shared frontend workflow state in context providers and define typed props only where necessary. Preserve server-side role, ownership, account-state and approval rules. Do not implement deferred integrations or unrelated backlog items automatically.

UI policy for future cycles: collection filters list only values present in their declared data scope, respecting other active filters where appropriate; recover selections after deletion/reload. Creation/edit selectors still offer supported values for new records. Corrected validation warnings/errors disappear dynamically. See [shared UI policy](lab3/docs/FRONTEND.md#shared-ui-policy).

If implementation reveals a new document mismatch or requires a material change in scope, return to step 2 within the same cycle. Explain it and ask before proceeding.

## 5 Verify and close the cycle

Run checks proportionate to the change and verify the agreed user flows. Keep these distinctions explicit: implemented code, automated tests, browser checks, real-provider checks and production verification. Do not claim an unrun check passed.

Report what changed, which documents/code were affected, what was verified, and what remains incomplete or deferred. Update the relevant audit/implementation notes without deleting unmet requirements. A documentation-only cycle can close without code changes; say so explicitly.

This completes one cycle. Stop at the agreed outcome. When Shawn starts the next cycle and asks to refer to `WORKFLOW.md`, read it again and begin at step 1; do not treat the prior cycle as blanket approval for new work.
