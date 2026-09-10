# Analysis and Acceptance Notes

## Boundary/control allocation

- Public map/details boundaries use `DiscoveryController` and provider adapters.
- Registration/login boundaries use `AccessController`; role/status determines destination.
- Parent profile/preferences use `ParentProfileController`; matching and ranking use one
  reusable `MatchingController`.
- Shortlist/comparison use `DecisionSupportController`.
- Parent and centre conversation boundaries share `ConversationController`, which performs
  participant and centre-assignment checks for every request.
- Centre registration and System Administrator review share
  `CentreRegistrationController`; profile editing uses `CentreListingController`.
- System account management uses `AccountAdministrationController`, which records every
  successful administrative mutation in `AdminAuditEntry`.

## Critical acceptance scenarios

1. A guest filters centres and sees details but is prompted to authenticate for compare/message.
2. A Parent compares two centres across driving and public transit; one unavailable mode is
   labelled without removing the centre.
3. Reordering priorities from Travel–Rating–Fee to Rating–Fee–Travel deterministically changes
   tied result order and shows an explanation.
4. A Centre Applicant submits evidence, remains read-only while pending, receives a rejection
   reason, corrects the application and resubmits.
5. Approval promotes the Centre Applicant to Centre Administrator, creates a verified centre
   assignment and enables profile/timetable maintenance.
6. A Centre Administrator cannot edit or read messages for an unassigned centre.
7. A Parent can message an approved centre but sees no message action for an unverified centre.
8. Parent and Centre Administrator messages are immutable, ordered and scoped to participants.
9. A System Administrator can suspend/reactivate an account and an audit entry records both.
10. The final active System Administrator cannot be suspended or removed.

## Consistency rules

- A Session's subject and level must occur in the owning centre's offerings.
- The preferred transport mode must occur in selected transport modes.
- Ranking priorities contain Travel Time, Rating and Fee exactly once.
- Approval requires a pending/resubmitted registration, a Centre Applicant account and an active
  reviewer; promotion updates that same account rather than creating another one. The decision
  creates an applicant notification and an immutable audit entry.
- Verification-only matching rejects an unverified candidate with `CENTRE_NOT_VERIFIED` before
  preferred-mode travel evaluation.
- Messaging requires active Parent, verified active centre, enabled messaging and assigned
  Centre Administrator for centre-side access.
- Identity Provider passwords never enter the application domain model.
