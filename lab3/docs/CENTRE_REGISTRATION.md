# Centre registration and review

## Revision 3.2 implemented flow

Registration collects centre details and representative authority only, then submits directly to status. Administrator approval establishes identity/ownership without requiring lessons or automatically publishing an empty new centre. After approval, the current ACTIVE authorised owner adds offered lessons on a separate management page; the first complete priced lesson with a corresponding Session makes that same centre public. These rules are enforced in the UI and API, including direct lesson-draft requests.

See [register first, add lessons later](CENTRE_ONBOARDING_REVISION.md) for target routes, permissions, publication/last-lesson rules, historical compatibility and [revised diagrams](CENTRE_ONBOARDING_REVISION.md#diagram-changes). This supersedes the two-page registration wizard and its Next gate below. Keep field errors, partial details drafts, immutable decisions and removal of the redundant top-right reset button.

## Historical pre-3.2 implementation notes

The remainder records the superseded pre-3.2 implementation and historical tests, not current registration behaviour. Use the implementation/verification record linked above for current routes, API and test coverage.

The current form uses OneMap address selection and individual year → subject → Group/Individual hourly prices, without an exam-pathway selection. See [hourly offerings](HOURLY_OFFERINGS.md) and the [agreed Lab 3 revision](REQUIREMENTS_REVISION.md).

This implements UC-10 (registration), UC-11 (profile maintenance) and UC-16 (administrator review), refining Lab 1 screens 09, 10 and 13. Use SRS 15.1–15.8, 16.1–16.9 and 21.1–21.8 in the revised `lab3/completed-documents-ver-2/` copies. It adds no Google location picker, Google validation, automatic verification or review-text integration.

## Representative flow

1. Open `/app/auth`, register/sign in using Supabase Auth, and choose Tuition Centre during local account onboarding. Public registration cannot grant administrator access.
2. Open `/app/workspace` (My centres), then Register centre. On `/app/workspace/register/details`, enter business identity, contacts and representative authority. Type an address/postal query and select a OneMap result; postal code, coordinates and official region are derived and rechecked without manual coordinate/region fields. Next opens `/app/workspace/register/lessons` to configure year, subject, format, hourly fee, optional comments and lesson times. The overview is outside the form. Save/cancel a temporary lesson editor before changing pages.
3. Next validates centre name, business identifier, contact email/telephone, selected OneMap address/postal code/coordinates/region, representative name and authority evidence before opening offered lessons. Description/opening hours remain optional. Invalid or incomplete details stay on step 1 with adjacent errors; direct lessons URLs and browser-history navigation cannot bypass this gate. Next writes nothing and does not require lessons yet. Save an incomplete but valid private draft at any time; it does not publish a centre or grant a badge/ownership. Remove the redundant top-right Register a new centre reset button; use the existing Register centre tab to access the form.
4. Enter the representative's name and authority evidence, then Submit registration. The frontend saves the profile draft first; the backend records an immutable PENDING application containing the profile and representative evidence. If saving succeeds but submission fails, retry uses the saved centre ID rather than creating another centre.
5. Successful submission opens the separate Registration status tab at `/app/workspace/status`. Its table shows Pending, Approved or Rejected (stored DENIED), submission time, reason and immutable details/history. Pending says Awaiting review; historical missing reasons say No reason provided. New administrator decisions still require a reason. Refresh status to retrieve later decisions. A pending application cannot be submitted again; later draft edits do not change its snapshot.
6. After denial, correct the private draft and submit a new application. Earlier decisions remain in history. After approval, the reviewed profile is public, its active owner may publish contact/offering changes, and the effective approval badge and existing backend messaging rules apply.

Representative authority text is stored with the submission, not with a saved profile-only draft. Before submission, it remains in provider state for the current tab; a reload or logout discards unsent authority text. The UI states this explicitly. Saved private profile drafts persist in PostgreSQL.

An existing **local public listing** can be claimed using Claim this local listing for review on its detail page. Prepare claim creates a private draft linked to that existing centre, not a duplicate. Complete its details and submit for review. Another owner's listing or another editor's draft cannot be taken over. Provider-only listings do not get a new Google claim/picker integration in this feature.

## Administrator flow

Sign in with an existing ACTIVE administrator account and open `/app/workspace` (Registration reviews). The pending queue is paginated in groups of 100. Select an application to read its immutable business/contact/offerings snapshot, representative evidence and decision history.

Check business identity, contact information, authority to manage, duplicate listings and required offering data. Enter a reason and choose Approve registration or Deny registration. Cancel review writes nothing. Requests carry the selected version; stale decisions refresh the queue and close the outdated review rather than pretending success.

Approval, publication, ownership and audit are one backend transaction. Denial publishes nothing from the submitted draft and preserves any previously approved unchanged profile. No real registrations are automatically approved by the frontend or coding assistant.

## Publication and badge rules

- Pending and denied new-centre drafts stay private and do not appear as map markers.
- Existing public provider/curated listings can remain visible without an approval badge.
- Approval publishes the reviewed coordinates and profile; the centre becomes eligible for existing public discovery, subject to the selected five-kilometre area and filters. Refresh Search centres to see updated listings; reviews do not push updates to already loaded map results.
- The badge reads **Approved centre - registration reviewed** and requires a valid approved registration plus a current ACTIVE centre-role managing account. It is not Google verification or a guarantee of tuition quality.
- Edit published profile starts from current published values. Publish contact / offering changes validates a complete profile and rejects business identity, address or location changes. Save those changes as a private draft and submit for a new review; prior publication remains in place until approval.
- The existing messaging backend uses effective approval. This feature does not add the separate UC-12 inbox frontend or administrator account-management frontend.

## State and architecture

`CentreContext` owns the workspace, editor fields, authority text, status/history, review selection, decision reason, loading and failure state. It resets on account/role/status changes; in-flight responses cannot repopulate an unmounted actor's state or continue a save-then-submit sequence after an account switch. Pages consume context directly. Typed props on the reusable field leaf describe the field, not shared actor/workflow state.

The details gate uses the shared centre-details field schemas independently of lesson/session validation. It is recomputed from the current draft/authority state, not a permanent “step complete” flag: editing a previously selected address invalidates derived geography and relocks offered lessons until selection/region lookup succeeds. Existing valid saved addresses need not be looked up again. A pending lookup blocks progression. The gate controls editor navigation, not server authorisation; complete submission validation remains mandatory on the backend.

`CentreWorkspaceBoundary → CentreRegistrationControl / CentreProfileControl → repositories / Database` handles centre operations. `RegistrationReviewBoundary → CentreRegistrationControl.reviewRegistration` handles administrator decisions. Existing server token, role, ownership, active-account, duplicate, version and transaction guards remain authoritative. Frontend validation reuses the pure backend profile schemas; it does not replace server checks.

The workspace read now includes published sessions and derives effective approval using the same registration/owner conditions as public discovery. Its draft join is scoped to the current editor, so published ownership does not expose another editor's private draft.

## Verification

Details-gate cycle, 15 October 2026: required-field progression, absent top-right reset button, direct lessons URLs, browser-history re-entry, pending address resolution and non-saving Next/Back are covered by synthetic UI checks. The run passed 80 frontend tests and 21 targeted backend/schema tests, full TypeScript checks and the production build. SRS/use-case/dialog-map Word/PDF text copies were updated first and rendered; unaffected pages were pixel-compared against the previous verified exports. No database migration or live account/provider/browser acceptance was performed for this cycle.

- Frontend workflow tests exercise incomplete drafts, pre-submit validation, saved-ID recovery, Pending/Denied UI, save-then-submit ordering, account-switch isolation, publication, required decision reasons, approval/denial, cancellation, stale decisions and pagination with synthetic data.
- Backend unit tests and the actual PostgreSQL acceptance suite verify role guards, immutable submissions, review atomicity, publication/session/badge state, duplicate/pending/stale checks and audit rollback. Database fixtures are rolled back; they do not leave real approved centres behind.
- The hourly-offerings and JC-year refinements require the additive migrations documented in [hourly offerings](HOURLY_OFFERINGS.md). Status navigation itself needs no migration or new Google credential. Browser testing with real signed-in centre/admin accounts remains separate from the synthetic frontend tests.
