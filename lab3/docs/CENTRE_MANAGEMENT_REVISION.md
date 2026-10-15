# Centre management navigation and lesson import

Revision 3.3 — implemented locally, 15 October 2026. This revision supersedes conflicting navigation wording in revision 3.2 and WORKSPACE_UI.md. Shawn clarified that this focused revision/frontend note is sufficient for implementation: wholesale Word/PDF rewrites are not a prerequisite. Historical exported diagrams remain revision 3.2; the navigation sketch below records the current delta. Production and real-account acceptance are not claimed.

## Agreed navigation

Latest UI refinement (15 October 2026): remove both explicit Save private draft and Save private lesson draft actions, plus the Your details drafts browser. Registration exposes Submit registration/Cancel; lesson management exposes Publish offered lessons. Card editing and imports remain unsaved in-memory working changes until publication; navigation within the active management workflow retains them, but reloading may discard them. Historical draft rows and internal draft endpoints are not deleted: registration submission still uses the internal staging operation and pending identity proposals remain protected. This refinement supersedes earlier references below to user-facing draft-save/recovery controls; it does not authorise destructive database cleanup.

- Register centre remains details-only, followed by submission and the registration-status log.
- Registration status shows immutable submission versions, Pending/Approved/Rejected, submission/decision dates and decision reasons. It is not an entry point to centre details, editing or lesson management. Remove management actions and the centres/private-drafts section from this tab. Details-draft recovery and rejected-application correction belong in Register centre, not the status log.
- Add a persistent **My centres** tab containing all currently approved centres owned by the authenticated representative, including those not publicly visible. It does not expose other representatives' private centres. Indicate **Visible** or **Not visible — no published lessons**, using actual visibility rather than assuming approval means publication.
- Selecting a centre opens its private management details page, with centre details, current lesson overview and separate Edit details, Add offered lessons and Import lessons actions. Keep the populated-level overview and two-row pagination rules.
- Add offered lessons is a separate page, not a disclosure or embedded form below the overview. Existing listing edits may open that dedicated editor with the listing selected. Context providers retain shared selection and private draft state; reusable leaves use typed props only when needed.
- Identity/address changes still require review. These navigation changes do not bypass approval or publish identity changes directly.

## Import — approved overwrite behaviour

The source is another currently approved centre owned by the same ACTIVE centre representative. The destination is the selected approved centre. Exclude the destination from source choices, and exclude unavailable/foreign-owned sources. If none exist, show a helpful empty state rather than an empty selector.

Copy the source's published offered lessons: individual years, subjects, Group/Individual formats, hourly fees, fee comments and linked recurring lesson times. Copy values, not persistent Session IDs, centre identity, location, registration records, ownership or visibility. Do not copy another centre's unpublished private draft. The source remains unchanged.

**Replace, do not merge:** importing replaces all lesson data in the destination's editable private draft. Do not retain destination-only lessons or ask the user to reconcile duplicate combinations. Derive academic sets from the imported offerings; recreate destination-linked recurring sessions on publication. Keep the destination's separate identity proposal intact.

If any destination lesson data exists in its current unsaved editor, saved lesson draft **or published listings**, show a warning card before applying the import:

> **Import will overwrite this centre's lessons**
>
> This centre already has a lesson draft or published listings. Importing replaces its editable lessons and schedule with a copy from the selected centre. Your published listings stay unchanged until you publish the imported draft. The source centre will not change.

Offer **Cancel** and **Overwrite and import**. No overwrite occurs before explicit confirmation. Show the source and destination names in the confirmation. Recheck if either selection changes; confirmation for one source/destination pair does not authorise another. A failed import leaves the destination unchanged.

Imported lessons remain editable and private until saved/published through the normal validation flow. The overwrite warning covers the replacement draft of existing published lessons; importing itself does not mutate live listings or change public visibility. Publication later replaces the destination's live lesson set atomically. Current complete-lesson and last-public-lesson guards remain in force.

Both centres must satisfy current ACTIVE-account, role, approval and ownership checks when their data is accessed or changed; historical approval rows or client-side filters never grant authority. Ownership changes revoke access. Import cannot be used to access arbitrary centre IDs or another account's private buffers.

## Publication feedback

After successful publication, navigate to the selected centre's management details page and show a dismissible, accessible notification. On first visibility use:

> Offered lessons published. Your centre is now visible to parents.

For later publications use **Offered lessons updated. Your centre remains visible to parents.** Do not show success or redirect on failed publication. Carry notification state across the successful redirect without leaving a permanent editor banner or repeating it on unrelated navigation.

