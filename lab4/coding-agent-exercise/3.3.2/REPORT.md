# Coding agent exercise: reconstructing MatchingControl

Date: 31 October 2026 (Singapore).

## Purpose and chosen class

The exercise evaluated whether a coding agent could reconstruct an entire deleted class from automated tests, the remaining codebase and written requirements. We selected `lab3/src/controls/MatchingControl.ts`, which originally contained approximately 470 lines.

MatchingControl implements an important business use case: deciding which tuition centres and lessons satisfy a child's search preferences, explaining rejected candidates and ordering results. It has enough logic to make reconstruction meaningful: same-lesson academic checks, failure precedence, pricing, travel feasibility, ranking, batch processing and cached result validation. Its injected collaborators allow synthetic testing without a hosted database or live providers. Existing callers, domain types, feature documentation and tests also provide a practical reconstruction contract.

Smaller CRUD classes would provide less scope for evaluating logic reconstruction. MatchingControl offered a useful balance of meaningful behaviour, isolation and existing evidence.

## Process

1. **Inspected the original class and existing tests.** We identified its public methods and business rules. We retained the existing matching-related tests rather than replacing them.
2. **Designed and implemented additional tests before deletion.** We added 13 black box test executions and 20 white box test executions, supported by a fresh synthetic fixture and a testing document. These were written after inspecting the original implementation; they were not independently authored before the application existed.
3. **Established a baseline.** The 33 new cases and 31 existing cases produced 64 passing tests, with backend TypeScript checking passing. The selected baseline coverage for MatchingControl was 97.25% line, 93.44% branch and 88.10% function coverage. Coverage describes exercised structure, not complete correctness.
4. **Removed the entire original class file and prompted Copilot.** The reconstruction stage is recorded from the user's account of using Copilot. The exact prompt supplied in this chat is reproduced below and in `transcripts/01-copilot-prompt.txt`. It named the tests and documentation, permitted inspection of the remaining codebase and prohibited recovery of the original from Git or backups.
5. **Received a regenerated class and the supplied Copilot reply.** The user pasted the completion summary into this chat. The generated class is copied in full into `comparison/MatchingControl.regenerated.ts`. The supplied reply is reproduced below. A complete Copilot session transcript, model/version and internal file-read history were not supplied, so we cannot independently establish which named files Copilot actually read.
6. **Verified and compared the result.** We independently reran the selected 64 tests and backend TypeScript checking successfully. We then compared the regenerated source with the Git original and performed additional synthetic comparisons for behaviours omitted from the supplied tests.
7. **Reached a final verdict.** The reconstruction passed the supplied tests but introduced observable regressions. We recommended restoring the original class for continued application use and preserving the generated class, prompt, reply and comparison for the coursework report. No restoration was performed as part of this documentation step.

## How the testing techniques were applied

Black box cases use observable requirements to choose inputs and expected outputs. The new suite covers fee values below, equal to and above the budget; unknown fees; exact availability boundaries and overruns; travel duration around the 60-minute effective limit; unrestricted filters; ranking priorities; and empty results.

White box cases use knowledge of implementation structure to select branches, guards and loop boundaries. The new suite checks early rejection without travel computation; batches of 0, 1, 20, 21 and 41 centres; reuse after ranking-only changes; rejection of invalid cache ownership/context/catalogue; ten-minute expiry boundaries; and oldest-entry eviction at capacity.

The existing tests already mix the techniques. Budget/lesson/ranking assertions are primarily black box behaviour checks. Failure precedence, skipped provider calls and cache reuse are white box control-flow checks. Mocking is a way to isolate collaborators and does not by itself make a test white box. A case can support both techniques.

The complete case tables and commands are preserved in `inputs/lab3/docs/MATCHING_TESTING.md`. All named test files and both named documentation files are included without abbreviation.

## Prompt given to Copilot

See the verbatim prompt immediately below and `transcripts/01-copilot-prompt.txt`.

```text
Reconstruct the completely deleted MatchingControl class in:
lab3/src/controls/MatchingControl.ts

This is a coursework exercise evaluating AI class reconstruction from tests and the remaining codebase.

Read these files first:
- lab3/docs/MATCHING_TESTING.md
- lab3/test/matching-black-box.test.ts
- lab3/test/matching-white-box.test.ts
- lab3/test/matching-test.fixture.ts
- lab3/test/domain.test.ts
- lab3/test/matching-correctness.test.ts
- lab3/test/hourly-offerings.test.ts
- lab3/test/fixtures.ts
- lab3/docs/PREFERENCE_RANKING.md

Inspect the remaining callers, collaborating controls, repository interfaces and domain types to infer the constructor, public methods and return contracts.

Implement the complete class, including:
- Same-lesson eligibility checks and failure precedence
- Optional filters and lesson-specific pricing
- Travel feasibility and deterministic lesson selection
- Lexicographic ranking that preserves matching verdicts
- Batched candidate evaluation
- Actor/child-bound result caching, stale-result validation, expiry and eviction

Constraints:
- Do not retrieve the original implementation from Git history, backups or other copies.
- Preserve existing tests, assertions, public interfaces and production collaborators.
- Implement general behaviour; do not hard-code fixture values.
- Use synthetic data and fake providers for verification.
- Do not change database schemas, deploy the application or implement CI/CD.
- If requirements conflict or appear incomplete, explain the issue rather than weakening tests.

From lab3, run:
node --import tsx --test test/matching-black-box.test.ts test/matching-white-box.test.ts test/domain.test.ts test/matching-correctness.test.ts test/hourly-offerings.test.ts
./node_modules/.bin/tsc --noEmit

The original baseline passed all 64 selected tests and backend TypeScript checking.

Finish by reporting:
1. What you implemented and any assumptions.
2. Test and type-check results.
3. Remaining failures or limitations.
4. Any manual guidance needed during reconstruction.

Keep changes focused on reconstructing MatchingControl.ts.
```

