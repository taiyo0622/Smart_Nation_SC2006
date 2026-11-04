# Centre management and offered lessons

Current UC-11 contract, updated 16 October 2026. [Registration and review](CENTRE_REGISTRATION.md) establish identity/ownership first. [Hourly offerings](HOURLY_OFFERINGS.md) defines prices, Sessions and migrations.

## Navigation and access

- My centres at `/app/workspace/centres` lists all approved centres owned by the authenticated ACTIVE representative, including private ones. Show actual Visible or Not visible — no published lessons status. Other owners' private centres are excluded.
- `/app/workspace/centres/details?centre=<id>` shows details, lesson overview and Edit centre details, Add offered lessons and Import lessons actions. Edit centre details opens a separate centre-scoped form; Save changes takes effect immediately and returns to that centre's management page.
- Creation/editing uses the separate `/app/workspace/centres/lesson-entry?centre=<id>` page; import uses `/app/workspace/centres/import?centre=<id>`. Neither is embedded in the overview.
- Registration status is log-only; rejected correction belongs in Register centre. Legacy `/app/workspace/lessons?centre=<id>` opens management details; old registration-wizard lesson URLs recover to status.

Every private route/API rechecks current approved ownership and ACTIVE centre-role status. A pending application, historical approval or cached completed step is insufficient. Ownership/account changes revoke access. Context providers own shared selection/buffers; typed props serve only necessary reusable leaves.

## Editing centre details

The approved owner can immediately update contact email, telephone, description and opening hours from the dedicated edit page linked by Edit centre details. Centre name and address appear as read-only reference fields; business identifier and representative-authority details are not shown in this editor. Save changes persists the four editable local details and returns to centre management with confirmation. Cancel discards unsaved edits. The update preserves identity, location, approval, ownership, offerings, Sessions and visibility. Name, address, business-identifier and authority changes remain in Register centre for administrator review.

## Lesson overview and editing

Configure individual year → subject → Group/Individual format, without an exam/stream layer. The overview shows one populated year at a time; omit empty years and All levels. After deletion/reload select another populated year or show an empty state. Creation selectors still offer all supported values.

The selected year's overview spans the available width. Compact subject/format cards show fees/comments, with at most two rows per page and responsive pagination. Overview actions are Edit/Delete/Undo, not Add. Editing fixes the combination keys; add another card to change them. Undo restores missing entries without overwriting later edits.

The separate editor selects year, subject, Group/Individual, hourly fee, optional comments and recurring times. Duplicate year/subject/format combinations block addition with an error directing the representative to edit the existing listing. Changing the combination or deleting its conflict clears the warning dynamically; editing itself is not a duplicate. Save card updates the in-memory buffer, not the database or public listing. Cancel/Escape discards the temporary edit; finish/cancel it before leaving its workflow.

There are no explicit Save private lesson draft actions or draft browser. Working changes/imports remain in memory until Publish offered lessons. Navigation within the active workflow retains them, but reload/logout may discard them. Historical saved drafts/internal endpoints are not deleted. Preserve any separate identity proposal.

## Import another centre's lessons

Choose another currently approved centre owned by the same ACTIVE representative. Exclude the destination and unavailable/foreign-owned sources. With no sources, show a helpful empty state rather than an empty selector.

Copy published years, subjects, Group/Individual formats, rates/comments and recurring times. Do not copy unpublished source drafts, persistent Session IDs, identity, location, registration, ownership or visibility. The source remains unchanged. Replace destination lessons entirely, without merging destination-only entries; derive academic sets and recreate destination-linked Sessions on publication.

If lesson data exists in the destination's working buffer, historical saved draft or published listings, show a warning card naming both centres:

> Import will overwrite this centre's lessons
>
> Importing replaces its editable lessons and schedule with a copy from the selected centre. Published listings stay unchanged until publication. The source centre will not change.

Offer Cancel and Overwrite and import. Nothing is overwritten before confirmation. Changing source/destination requires renewed confirmation; refreshed lesson data appearing after an empty-state check also requires the warning. Failed refresh/validation/revoked permission leaves the buffer unchanged. Late results cannot replace another selected editor/account. Import is private and never publishes automatically.

