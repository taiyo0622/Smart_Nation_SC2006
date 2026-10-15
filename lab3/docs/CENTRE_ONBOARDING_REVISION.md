# Register the centre before adding lessons

Revision 3.3's [implemented centre management flow](CENTRE_MANAGEMENT_REVISION.md) supersedes this record's status-to-management navigation with My centres, a dedicated lesson editor and confirmed overwrite import. The implementation and verification below remain the historical revision 3.2 record.

Revision 3.2, implemented locally on 15 October 2026 after documentation approval. This replaces the previous details → offered lessons → submit registration flow and its step-two gate. Registration now submits details only; only the current ACTIVE approved owner can manage offered lessons. Production deployment and manual real-account browser acceptance are not claimed.

## Agreed flow

1. **Register centre — UC-10:** authenticate as a centre representative and enter business identity, contacts, explicitly selected OneMap address/derived geography, representative name and authority evidence. Description/opening hours remain optional. No offered lessons, prices, academic sets or timetable are required or included in a new registration snapshot. Save an incomplete private details draft or submit complete details for review.
2. **Registration status:** show Pending, Approved or Rejected with version, date, reason and immutable submitted details. Pending/rejected applicants may maintain their details draft but cannot publish or manage offered lessons for that unapproved centre. Correcting a rejection creates a new snapshot; it never edits the old one.
3. **Administrator review — UC-16:** check identity, contacts, selected geography, authority, duplicates, current applicant state and expected ownership. Approve/deny with a reason. Approval atomically records the decision, current approved registration, authorised ownership and audit; it does not require or invent lessons and does not automatically publish a new empty centre.
4. **Offered lessons — UC-11:** a current ACTIVE approved owner opens a separate management page and adds/edits/deletes year → subject → Group/Individual hourly fee, optional fee comments and linked recurring Sessions. A lesson must have a valid rate and corresponding Session before it can be published. Save each valid change independently of registration; no repeat authority evidence or identity approval is required for ordinary lesson changes. Unsaved/incomplete lesson edits remain private.
5. **First publication:** an approved new centre with no complete lesson remains hidden from public discovery, details, map markers and personalised results. The first valid published lesson atomically saves its offerings/Sessions and makes the approved centre public. Subsequent valid lesson changes update the same centre/listing; they do not create a new registration, centre identity or map marker per lesson.

There is no need to enter every lesson in one sitting. Approval and publication are distinct: an approved centre can exist with zero offered lessons and zero Sessions. New centres must have at least one complete lesson before becoming public. Existing public provider/curated listings are not retroactively deleted by this new-centre onboarding rule.

## Permissions and retained rules

Only the current ACTIVE authorised owner of an approved centre can manage/publish its lessons. A centre-role account or PENDING application alone is insufficient. Parent messaging retains the existing approved-active-owner and participant checks; approval does not manufacture conversations or bypass public visibility. Administrators do not gain access to private messages or Parent records.

Once a centre is public, keep SRS 16.4's minimum complete-lesson requirement. Reject a publication update that would remove the last complete lesson, retaining the prior public state; this revision does not add a new unpublish workflow. Business identity/address/ownership changes still need review. An identity-only approval must preserve existing published lesson data and the last valid public profile while a proposal is pending/denied.

Keep OneMap selection, five regions, supported individual years, no exam layer, hourly versus legacy monthly units, immutable snapshots, required decision reasons and no automatic/Google verification. Do not rewrite historical full-profile submissions; accept them as history while using the new identity-only contract for new submissions.

## Proposed navigation and responsibilities

Implemented navigation (the frontend router uses `/workspace/...` under its `/app` base):

- `/app/workspace/register/details`: single registration-details form; Submit registration replaces Next: offered lessons. Keep the Register centre tab and no redundant top-right reset button.
- `/app/workspace/status`: existing status table; Approved rows expose Manage offered lessons for the owned centre. Pending/rejected rows expose allowed details correction/resubmission only.
- `/app/workspace/lessons`: separate approved-owner management screen using CentreContext and the existing year/subject/format editor. Direct navigation rechecks the selected centre's approval/ownership; it must not use a cached “details completed” flag.

