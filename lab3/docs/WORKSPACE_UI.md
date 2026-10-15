# Centre and administrator workspace UI

Latest approved navigation/import requirements: [revision 3.3](CENTRE_MANAGEMENT_REVISION.md). Its separate lesson page supersedes the add-disclosure rule below. This document's verification records the implemented revision 3.2 UI, not completion of revision 3.3.

Approved UI revision, 15 October 2026. This follows the user's request to refine the administrator review and approved-owner lesson pages without changing approval, publication or role rules.

## Offered lessons

- The overview is read-only except Edit/Delete/Undo. Remove all Add lesson shortcuts from overview cards and level headings.
- Require selection of one populated academic level; do not offer an All levels option. Options come from actual lesson listings, not the whole supported-year enum. With no listings, show an empty state rather than an empty filter. If the last listing for a selected level is deleted, select another populated level or return to the empty state.
- The selected level fills the available workspace width. Flat cards represent subject plus Group/Individual format; at most two rows are shown per page. Responsive pagination keeps every card reachable without clipping or horizontal page scrolling.
- Below the overview, use an Add offered lesson disclosure. The creation form selects academic level, subject and Group/Individual format, then fee/comments and lesson times. Creation selectors offer all supported values; they are not collection filters.
- If a level/subject/format permutation already exists, show an actionable duplicate error and block adding it. Tell the representative to edit the existing listing. Changing the permutation or deleting the conflict clears the error immediately; editing a listing itself is not considered a duplicate.

## Administrator review

Use a compact pending-registration queue beside a selected immutable submission on desktop, stacking on mobile. Show centre identity, version, type, address and representative authority in clearly separated sections. Keep the decision reason and Approve/Reject actions close to the reviewed record; retain mandatory reasons, stale-version recovery, pagination and participant privacy. Do not add approval shortcuts that bypass review, fabricated statistics or new backend powers.

## Feedback and filter policy

After a validation attempt, revalidate the affected form as the user corrects it. Clear resolved inline errors, aggregate validation banners, duplicate warnings and missing-reason messages automatically. Do not hide an unresolved network/permission failure merely because unrelated text changed; clear it on successful recovery or when its actual condition no longer applies.

For all future collection filters, derive options from data actually available in the filter's declared scope, honouring other active filters when applicable. Do not present categories with zero listings. Recover invalid selections after deletion or reload. An optional neutral All option is not a category; the lesson overview specifically requires one populated level. Distinguish filters from creation/edit selectors, whose purpose is to let users enter new supported values.

Shared state stays in context providers. Typed props are limited to reusable leaves. Preserve the established soft blue/Inter visual system, keyboard focus, native selects/disclosures, reduced motion and readable empty/loading/error states. Verify desktop and 320/375/414/768 px widths using synthetic preview fixtures, without creating real registrations.

Use-case IDs, actors, include/extend relationships, persistent schema and the approved centre onboarding flow do not change; no UML structural revision is needed for this UI-only cycle.

## Verification — 15 October 2026

- TypeScript checks and production server/frontend builds pass. All 90 frontend tests pass, including duplicate recovery, live validation, populated-level recovery after deletion, two-row pagination and missing decision reasons.
- Synthetic browser previews checked at 320, 375, 414, 768 and 1440 px. Both workspaces have no horizontal page overflow; lesson cards stay within two rows. Browser duplicate warnings appear for an existing combination and disappear immediately when corrected. No browser warnings/errors were reported in the checked previews.
- Hallmark component review retained the existing blue/Inter system rather than redesigning the application shell. New text-token combinations on the component surfaces have calculated WCAG contrast of at least 5.81:1; accent-button text is 6.39:1. Disabled controls are intentionally subdued. Native selects, keyboard focus and reduced-motion fallbacks remain available.
- Browser previews use labelled synthetic fixtures, not authenticated accounts. No real registration was approved/rejected and no database or schema changes were made in this cycle. Existing automated workflow tests cover permission and publication guards; live-account end-to-end acceptance is separate.
