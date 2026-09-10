# Change Impact and Traceability

## 1. Requested change mapping

| Requested capability | Formalised requirement/use case | Principal data |
|---|---|---|
| Tuition centre signs up | FR-1.2–1.5, UC-10 | CentreApplicant, CentreRegistration |
| Centre is shown as Verified after approval | FR-12, UC-11 | RegistrationStatus, VerificationDecision |
| Centre updates profile, fee, timetable, subjects | FR-13, UC-12 | TuitionCentre, Session, CentreAssignment |
| Parent-only messaging | FR-9, UC-13–15 | Conversation, Message |
| Parent-only comparison | FR-3.3, FR-11, UC-09 | Shortlist, TravelEstimate |
| Compare car, bus/public transport, etc. | FR-7.5, FR-8.2–8.4, FR-11.3–11.4 | TransportMode, TravelEstimate |
| Prioritise travel, rating and fee | FR-7.6, FR-8.8–8.9, FR-32 | rankingPriorities, rankExplanation |
| Administrator account CRUD | FR-14, UC-16 | UserAccount, AdminAuditEntry |
| Approve/deny centre registration | FR-12, UC-11 | CentreRegistration, VerificationDecision |
| Guest only browses/filters/views | FR-3–5, UC-03–04 | GuestSearchCriteria |

## 2. Important modelling decisions

1. “Credible” is called **Verified**. It means approved in TuitionFinder SG, not government
   accreditation or a guarantee of teaching quality.
2. Centre “budget” is represented as monthly tuition **fee**. Budget remains a Parent preference.
3. Public transport represents bus/train routing. A provider may not expose bus-only routing;
   unavailable or combined-transit results must be labelled honestly.
4. The Parent selects several modes for display but one preferred mode for the hard travel limit
   and travel ranking. This prevents ambiguous match results.
5. Ranking is lexicographic rather than an unexplained weighted score: the first chosen criterion
   decides, then the second, then the third, then centre name.
6. Removing an account never gives the System Administrator access to provider passwords and
   may be implemented as deactivation where audit retention is required.

## 3. Changes from the previous baseline

- Added Centre Applicant, Centre Administrator and System Administrator actors.
- Split Parent and centre registration behaviour.
- Added account and registration workflows/statuses.
- Added persistent, centre-scoped messaging.
- Expanded travel from one implicit mode to multiple selected modes plus one preferred mode.
- Replaced fixed fee/travel ordering with saved Parent ranking priorities.
- Made comparison explicitly Parent-only and multi-mode.
- Added guest transient filters without granting personalised matching.
- Added central account administration and immutable audit records.

## 4. Scope and implementation impact

The product is now a two-sided platform with privileged administration. It requires role-based
access control, registration evidence storage, asynchronous approval, centre ownership, listing
editing, messaging, account lifecycle management and audit logging. These are material changes,
not merely extra buttons on the original screens.

Recommended implementation order:

1. Existing public browse/details and Parent profile/matching core.
2. Multi-mode travel and deterministic ranking.
3. Parent-only shortlist and comparison.
4. Centre registration, administrator review and centre profile maintenance.
5. Messaging and account-management hardening.

## 5. Open policy questions for team confirmation

- What evidence is sufficient to approve a centre, and who may view/download it?
- Can one account manage multiple centres and can one centre have multiple administrators?
- Does rejection allow unlimited resubmission, and can an approval be revoked?
- Is account “remove” a soft deletion, permanent deletion or Identity Provider deletion request?
- How long are messages, evidence and audit records retained?
- May a Parent block/close a conversation, and may a centre reopen it?
- Which routing provider and transport modes will be demonstrated with real versus fake data?
- Are unverified provider-discovered centres included in personalised matching by default?

Until decided, the SRS assumptions and safe-denial behaviour apply.
