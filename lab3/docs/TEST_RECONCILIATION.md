# Test reconciliation against Git history — 2 November 2026

Baseline: `17cbefa` on `release/target-merge-branch`. This pass changes test code
and synthetic collaborators only. Application code, migrations, credentials and
hosted databases are unchanged. No assertion is skipped to obtain a passing run.

| Commit evidence                                                                                                                                       | Test reconciliation                                                                                                                                                                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `a5a460f` removes Google Places/ratings and wires Discovery and registration to OneMap; `c129319` begins updating the old tests                       | Remove obsolete PlacesSnapshot/snapshot doubles and third candidate argument. Inject deterministic OneMap maps into Application-based tests so geography/registration never contact a real provider. Keep legacy rating-input normalization coverage; use fee/travel metrics for supported ranking cases. |
| `a5a460f` retains bounded candidate classification after removing provider snapshot fetching; original classification/cache cases come from `34ab5ff` | Measure classification calls/concurrency, input order and once-per-candidate execution instead of calls to the removed snapshot API. Retain the twenty-in-flight bound and cache guards.                                                                                                                  |
| `c4eddb0` introduces OneMap address/region verification for registration                                                                              | Supply the native acceptance suite with its own exact synthetic address/coordinate/postcode response. Do not bypass the address validation or weaken ownership/publication assertions.                                                                                                                    |
| `750d44e` replaces Children/Preferences navigation tabs with child-bar/actions and a post-save preference link                                        | Follow Set Browser Learner's preferences and Manage children in browser tests. Reopen the child form through Add child.                                                                                                                                                                                   |
| `4416600` opens lesson review immediately, selects the active child and requires level-matched tags                                                   | Assert the active child is checked, dismiss through Add another lesson first, retain selection across routes, reopen Review and save, then Save to shortlist. Native acceptance verifies P6→P3 tag rejection has no partial writes before exercising a P3 tag success.                                    |

## User decision: unsaved child drafts reset

On 2 November 2026 the user confirmed that unsaved child-profile drafts need not
survive leaving and reopening the form. This explicitly resolves the behavior
that was not documented in the commit messages.

The browser test now follows Find centres → Manage children → Add child and
asserts an empty form. It then enters a second unsaved name, logs out and back in,
reopens Add child and verifies another empty form. This preserves the privacy
cleanup check rather than merely removing the old assertion. The application
already behaves this way; no production-code change is needed. Saved child
profiles and preference-form state remain unaffected.

## Verification

- Backend tests: **216 passed**.
- Frontend tests: **360 passed** across 22 files.
- Migration history/fixture tests: **3 passed**.
- Compiled-production smoke tests: **3 passed**.
- Prisma validation, backend/frontend/E2E TypeScript checks and both builds pass.
- Browser flows after reconciliation and the approved draft-reset decision: **8 passed**.
- Acceptance scenarios: **32 passed** with a temporary in-memory PGlite adapter
  replacing only Pool construction; the same SQL scenarios/assertions ran. This
  is supplemental evidence, not a native PostgreSQL result. The temporary test
  copy was removed.

Native PostgreSQL fresh/upgrade rehearsal remains for GitHub Actions; no local
Docker or hosted Supabase access was used in this pass.

## GitHub Actions compatibility review — 4 November 2026

The existing workflow still covers checks/build, browser flows, native PostgreSQL
acceptance/upgrades and the aggregate gate. The merged features require no new
workflow job, secret or status-check name. The OneMap test doubles above must be
included in the PR so the native acceptance job stays isolated from real providers.

Removed the obsolete Places adapter from the browser harness and checked its
dependencies against ApplicationDependencies. Restored Prisma to production
dependencies in package.json, matching the existing lockfile and its use during
Render startup. No package version or workflow YAML changed.
