# Basis-path testing for MatchingControl

Prepared for TDDA Group 5 on 20 November 2026. Original analysis prepared by Codex at Yi-Shinn’s request and updated against the GitHub release. Application source baseline: `e1f21a43c4f46e5002ae8d9e5ca6d090a8c1e4cf`.

Lab 4 §3.2.2 requires basis-path tests of two complex methods. Section 3.2.4 requires executed tests and recorded results. The methods are [`findMatches` and `reapplyRanking`](../../lab3/src/controls/MatchingControl.ts). The executable cases are in [`matching-basis-path.test.ts`](../../lab3/test/matching-basis-path.test.ts).

## Counting convention

Each graph models the selected method from entry to normal return or an explicit domain rejection. A shared exit joins returns and guard throws. Calls and callbacks such as `map` and `every` are treated as separate procedures. The explicit `for...of` in `findMatches` counts as a decision. Each short-circuited guard operand in `reapplyRanking` counts separately. Collaborator exceptions are outside this scope. For a connected graph, cyclomatic complexity is `E − N + 2`, which equals the number of binary decisions plus one here.

## `findMatches`

```mermaid
flowchart TD
 S([Entry]) --> A[Load owned context and catalogue, evaluate centres, generate ID]
 A --> B{Another cache entry?}
 B -- Yes --> C{Expires at or before now?}
 C -- Yes --> D[Delete expired entry]
 D --> B
 C -- No --> B
 B -- No --> E{Cache has at least 1000 entries?}
 E -- Yes --> G[Evict oldest entry]
 G --> H[Store result for ten minutes, rank and return]
 E -- No --> H
 H --> X([Exit])
```

The three decisions are the loop, entry expiry and the capacity guard. **V(G) = 3 + 1 = 11 − 9 + 2 = 4.** The release code has no separate provider-status decision in this method.

All paths use an empty centre catalogue and controlled clock (`1,800,000,000,000 ms`). The path is the final search call after the listed setup.

| Test | Input and setup | Executed path | Expected output | Actual output |
| --- | --- | --- | --- | --- |
| F1-empty | Empty cache | `S A B E H X` | Zero results, nationwide scope, new ID reusable | Zero matches and non-matches, nationwide scope, new ID reusable |
| F2-fresh | One unexpired result | `S A B C B E H X` | Both result IDs reusable | Both IDs reusable |
| F3-expired | One result, clock advances exactly 600,000 ms | `S A B C D B E H X` | Old ID rejected after cleanup even when the clock is rewound, new ID reusable | Old ID rejected with `RESULTS_STALE` after rewind, new ID reusable |
| F4-capacity | Exactly 1,000 fresh entries | `S A B (C B)×1000 E G H X` | Oldest ID evicted, new ID reusable | Oldest ID rejected with `RESULTS_STALE`, new ID reusable |

After the baseline F1, F2 introduces the loop body, F3 introduces the expiry deletion edge, and F4 introduces the eviction edge. F4 uses 1,000 actual iterations so the capacity condition is reached via public calls.

## `reapplyRanking`

```mermaid
flowchart TD
 S([Entry]) --> A[Load owned context and cached result]
 A --> C1{Cached result exists?}
 C1 -- Yes --> C2{Same actor?}
 C2 -- Yes --> C3{Same child?}
 C3 -- Yes --> C4{Expiry strictly after now?}
 C4 -- Yes --> C5{Same eligibility signature?}
 C1 -- No --> G1[Throw RESULTS_STALE, HTTP 409]
 C2 -- No --> G1
 C3 -- No --> G1
 C4 -- No --> G1
 C5 -- No --> G1
 C5 -- Yes --> L[Reload catalogue, sort signatures]
 L --> C6{Same catalogue length?}
 C6 -- Yes --> C7{Every sorted signature equal?}
 C6 -- No --> G2[Throw RESULTS_STALE, HTTP 409]
 C7 -- No --> G2
 C7 -- Yes --> R[Rank cached results and return]
 R --> X([Exit])
 G1 --> X
 G2 --> X
```

Seven decisions give **V(G) = 7 + 1 = 20 − 14 + 2 = 8.** The valid path and the seven distinct rejection edges form the independent set.

Each case starts with one cached match and changes the ranking to `TRAVEL_TIME`. Rejection cases vary the input shown. The test fixture allows lookup to reach method-local guards. All eight executions observed zero calls to re-evaluate centres.

| Test | Input variation | Executed path after `S A` | Expected output | Actual output |
| --- | --- | --- | --- | --- |
| R1-valid | Same actor, child, inputs and catalogue | `C1 C2 C3 C4 C5 L C6 C7 R X` | Same ID and matches, new ranking, one catalogue read and one rank call | Same ID and matches, `TRAVEL_TIME`, one catalogue read and one rank call |
| R2-missing | Unknown result ID | `C1 G1 X` | `RESULTS_STALE` / 409, no read or ranking | `RESULTS_STALE` / 409, zero reads and rank calls |
| R3-actor | Different actor | `C1 C2 G1 X` | `RESULTS_STALE` / 409, no read or ranking | `RESULTS_STALE` / 409, zero reads and rank calls |
| R4-child | Different child | `C1 C2 C3 G1 X` | `RESULTS_STALE` / 409, no read or ranking | `RESULTS_STALE` / 409, zero reads and rank calls |
| R5-expired | Time advances exactly 600,000 ms | `C1 C2 C3 C4 G1 X` | `RESULTS_STALE` / 409, no read or ranking | `RESULTS_STALE` / 409, zero reads and rank calls |
| R6-inputs | Budget changes from 300 to 150 | `C1 C2 C3 C4 C5 G1 X` | `RESULTS_STALE` / 409, no read or ranking | `RESULTS_STALE` / 409, zero reads and rank calls |
| R7-count | Sole catalogue centre removed | `C1 C2 C3 C4 C5 L C6 G2 X` | `RESULTS_STALE` / 409, one read, no ranking | `RESULTS_STALE` / 409, one read and zero rank calls |
| R8-content | Same count, centre fee changes from 200 to 201 | `C1 C2 C3 C4 C5 L C6 C7 G2 X` | `RESULTS_STALE` / 409, one read, no ranking | `RESULTS_STALE` / 409, one read and zero rank calls |

## Execution and verification

**All 12 independent paths passed.** The [coursework test run](coursework-tests.txt) also includes the 13 black-box cases. The [combined run](combined-tests.txt) passed all 77 tests across six matching-related files. [Backend TypeScript](backend-typecheck.txt) passed. [Run metadata](run-metadata.json) records the commands and tested source hashes. All runs used synthetic fixtures without a hosted database or live services.

[`graphs.json`](graphs.json) contains the exact node sequences. [`verify_graphs.py`](verify_graphs.py) verifies graph edges, complexity, edge coverage and linear independence. [The graph check](graph-check.txt) reported ranks 4 and 8. These checks validate the worksheet’s paths. Observable method outputs and call counts provide the execution evidence. The existing `evaluateCandidate` branch tests remain part of the wider suite.
