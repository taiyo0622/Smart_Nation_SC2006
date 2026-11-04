# Centre registration and review

Current UC-10/16 contract and UC-11 identity-review rules. Updated 16 October 2026. See [Centre management](CENTRE_MANAGEMENT.md) for lessons/import and [Hourly offerings](HOURLY_OFFERINGS.md) for pricing/migrations.

Traceability: Lab 1 screens 09/10/13; SRS 15.1–15.8, 16.1–16.9 and 21.1–21.8 in the Lab 3 coursework copies. Current navigation and approval/publication refinements govern where exported wording differs.

## Register a centre

1. Sign in at `/app/auth` using Supabase email/password and complete local Tuition Centre onboarding. Public signup cannot grant administrator access.
2. Open Register centre at `/app/workspace/register/details`. Enter centre name, business identifier, contact email/telephone, representative name and authority evidence. Description/opening hours are optional. No redundant top-right Register a new centre button.
3. Type an address/postal query and explicitly select a OneMap candidate. Postal code, coordinates and official region are derived/rechecked, not manually entered. Editing the query invalidates previous geography; late responses cannot replace newer selections. Lookup failures retain input and offer retry. Geocoding does not verify authority.
4. Submit registration validates identity/contact/geography/authority only. New submissions exclude lessons, fees, academic sets and timetable. Internal staging saves details, then the server records an immutable PENDING version. If staging succeeds but submission fails, retry uses the same centre ID and retained inputs.
5. Success opens Registration status at `/app/workspace/status`. Cancel editing returns there without submitting. There are no user-facing Save private draft actions or draft browser. Unsent authority and in-memory edits may be lost on reload/logout; historical/internal staging records are not deleted.

Claim this local listing for review on an existing local public detail page prepares a proposal linked to that centre, not a duplicate. Another owner's listing or editor's draft cannot be taken over. Provider-only listings do not gain a Google claim/picker integration.

Centre claims continue to use the local `centreId` and administrator review. Creating a draft from a Google Place ID and fetching Google details for that draft are retired. Preserve legacy Place-ID columns/values and their existing identity-preservation checks; do not use them to call Google. No data cleanup or migration is included. Do not break centre-ID-based claim, correction, ownership or review behavior.

## Registration status

A read-only log, not a management entry point. Each immutable version shows Pending, Approved or Rejected (stored DENIED), submission/decision dates, reason and submitted details/history. Pending says Awaiting review; historical missing reasons say No reason provided. Refresh retrieves decisions; editing working data never changes a submitted snapshot. Centre configuration belongs in My centres.

## Correct a rejected registration

Register centre offers New registration and eligible rejected applications. Eligibility requires the current ACTIVE centre representative, their latest version being DENIED, no PENDING version for that centre and continued edit authority. Exclude missing/foreign-owned centres. Use version ordering, not array order.

Selecting an application copies its submitted identity, representative and authority evidence into editable context state, not an unrelated private draft or historical lesson fields. Show its actual rejection reason or No reason provided. New registration clears the correction and starts empty.

Resubmit registration stages/submits against the same centre ID to create the next immutable version. Normal validation, OneMap revalidation, duplicate/pending/ownership guards apply. Success returns to status with a new Pending row and unchanged prior decisions, not automatic approval or lesson access. Failures retain edits for retry. Refreshed pending/approved versions or lost ownership block resubmission while retaining input; never silently submit it as a new centre.

## Administrator review

An existing ACTIVE administrator opens `/app/workspace` for Registration reviews. Use a full-width pending applications table with centre/address, application type, version and a named Review action. Display the selected immutable submission below the table. Narrow screens keep columns inside a labelled, keyboard-scrollable table region. Paginate in groups of 100. Clearly separate identity/version/type, contacts/location, authority and decision history. Historical full-profile snapshots stay readable; new ones are identity-only.

Check identity, contacts, geography, authority, duplicates, applicant status and expected ownership. Lessons are not required for approval. Approve registration or Reject registration requires a nonempty reason; resolved reason errors disappear dynamically. Keep actions close to the reviewed record. Cancel writes nothing. Decisions carry the selected version; stale decisions refresh the queue and close the outdated review rather than claim success.