CentreWorkspaceBoundary remains the HTTP boundary. CentreRegistrationControl owns details drafts, immutable identity submissions and review. CentreProfileControl owns approved-centre lesson/contact publication and separate private lesson buffers. Repositories persist CentreRegistration, TuitionCentre, offered-lesson JSON and Sessions within transactions. Frontend contexts own shared selection/draft/status state; typed props remain limited to necessary reusable components. Approval is derived independently of `is_public`, with public repository reads still filtering visibility.

## Diagram changes

- [Revised centre dialog map](../completed-documents-ver-2/diagrams/Centre_Registration_Dialog_Map.excalidraw) and [preview](../completed-documents-ver-2/diagram-renders-v3/Centre_Registration_Dialog_Map.png): registration no longer passes through a lesson editor; approved owners enter lesson management from status.
- [Revised centre entity detail](../completed-documents-ver-2/diagrams/Centre_Approval_Publication_Model.excalidraw) and [preview](../completed-documents-ver-2/diagram-renders-v3/Centre_Approval_Publication_Model.png): approval/ownership are independent of public visibility; zero lessons/Sessions are valid before first publication. This scoped model introduces no new table or registration-status enum.
- The [complete use-case diagram](../completed-documents-ver-2/diagrams/Complete_Use_Case_Diagram.excalidraw) ([preview](../completed-documents-ver-2/diagram-renders-v3/Complete_Use_Case_Diagram.png)) retains its actors, UC IDs and include/extend relationships. UC-11 is renamed Manage Centre Profile and Offered Lessons. Notes clarify UC-10's details-only registration, UC-11's approved ACTIVE owner requirement, and UC-16's separation of approval from first publication. UC-10/11/16 descriptions and boundary/control responsibilities also change. Other copied full-system drawings remain historical; the focused revision diagrams supersede their centre-onboarding/publication shorthand, not unrelated system areas. A full runtime design redraw remains D01.

## Implementation and verification

Implemented in the authorised code cycle:

- Identity-only registration validation and snapshot projection; new details writes reject lesson/protected fields. Historical full snapshots remain unchanged and are projected to identity during review.
- Approval applies identity/ownership/decision/audit atomically without changing visibility, offerings or Sessions. First publication remains a separate locked transaction. Existing SQL constraints already permit approved private centres; no schema migration or environment change was needed.
- `PUT /api/workspace/:id/lessons/draft` saves only lesson keys for the current approved ACTIVE owner, preserving a separate identity proposal in the existing JSON draft. Empty/incomplete buffers stay private. Details writes preserve saved lesson keys; publishing refreshes them without replacing an identity proposal.
- `PUT /api/workspace/:id/profile` rechecks role, account, approval, ownership, reviewed identity and complete rate/Session validation. Invalid last-lesson removal is rejected; a failed Session write rolls back first publication. New centres use the same centre ID/map marker throughout.
- Details → status replaces the wizard. Current approved rows/centres expose Manage offered lessons. Direct links reload the private workspace before mounting the editor; pending/rejected/stale-approved/foreign-owner states do not grant access. Legacy `/workspace/register/lessons` routes recover to status.

Verified: 20 PostgreSQL acceptance tests (all generated fixtures rolled back), 59 backend unit/HTTP tests, 85 frontend workflow/context tests, TypeScript checks and production build. Acceptance coverage includes zero-lesson approval staying hidden, first publication, invalid last-lesson deletion, publication-write/audit rollback, immutable snapshots, denial/identity-change preservation, stakeholder isolation, stale review and ownership transfer revoking the old owner's access. Provider calls are injected fixtures in these tests; no Google integration was added. A real multi-connection race, manual signed-in browser session and production deployment have not been verified here.

The earlier Word/PDF revision 3.2 exports record the documentation-signoff stage; their “implementation pending” statements are historical status, superseded by this implementation record. The approved use-case contract and diagrams remain unchanged by implementation.

Follow [WORKFLOW.md](../../WORKFLOW.md) for the next cycle. This implementation does not authorise other backlog work or mark the full D01 runtime design redraw complete.
