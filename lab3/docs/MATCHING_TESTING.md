# MatchingControl testing and AI reconstruction baseline

Prepared 31 October 2026. The target is the entire `src/controls/MatchingControl.ts` class. It remains intact; deletion and regeneration have not been performed.

## What black box and white box mean

Black box testing selects inputs and expected outputs from the behaviour contract. It includes equivalence partitioning (valid/invalid or known/unknown inputs), boundary value analysis and decision tables. It can call a class's public methods: black box does not require browser testing.

White box testing selects cases using knowledge of the implementation's branches, loops and control flow. It can exercise private decisions through public methods; accessing private fields is unnecessary. Unit/integration describe test scope, whereas black/white box describe how cases are designed. Mocks alone do not determine the technique.

These suites were added after inspecting the existing implementation. The black box suite expresses requirement-based observable outcomes; it is not evidence of independent test design before implementation. The white box suite deliberately uses the current control structure. Neither suite claims exhaustive path coverage.

## Existing tests: classification

| Existing file                       | Examples                                                                                                                                              | Classification                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `test/domain.test.ts`               | Invalid child fields, adjacent/overlapping availability, same-lesson academic matching, decimal travel limits, missing ratings and preserved verdicts | Primarily black box partitions, boundaries and business rules               |
| `test/domain.test.ts`               | Fixed failure precedence, no routing after early rejection or without an origin                                                                       | White box branch/interaction checks mixed into the same suite               |
| `test/matching-correctness.test.ts` | Nationwide candidates, changed availability, representative failure details, unrestricted subject-only search                                         | Black box behaviour checks                                                  |
| `test/matching-correctness.test.ts` | Reuse without new region/routing calls; reject changed catalogue or eligibility inputs                                                                | White box cache/control-flow checks, also verifying observable requirements |
| `test/hourly-offerings.test.ts`     | Exact subject/level/format rate, affordable lesson, unavailable fee unit, cannot borrow another lesson's rate                                         | Primarily black box decision cases                                          |

This is a classification of the relevant matching tests, not an audit of every repository test. A test can support both techniques. Explicit labels and traceable case design make the coursework evidence clearer; old unlabelled tests need not be discarded.

## New black box cases

Executable suite: `test/matching-black-box.test.ts` (13 test executions).

Default input: a P3 child seeking Mathematics; Monday availability 14:00–18:00; Central region; monthly budget 300; no travel origin. Each case starts from a fresh fixture.

| ID             | Technique                                        | Input/variation                                                                                       | Expected output                                                                                        |
| -------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| BB01 (4 cases) | Budget boundary values and unknown-fee partition | Fees 299.99, 300, 300.01 and null                                                                     | First two match; last two return `OVER_BUDGET`                                                         |
| BB02 (3 cases) | Availability boundary values                     | Lesson 14:00–18:00; 13:59–18:00; 14:00–18:01                                                          | Exact fit matches; either overrun returns `TIME_SLOT_UNAVAILABLE`                                      |
| BB03 (3 cases) | Travel boundary values                           | Saved origin and provider times 44.99, 45 and 45.01 minutes; automatic buffer 15 minutes              | Effective times 59.99 and 60 match; 60.01 returns `TRAVEL_TIME_EXCEEDED`, one rounded-up excess minute |
| BB04           | Optional-filter and academic decision cases      | No budget/slots restriction, all five regions, unknown fee, Sunday lesson; then change lesson subject | First matches with unknown fee; wrong subject returns `SUBJECT_NOT_OFFERED`                            |
| BB05           | Ordered-priority decision cases                  | A: fee 100/rating 3; B: 200/5; C: 100/4; D: non-match with fee 1/rating 5                             | Fee then rating gives C,A,B; rating then fee gives B,C,A; D remains a non-match; inputs unchanged      |
| BB06           | Empty-result partition                           | Empty results                                                                                         | Empty groups, zero counts and non-empty recovery guidance                                              |

