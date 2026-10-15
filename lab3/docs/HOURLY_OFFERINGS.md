# Address-driven registration and hourly offerings

## Revision 3.2 sequencing change

The [approved register-first flow](CENTRE_ONBOARDING_REVISION.md) supersedes the registration sequencing below: details-only registration → administrator approval → separate offered-lesson management. No lessons/prices/timetable are required for new submissions or identity review. First valid lesson publication, not approval alone, makes a new empty centre public. Year/subject/format, hourly fees, comments and Session validation remain unchanged.

The earlier two-screen registration and snapshot-publication descriptions below are historical implementation notes, now superseded by the implemented revision 3.2 flow. Old full-profile snapshots/migrations remain history and are not rewritten.

## User-requested refinement — 14 October 2026

This refinement supersedes the original centre-wide monthly-fee input and manual coordinate/region fields in the historical Lab 1/2 baseline. The [Lab 3 document copies](../completed-documents-ver-2/README.md) now incorporate the [agreed revision](REQUIREMENTS_REVISION.md); originals in `lab2/` remain unchanged. Administrator review, immutable submissions, ownership, private drafts and effective approval remain unchanged.

## Centre form

Type an address or six-digit postal code and select a OneMap result. Search is debounced; the application does not assume the first result is correct. The address, postal code, coordinates and official 2019 planning region are filled automatically, with no editable coordinate/region fields. Editing the query clears previous geography; late responses cannot overwrite a newer query. Lookup failures retain inputs and offer retry.

Registration uses two screens: **Centre details** (identity, OneMap address, contact and representative authority), then **Offered lessons**. Next/Back make no database writes; both screens share a context-backed draft. Private draft saving is available on either screen; final submission/publication is on the offerings screen. Save/cancel the temporary offering editor before navigating or submitting.

The **Offered lessons overview** stays outside the form on the second page. It mirrors **individual school year → subjects → Group/Individual formats**, rather than starting with subject. Supported years are P1–P6, S1–S5 and JC1–JC2. The 15 October revision removes the exam-pathway layer entirely; years do not imply PSLE/O-level/A-level labels or secondary-school streams. No replacement curriculum groupings are introduced.

Select Academic level, then Subject. Subject selection is immediately available; changing the year clears the subject choice. Add subject opens a temporary fee/timetable editor; Save lesson commits it to the shared draft. Cancel/Escape discards it. Duplicate subject/year/format additions are disabled; editing an existing lesson remains possible. Delete removes only that year’s subject or format and its linked lessons. Undo restores missing keys without overwriting subsequent edits.

The backend derives academic sets from offerings. Full submission requires valid priced offerings and corresponding lessons. Empty rates are unknown, not zero; zero explicitly entered means free tuition. Fees allow two decimal places. The card editor requires a valid price and complete times for any added lesson; a private draft can still hold legacy/incomplete entries that are labelled Fee not set. Duplicate subject/level/format cards are rejected rather than silently replaced. Editing an existing card keeps its subject/level/format keys fixed; add another card to change the combination.

Fee comments are optional and appear directly below each fee. The faded example reads: “For example: Minimum 2 hours per session; 8 hours per month. Materials charged separately.” It is not a saved value or an enforced rule. Notes are shown to parents, not parsed into invented monthly costs or minimum commitments. Representative authority is still saved with the immutable submission rather than the profile-only draft.

## Workspace navigation and registration status

Tabs sit immediately below the compact workspace heading, near the top of the viewport. They navigate to real routes:

- `/app/workspace/register/details`: centre details and representative authority.
- `/app/workspace/register/lessons`: offered lessons.
- `/app/workspace/status`: read-only registration status table and saved-draft edit actions.

`/app/workspace` remains an entry point. The frontend router uses basename `/app`; the backend API `/api/workspace` is unchanged. Next/Back and tab changes make no database writes. Shared context retains the draft. Finish/cancel a temporary lesson editor before navigating. A successful submission goes to the status table; validation/network failures stay on the lesson page and retain input. Browser URLs and tab keyboard navigation support revisiting screens.