## Publication and feedback

Publish offered lessons validates complete rates and corresponding Sessions, current approval/ownership and reviewed identity. First valid publication atomically saves offerings/Sessions and makes the same approved centre public. Later publications update it, not a new marker per lesson. Reject removal of the last complete public lesson, retaining prior state; no unpublish workflow is added. Failed Session writes roll back publication. Ordinary lessons need no repeat authority review. Contact email, telephone, description and opening hours can be updated immediately through the separate owner profile editor; identity and location remain in the reviewed registration flow.

Success redirects to centre management details with a dismissible accessible notification:

- First publication: Offered lessons published. Your centre is now visible to parents.
- Later publication: Offered lessons updated. Your centre remains visible to parents.

Failure retains edits without success/redirect. Notifications survive the successful redirect, not unrelated navigation. Resolved validation errors clear dynamically; unresolved network/permission failures remain until actual recovery. General filter/accessibility rules are in [Frontend](FRONTEND.md#shared-ui-policy).

## Current navigation

```mermaid
flowchart TD
  Approval[Approved ownership] --> Centres[My centres]
  Centres --> Details[Centre details and lesson overview]
  Details --> Identity[Edit identity details]
  Identity --> Log[Submit proposal: registration status log]
  Details --> Entry[Separate add/edit lesson page]
  Entry -->|Save card or cancel| Details
  Details --> Import[Choose another owned approved centre]
  Import -->|Destination has lessons| Warning[Overwrite warning]
  Warning -->|Cancel| Details
  Warning -->|Confirm overwrite| Buffer[Replace editable lesson buffer]
  Import -->|Empty destination: confirm import| Buffer
  Buffer --> Details
  Details -->|Publish complete lessons| Published[Atomic publication]
  Published --> Notice[Notification and redirect]
  Notice --> Details
```

## Persistence and verification

CentreRegistrationControl owns identity staging/review; CentreProfileControl owns approved-owner lesson/contact publication. The lesson-only draft endpoint preserves a separate identity proposal; the profile endpoint rechecks reviewed identity and atomically replaces offerings/Sessions. Import uses the authorised workspace, not a new API privilege. No management/import schema or environment change was needed.

The management/import cycle recorded 101 frontend tests, type checks and production builds passing. Mock API tests cover overwrite without merging, published sources, Session-ID removal, permissions, newly populated destinations, failures, private buffers and notifications. Synthetic previews covered visibility, log-only status, separate entry/cancel and overwrite warnings. The later correction run passed 114 frontend tests. Earlier backend/database evidence is in [Registration](CENTRE_REGISTRATION.md#verification-and-document-limits), not claimed rerun here. Real-account import/publication and production acceptance remain separate. Export reconciliation is D01; the current sketch has no removed Save draft branch.

Coursework consistency review for the approved-owner details editor remains open under [D01 and D03](TASK_PRIORITIES.md#documentation-and-submission-lane). Check the UC-11 requirements, screen/dialog, design and traceability artifacts against the implemented scope: immediate Save for contact email, telephone, description and opening hours; centre name/address read-only in this editor; identity and location changes remain in registration review. Update only artifacts that conflict with this contract.

Lesson publication preserves stable Session IDs, assigns server IDs to new slots and retires omitted Sessions so Parent saves remain recoverable. The editor keeps returned IDs in its working buffer and restores IDs when opening older drafts that match current slots. Imports omit source IDs; foreign/repeated IDs and duplicate natural slots are rejected. Private identity proposals stay separate from the lesson buffer. See [saved lesson lifecycle](SHORTLIST.md#stable-lesson-identity).

Hourly-only write standard — approved 26 October 2026: centre lesson drafts and publication reject monthly-fee payloads; publication requires complete hourly offerings with matching Sessions. The UI already exposes only SGD/hour. Existing monthly records/snapshots remain labelled legacy, never converted automatically. Editing/importing legacy content requires explicitly entering hourly prices before publication; no migration or historical rewrite. HOURLY_OFFERINGS.md owns the contract.
