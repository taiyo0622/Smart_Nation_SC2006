# Hourly offerings, academic years and budgets

Current pricing/data contract for UC-03/04/06/07/08/09/11/14. Registration requires no lessons or prices; see [Centre registration](CENTRE_REGISTRATION.md). Approved-owner lesson editing, import and publication are covered in [Centre management](CENTRE_MANAGEMENT.md).

## Lesson and rate model

Use individual year P1–P6, S1–S5 or JC1–JC2 → subject → Group/Individual format. No exam-pathway, inferred exam labels or replacement curriculum streams. The unique offering key is subject/year/format; derive centre academic sets from offerings rather than asking representatives to configure them separately.

Each published offering needs a valid hourly SGD rate and corresponding recurring Session. Session/price linkage uses the same subject/year/format. Empty means unknown, not zero; explicitly entered zero means free tuition. Rates allow two decimal places. Reject duplicates instead of silently replacing them. Historical incomplete private entries may display Fee not set; they cannot bypass publication validation.

Fee comments are optional, shown below the fee and to parents. Placeholder: “For example: Minimum 2 hours per session; 8 hours per month. Materials charged separately.” This is not a saved value, calculated total or enforced commitment.

## Persistence and migrations

`20261014150000_hourly_offerings` adds:

- `tuition_centres.offerings`: validated JSONB subject/level/type/hourly-rate/comments data, replaced atomically with Sessions on publication.
- `sessions.tutoring_type`: GROUP/INDIVIDUAL distinction, including identical times in different formats. Legacy NULL slots are not silently relabelled Group.
- `search_preferences.budget_unit`: old amounts remain MONTHLY; new frontend preferences explicitly use HOURLY.

`20261015013000_jc_academic_years` adds JC1/JC2 to `academic_level` and raises the JSONB limit from 286 to 338 (13 years × 13 subjects × 2 formats). It does not rewrite records, fees, child years or immutable review snapshots. Apply required migrations before starting the updated production backend.

Exam-pathway removal requires no migration. Validation strips obsolete `exam` metadata from legacy working data and omits it on future saves; stored historical snapshots remain unchanged. No exam column exists on Sessions.

Existing `fee_per_month` and historical monthly snapshots remain legacy data. Hourly publication sets the deprecated centre-wide field to NULL without converting amounts. New centre lesson-draft and publication writes reject feePerMonth, including mixed hourly/monthly payloads; publication requires complete subject/year/format hourly offerings. Compatibility parsers and legacy reads remain for historical records only. Incomplete private drafts may omit a rate until publication; they cannot submit a monthly fee. Identity-only approval preserves lessons/Sessions; it does not publish them from a registration snapshot.

## Parent budgets, discovery and matching

New preferences use a whole-SGD hourly cap. Saved monthly budgets retain their original value/unit and a legacy label; parents explicitly select Per hour and enter their intended cap. Never compare hourly and monthly values directly or invent a conversion.

Public listings show From S$…/hour; details show each offering's rate/comments. Legacy monthly amounts remain labelled. Discovery's maximum fee is SGD/hour and considers the requested subject/level combination.

Matching applies time, academic eligibility, region and price to the same lesson. Hourly mode uses that exact subject/year/format rate. Results return `fee`, `feeUnit` and `feeComments`; `monthlyFee` is NULL in hourly mode. Ranking/comparison uses the relevant compatible-unit fee, not another lesson's rate. Retain internal `MONTHLY_FEE` for API/database compatibility, labelled Fee in the UI. Minimum-hours comments do not generate totals.

## Address and UI integration

CentreLocationControl rechecks selected coordinates against OneMap address candidates and derives the official region before the database transaction. Provider failure leaves saved data untouched. This resolves location, not approval. Credential/boundary details live in [OneMap authentication](ONEMAP_AUTH.md) and [Region boundaries](REGION_BOUNDARIES.md).

The soft, friendly workspace retains the established blue/Inter system, compact labelled controls, hourly units, focus/disabled/loading/error states and reduced-motion support. Hallmark was applied component-wise; tokens are in `lab3/tokens.css`, with findings in `lab3/.hallmark/preflight.json`. The dev-only synthetic form preview is not a production route, authenticated workspace or database writer. Current navigation/overview behaviour is defined only in Centre management.

## Verification limits

Backend tests cover derived sets, precision/completeness/duplicates, exact Session linkage, budget-unit separation and authoritative address selection. Rollback-only PostgreSQL fixtures cover persistence. Synthetic frontend tests cover geography invalidation, stale responses, editor validation and fee comments. Current suite totals and remaining real-account/provider/deployment checks are recorded in [Feature audit](FEATURE_AUDIT.md). Prior component contrast/responsive checks do not prove whole-application accessibility or production acceptance.

Hourly-only write verification (26 October 2026): `hourlyPublicationData` rejects monthly/mixed payloads at the HTTP boundary and again in CentreProfileControl; `lessonDraftData` rejects monthly draft keys. CentreContext excludes deprecated monthly fields from new lesson-buffer writes. Tests cover direct-controller and HTTP bypasses before publication writes, complete hourly rates, incomplete private hourly buffers, legacy parser preservation and existing Parent budget-unit compatibility. Full suites pass: 186 backend/342 frontend, combined TypeScript checks and both builds. Hosted/native acceptance was not run; no hosted database/schema/migration/production action. Historical monthly records and snapshots are not rewritten or converted.