Each table row is a submitted registration version: Pending, Approved or Rejected (display label for stored `DENIED`). It includes submitted date, decision reason and an action to inspect the immutable snapshot/history. Missing decision reasons display “No reason provided”; Pending displays “Awaiting review”. Filtering is URL-backed and read-only. Existing administrator reason requirements and approval/security rules are unchanged.

## Backend and persistence

`CentreLocationControl` rechecks a selected coordinate against OneMap address candidates and overrides the submitted region with the official provider lookup. External calls happen before the draft transaction; failure leaves saved data untouched. Geographic lookup does not verify representative authority or grant approval.

Migration `20261014150000_hourly_offerings` adds:

- `tuition_centres.offerings`: a validated JSONB collection of subject, level, tutoring type, hourly rate and fee comments. Publication replaces it atomically with the reviewed profile and lessons; review snapshots preserve the submitted version.
- `sessions.tutoring_type`: distinguishes GROUP/INDIVIDUAL slots, including identical times for different formats. Existing NULL/legacy slots are not silently relabelled Group.
- `search_preferences.budget_unit`: existing amounts stay MONTHLY; new frontend preferences use HOURLY.

Migration `20261015013000_jc_academic_years` adds JC1/JC2 to `academic_level` and raises the JSONB offering limit from 286 to 338 (13 years × 13 existing subjects × 2 formats). It does not rewrite records, fees, child years or historical review snapshots. The later exam-pathway removal needs no migration: obsolete `exam` metadata is ignored/stripped when validating old lesson JSON, while future saves omit it. Historical submissions remain unchanged in storage and can still be reviewed. Session/price linkage and uniqueness retain the existing subject/year/format key; no exam column exists on sessions.

Existing `fee_per_month` values and historical monthly snapshots remain legacy data. Publishing hourly offerings sets that deprecated centre-wide field to NULL. The backend still understands old monthly snapshots/API inputs for compatibility, but the new registration frontend requires hourly offerings. No centre record or numerical amount is silently deleted/converted.

## Parent budgets, discovery and matching

New parent preferences use a whole-SGD hourly cap. Saved monthly budgets retain their original value/unit and display a legacy label. Parents must select Per hour and enter the intended hourly cap to match new offerings. Hourly and monthly amounts are never compared directly.

Public listings show **From S$…/hour** and details show each offering's rate/comments. Old monthly amounts are labelled legacy. The maximum-fee discovery filter uses SGD/hour and only considers the requested subject/level combination.

Matching filters the same lesson through time, academic eligibility, region and price. Hourly mode uses that lesson's exact subject/level/format rate before computing travel. Results return the chosen `fee`, `feeUnit` and `feeComments`; ranking/comparison uses the relevant fee. `monthlyFee` remains NULL in hourly-mode results. The legacy `MONTHLY_FEE` ranking identifier is retained for API/database compatibility but labelled **Fee** in the UI. Minimum-hours notes do not generate estimated totals.

## Hallmark scope and verification

The user confirmed tuition-centre representatives and individual academic years, then changed the tone to soft and friendly on 15 October 2026. Hallmark was applied as a **component-scoped** form refinement: the existing application font/palette and global navigation are preserved. The workspace uses rounded surfaces, a compact two-tab header, year-led panels and gentler wording. The form uses progressive disclosure, visible labels, explicit hourly units, inline feedback, native controls, focus/disabled/loading/success states and reduced-motion support. Tokens are in `lab3/tokens.css`; pre-flight findings are in `lab3/.hallmark/preflight.json`.

The dev-only `/app/dev-preview/centre-form.html` demonstrates eight states with clearly labelled synthetic fixtures. It does not authenticate, contact the backend, save a centre or grant approval. It is not a production route/build entry. Responsive checks cover 320, 375, 414 and 768 px without overflowing controls. Token contrast checks exceed WCAG 4.5:1 for text and 3:1 for borders/focus.

Backend tests cover derived sets, rate precision/completeness/duplicates, exact session-price linkage, budget-unit separation, price availability and authoritative address lookup. Frontend tests cover stale-result rejection, clearing geography, nested format editing and fee placeholders. PostgreSQL acceptance verifies persistence with rollback-only synthetic fixtures. Use `make dev` locally; production must apply the migration before starting the new backend.

Status/navigation changes are frontend-only; JC-year support uses the additive migration described above.