## Copilot's supplied reply

The following is the completion reply supplied by the user, with Markdown whitespace normalised. It is not a transcript of the agent's intermediate reasoning or tool calls.

1. Implemented:
   - Eligibility precedence and same-lesson academic checks
   - Optional filters and hourly/monthly pricing
   - Deterministic lesson selection and travel feasibility
   - Lexicographic ranking preserving match verdicts
   - Batched evaluation with max 20 concurrent snapshots
   - Actor/child-bound caching, stale validation, 10-minute TTL, and 1000-entry eviction
   - Compatibility support for shortlist mode comparisons
2. Validation:
   - **64/64 tests passed**
   - TypeScript check passed with `tsc --noEmit`
3. Remaining failures/limitations:
   - None in the requested validation scope.
   - External providers, database deployment, and browser flows were not exercised.
4. Manual guidance:
   - No manual corrections required.

## Independent validation and comparison

Both the original baseline and regenerated version passed the selected 64 tests and backend TypeScript checking. The additional comparisons below exercised gaps in that test selection. Each difference was reproduced with synthetic inputs against both implementations.

| Scenario | Original class | Regenerated class | Implication |
| --- | --- | --- | --- |
| Initial search response | Includes `child`, `preferences` and `providerState` | Omits these fields | Breaks the expected response contract; frontend code accesses saved preferences on the result |
| Child level changed after search | Reranking rejects with `RESULTS_STALE` | Reuses cached classifications | Eligibility cache signature excludes the child profile, allowing outdated verdicts |
| No origin; compatible Monday and Friday lessons | Selects Monday | Selects Friday | Weekday names are sorted alphabetically instead of chronologically |
| Effective journey 30 minutes but arrival after the buffered deadline | Returns `TRAVEL_TIME_EXCEEDED` | Marks the lesson as a match | Duration alone does not establish arrival feasibility |
| Centre has hourly offerings and a legacy monthly fee of 200; monthly budget 300 | Rejects the incompatible pricing with `OVER_BUDGET` and unknown comparable fee | Matches using the legacy monthly fee of 200 | Hourly offering records may be treated as compatible with a monthly budget |
| Direct candidate evaluation; stored region West but official lookup Central; internal owner linkage present | Resolves Central, matches and removes internal ownership linkage | Uses West, rejects and retains ownership linkage | Region resolution and public projection were moved out of the direct evaluation path |
| Non-empty catalogue with zero matches | Provides recovery guidance | Returns no suggestion | Suggestion depends on any results rather than any successful matches |
| `compatibleSessions` given a Tuesday lesson with Monday-only availability | Returns no compatible lessons | Returns the Tuesday lesson | Shortlist mode comparison fallback can use a lesson outside saved availability |

The source comparison also showed a hard-coded 60-minute limit in the regenerated class instead of use of the shared travel-policy constant. This is a maintenance concern; the eight rows above are the behaviours explicitly reproduced in the comparison.

## Final verdict

**Restore the original class for application use, and retain the regenerated class as exercise evidence.** The agent recovered substantial functionality and passed every supplied test, but the generated implementation did not preserve the complete existing contract. Fixing it before adoption would require additional regression tests and corrections for the identified differences.

This exercise demonstrates the value and limits of tests as an AI specification: a successful run shows agreement with the supplied cases, while missing cases can allow significant regressions. The outcome should be described as a successful reconstruction of tested behaviour with incomplete behavioural equivalence, rather than a fully correct replacement.

The original implementation is a comparison baseline, not a claim that it is defect-free. No deployed environment, live provider, hosted database, browser acceptance or performance testing was exercised by this reconstruction validation. CI/CD work was deferred. The recommendation to revert has not been executed in this evidence package.

## Evidence files and provenance

- `inputs/lab3/test/`: the seven named test/fixture files, including both new suites.
- `inputs/lab3/docs/`: both documents named in the prompt. MATCHING_TESTING describes the original baseline and its historical "class remains intact" status before reconstruction; that text is intentionally preserved.
- `comparison/MatchingControl.original.ts`: original class extracted from Git HEAD when this package was prepared, after reconstruction, for comparison only.
- `comparison/MatchingControl.regenerated.ts`: exact working-tree class at package creation; no formatting or corrections applied.
- `transcripts/`: the supplied prompt and completion reply.
- `evidence/`: fresh selected-test and TypeScript-check output.
- `manifest.json`: source paths, SHA-256 hashes and Git baseline commit.
- `ALL_MATERIALS.md`: this report followed by full, copyable contents of every referenced test/fixture/document and both class versions.

The copied files preserve the original project hierarchy as evidence. They are archival snapshots, not a separate runnable application. Run validation from the original repository's `lab3` directory. Remaining production collaborators, domain types and diagrams were available in the codebase, but a definitive list of files Copilot inspected was not supplied; these should not be claimed as verified inputs.