Approval atomically records identity, current approved registration, ownership, decision and audit, preserving existing offerings, Sessions and visibility. A new empty approved centre remains private. Denial publishes nothing from the proposal and preserves prior approved/public state. No automatic/Google verification or review-text import is introduced. Administrators gain no access to private Parent records/messages.

## Approval, publication and identity changes

Approval and visibility are distinct. My centres includes owned approved centres without lessons. First complete lesson publication makes a new centre public; existing public provider/curated listings are not retroactively hidden. Discovery still applies its area/filters; review does not push updates to loaded map results.

The badge reads Approved centre - registration reviewed and requires a valid approval plus a current ACTIVE centre-role managing account. It is not a tuition-quality guarantee. Registration proposals remain administrator-reviewed. The separate approved-owner "Edit centre details" flow immediately updates contact email, telephone, description and opening hours; name, address, business identifier and authority changes remain in registration review. Pending/denied registration proposals preserve prior publication; identity-only approval preserves lessons. Messaging retains its separate effective-approval, visibility and participant checks.

## Architecture and security

CentreContext owns workspace, correction selection, editor, authority, submissions/history, review selection, reasons and request state. It resets on account/role/status changes; late responses cannot repopulate another actor's context or continue save-then-submit after switching accounts. Pages consume context; typed props are limited to necessary reusable leaves. Shared pure frontend schemas do not replace server authorisation.

`CentreWorkspaceBoundary → CentreRegistrationControl / CentreProfileControl → repositories / Database` handles centre operations. `RegistrationReviewBoundary → CentreRegistrationControl.reviewRegistration` handles decisions. Tokens, ACTIVE role, ownership, duplicates, pending applications, versions and transactions are checked server-side. Private draft reads are scoped to the editor.

## Verification and document limits

Latest recorded run: 114 frontend tests, full server/frontend type checks and production builds passed. Nine correction cases cover snapshot/authority prefill, version/ownership eligibility, same-ID retry, unchanged history, new-form reset, cancellation, validation and refreshed revocation. A synthetic browser preview displayed correction details; browser selector automation did not complete. No live submission was used.

Earlier onboarding checks passed 20 rollback-fixture PostgreSQL acceptance tests and 59 backend unit/HTTP tests, covering private zero-lesson approval, first publication/rollback, last-lesson guards, immutable decisions, identity preservation and stakeholder isolation. These backend/database checks were not rerun during the frontend-only correction cycle. Real-account walkthroughs, multi-connection races and production acceptance remain separate.

The revision 3.7 coursework review preserves the reviewed registration/status and approval-before-lesson navigation; broader D01/runtime acceptance remains separate. See [document authority](README.md#document-authority) and D01 in [Task priorities](TASK_PRIORITIES.md).

Administrator table layout (23 October 2026): Accounts and pending centre applications now use full-width semantic tables with named View/Review actions, selected-row highlighting and details below. Existing contexts, filtering/paging, confirmations and decision recovery remain intact. Narrow layouts scroll inside labelled keyboard-focusable table regions with a scrolling hint; document width stays within the viewport. **257 frontend tests**, frontend type checks and build pass. Synthetic browser checks cover both tables at desktop and 320/375/414/768px, account selection and application selection, with no console errors. No live account mutation, database/schema/migration, provider or production work; existing coursework status reconciliation remains separate.

Permanent account deletion (approved 23 October): centre ownership must transfer through review before removal. Shared registration chains survive with nullable applicant/initiator/reviewer references labelled Deleted account; deleted applicants cannot be approved. Their pending requests become explicitly denied during purge, and representative/evidence plus matching personal contact email are redacted. Completed decisions may retain dates/reasons without their deleted reviewer. Other owners' business identity, lessons and approved registration pointers stay intact. ADMIN_ACCOUNTS.md and the new account-deletion migration govern; no automatic centre deletion or historical-chain cascade.
