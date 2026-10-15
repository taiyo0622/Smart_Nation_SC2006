# Preference and ranking cycle T01

Agreed 15 October 2026: keep UC-06.AC.2/3, UC-14, dialog transition T19 and SRS 19.5–19.8 unchanged; correct the frontend to meet them. This cycle does not include T02's results redesign, Shortlist or provider changes.

## State and save contract

PreferenceContext owns the selected child's draft, last saved preference snapshot, current classified result set/ID, matching request/error and stale state across Preferences/Results navigation. Private state resets on account, role or selected-child context changes. Token renewal alone preserves it. Pages consume context; no shared workflow state is passed through props.

New drafts use Fee without an origin. Until priorities are explicitly chosen, selecting an origin uses Travel time → Fee. Existing saved priorities are treated as explicit and preserved. Removing the origin removes Travel time and falls back to Fee if nothing remains. Origin removal edits the draft; it is persisted only on Save, alongside any other draft changes, using the validated aggregate endpoint. No schema/migration change is needed.

Save compares the draft against the saved snapshot. With only priorities changed, PATCH the priorities endpoint; if a current result set exists for the same search area, POST its resultSetId to matches/rank. Merge the returned order into the existing result context. Do not issue a fresh matching or routing request as part of this operation. With eligibility inputs changed, PUT the aggregate, invalidate classifications and run fresh matching when Results is displayed. Unchanged saves need not write.

First-time matching or a changed discovery point requires fresh matching. Returning to Results with a usable current set reuses it rather than fetching on every mount. Unsaved preference edits do not alter results based on saved preferences. Selected-child/profile changes invalidate old classifications.

## Stale and failure recovery

The server remains authoritative for ownership, changed eligibility/offerings and its ten-minute bounded result cache. RESULTS_STALE after ranking keeps the successful priority save, marks old classifications unusable and offers an explicit Find matches again action. Do not silently rematch during a priority-only operation or present the old order as current. Other ranking failures offer an explicit retry-ranking action; retrying does not repeat the successful preference mutation. Failed preference saves retain the draft. Late responses from a superseded child/account/search/request must not replace current state.

The frontend also expires its cached set ten minutes after the original matching request starts; reordering/navigation does not extend that deadline. Expiry while viewing Results or returning to it offers the same explicit recovery. A failed initial preference load offers Retry loading preferences before attempting matching.

## Acceptance evidence required

- New defaults and origin-dependent defaults; explicit/saved choices survive origin selection; origin removal cannot leave an empty list.
- Priority-only save uses PATCH/rank, not PUT/fresh matching; candidate verdicts/reasons and result context survive reordering and route remount.
- Changed budget/subject/slots/region/origin/primary mode invalidates results; fresh matching occurs on the Results flow. Saved ranking without an existing result set is allowed; the first search classifies normally.
- Stale cache, successful save with ranking failure, explicit recovery, search-point changes, child/account switches, logout and late responses are tested. Refresh preserves state.

Automated fake-provider evidence is not live Supabase/OneMap acceptance. Record actual checks in the audit when closing this cycle.

## Cycle evidence

Implemented 15 October 2026 in PreferenceContext, PreferencesPage and ResultsPage. Sixteen new synthetic-API regression tests cover defaults, explicit/saved choices, draft origin removal, cached ranking/navigation, stale/expired results, save/rank/load failures, eligibility changes, late save/rank/search responses and account/child/search-area changes. Existing SDK token-refresh tests also remain green. No database migration, role mutation or external-provider configuration changed. See the [audit follow-up](FEATURE_AUDIT.md#t01-implementation-follow-up) for commands/results and remaining verification limits.