## Documentation and verification scope

- UC-10 retains details-only registration; its status destination is now a log only.
- UC-11 includes centre selection, private details, dedicated lesson creation/editing and same-owner overwrite import. Import is an alternative action within UC-11, not a new actor or automatic publication step.
- UC-16, entity relationships, approval/publication invariants and role rules remain unchanged. No schema change is prescribed by this requirement; assess the existing persistence design during implementation.
- The centre dialog map needs new My centres → centre details → add/edit/import → details transitions, a conditional overwrite-confirmation branch, and publication notification/redirect. The revision 3.2 diagram and embedded/exported figures remain historical until reconciled; do not describe them as current 3.3 diagrams.
- UC-10/11's navigation/import delta is recorded here and in the frontend guide. Broader Word/PDF/Excalidraw reconciliation is deferred, not an implementation blocker, following Shawn's clarification. Existing exported figures and their test counts describe revision 3.2, not 3.3.
- Acceptance checks must include empty/populated destinations, unsaved/saved/published overwrite warnings, cancellation, source preservation, successful replacement without merge, identity-proposal preservation, private-before-publication, permission revocation, direct-link guards, log-only status, and notification after successful publication. No real user data may be overwritten merely to test this flow.

## Current navigation sketch

```mermaid
flowchart TD
  Register[Register centre details] --> Submit[Submit for review]
  Submit --> Log[Registration status: log only]
  Review[Administrator approval] --> Centres[My centres: owned approved centres]
  Centres --> Details[Centre details and lesson overview]
  Details --> Identity[Edit details / submit identity proposal]
  Identity --> Log
  Details --> Entry[Separate add/edit lesson page]
  Entry -->|Save card or cancel| Details
  Details --> Import[Select another owned approved centre]
  Import -->|Destination not empty| Warning[Overwrite warning and confirmation]
  Warning -->|Cancel| Details
  Warning -->|Overwrite and import| Draft[Replace editable private lesson buffer]
  Import -->|Empty destination: confirm import| Draft
  Draft --> Details
  Details -->|Save draft| Private[Persist private lesson buffer only]
  Private --> Details
  Details -->|Publish valid complete lessons| Published[Atomic publication]
  Published --> Notice[Notification and redirect to centre details]
  Notice --> Details
```

## Implementation notes

- `/app/workspace/centres` lists owned approved centres and actual visibility. `/app/workspace/centres/details?centre=<id>` shows centre details and the populated-level lesson overview. `/app/workspace/centres/lesson-entry?centre=<id>` hosts creation/editing; `/app/workspace/centres/import?centre=<id>` hosts import confirmation. The legacy `/app/workspace/lessons?centre=<id>` opens the management details view.
- Registration status is log-only. Details drafts/rejected corrections are recoverable from Register centre. All private management routes retain current approved-owner checks; selecting Register centre from management starts a new registration rather than reusing the managed identity.
- CentreContext refreshes the authenticated, server-scoped workspace before import, validates both owners/approvals, parses the lesson-only projection and replaces the in-memory buffer. Save private lesson draft persists it using the existing approved-owner endpoint. Publication uses the existing transactional profile endpoint, which recreates destination Session rows and retains identity-review rules. No new API authority, database migration or environment variables are needed.
- A failed refresh/validation/revoked permission leaves the editable buffer unchanged. If a supposedly empty destination acquires saved/published lesson data before import, require a new overwrite confirmation. Late results cannot overwrite a different selected editor or account.

## Verification

On 15 October 2026: all 101 frontend tests, TypeScript checks and server/frontend production builds pass. The added tests cover log-only status, invisible approved centres, separate entry/edit navigation, cancellation, overwrite without merging, published-source rather than private-source data, Session-ID removal, empty destinations, private saving, refreshed source/destination permissions, newly populated destinations, failed refresh/publication, first-publication versus update notifications and dismissal/navigation recovery. Existing permission, registration, matching and context tests remain passing.

Browser checks used labelled synthetic context fixtures only: My centres showed both visibility states; Registration status had no management actions; Add offered lessons opened the separate editor and Cancel returned to details; source selection displayed the overwrite warning with both centre names. The new My centres view was visually checked at 320 px without horizontal page overflow, and the warning was inspected at the normal browser width. Preview methods do not write to real accounts or the database. Actual import/publication state transitions were tested with mocked authenticated API responses, not a real-account end-to-end session. No schema or backend changes were required; prior backend/database test counts are historical and were not rerun for this frontend cycle. Build warnings concern existing third-party Zod comment annotations, not a failed build.