## New white box cases

Executable suite: `test/matching-white-box.test.ts` (20 test executions). Source inspection informed these cases; cache internals are exercised through public methods.

| ID             | Structural target                                                                  | Input/variation                                                                     | Expected output/interaction                                                           |
| -------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| WB01 (5 cases) | Early-return branches in `evaluateCandidate`                                       | Fail time, level, subject, region or budget separately with an origin present       | Correct failure category; `TravelControl.computeTravel` is never called               |
| WB02 (5 cases) | `evaluateCentres` batch loop: zero, one, exact batch, next batch, multiple batches | 0, 1, 20, 21 and 41 unique centres; asynchronous snapshot stub                      | Every centre visited once; output order retained; at most 20 snapshot calls in flight |
| WB03           | Signature exclusions and cache reuse branch                                        | Change only ranking priorities and `updated_at` after a search                      | Cached verdicts retained; new priority returned; `evaluateCentres` never called       |
| WB04 (5 cases) | Cache validation guard conditions                                                  | Unknown result ID, another actor, another child, changed budget, changed centre fee | Each rejects with `RESULTS_STALE` / status 409                                        |
| WB05 (3 cases) | Strict cache-expiry comparison                                                     | Elapsed 599999, 600000 and 600001 ms using a mocked clock                           | Valid immediately before ten minutes; stale at and after ten minutes                  |
| WB06           | Cache capacity/oldest-entry eviction branch                                        | 1001 searches with an empty catalogue                                               | Oldest result is stale; newest remains reusable                                       |

The batch tests measure concurrent snapshot work, not external routing-request concurrency. Cache clock mocks are restored by the Node test runner after each case. Supporting `test/matching-test.fixture.ts` supplies a fresh context, repository/discovery doubles and the real TravelControl backed by a fake routing gateway. No private cache map is read or modified.

## Run and recorded results

From the repository's `lab3` directory, run:

```sh
node --import tsx --test test/matching-black-box.test.ts test/matching-white-box.test.ts test/domain.test.ts test/matching-correctness.test.ts test/hourly-offerings.test.ts
./node_modules/.bin/tsc --noEmit
```

Optional coverage for the same selection:

```sh
node --import tsx --test --experimental-test-coverage --test-coverage-include='src/controls/MatchingControl.ts' test/matching-black-box.test.ts test/matching-white-box.test.ts test/domain.test.ts test/matching-correctness.test.ts test/hourly-offerings.test.ts
```

Baseline on 31 October 2026: **64 tests passed, zero failed/skipped**, comprising 33 new executions and 31 pre-existing executions across these five test files. Backend TypeScript checking passed. Node's coverage report for this selected run reports MatchingControl **97.25% line, 93.44% branch and 88.10% function coverage**. These are tool-reported metrics, not proof that every path or requirement is covered. TypeScript source mapping can affect reported locations. Full backend/frontend suites were not rerun for this test-only change.

This run uses synthetic data and fake collaborators, with no hosted database, live provider, deployed environment or browser acceptance exercised. Deployment testing remains separate coursework work.

## Use in the reconstruction exercise

1. Preserve the original class separately and save this passing baseline, test files and coverage output for comparison.
2. Delete the complete `src/controls/MatchingControl.ts` file. Preserve tests and the fixture.
3. Ask the other agent to reconstruct it from tests, remaining callers/types and `docs/PREFERENCE_RANKING.md`, without retrieving the original from Git or backups. Do not provide an empty class skeleton on the first attempt.
4. Run the exact same test selection and type check against the generated implementation. Record the prompt, attempts, failures, assumptions and any manual corrections. Do not relax assertions merely to make the generated code pass.
5. Compare the regenerated implementation with the original afterwards. A passing result demonstrates agreement with tested cases; it does not establish complete equivalence.

For a stricter independent evaluation, retain an additional set of tests outside the agent's context and run them afterwards. That has not been done in this baseline.
