# Basis-path testing: MatchingControl

Prepared 11 November 2026. Authoring: Codex, at Yi-Shinn's request; team review remains appropriate before submission.

## Requirement and selected methods

Lab 4 section 3.2.2 asks for basis-path tests of two methods implementing complex application logic; section 3.2.4 requires execution and documented results. Selected methods in `lab3/src/controls/MatchingControl.ts`:

- `findMatches`: orchestrates matching and creates an owner-bound cache; removes expired entries, enforces capacity and reports provider availability.
- `reapplyRanking`: rejects missing, foreign, expired or changed results before reusing cached classifications.

These are the selected two methods, rather than `evaluateCandidate`. Existing WB01 tests of `evaluateCandidate` remain branch evidence, not a claim of basis-path coverage for that larger method.

## Counting convention and scope

This is a procedure-level, normal-completion CFG with explicit domain rejection exits. Sequential statements are grouped into basic blocks. Calls to other methods/library functions are opaque; their implementations are not inlined. Await has one normal continuation; arbitrary collaborator exceptions are outside this model. `requireCondition` is modelled as a guard that throws on false. Each short-circuited condition in its `&&` chains is a separate decision, including cache existence. A common exit X merges returns and specified guard throws.

Inline callbacks are separate function scopes, not silently included in the containing method's complexity. Thus `some`, `find`, `map`, `sort` and `every` library iteration algorithms are not counted as source loops in these two methods. The explicit cache `for...of` IS counted. The `some` callback's `place_id && ...` has a separate short-circuit decision; F5/F6/F7 exercise its meaningful outcomes. Equality callbacks in `find` and `every` have no explicit branch statements; their true/false values feed their callers. The optional lookup in the provider callback cannot normally miss: real `evaluateCentres` returns one result per centre. This worksheet does not claim exhaustive JavaScript expression-level, callee, exception, or application-wide coverage.

## Method 1: findMatches

```mermaid
flowchart TD
 S([Entry]) --> A[Load owned context, centres; evaluate; generate ID]
 A --> B{Another existing cache entry?}
 B -- Yes --> C{Entry expires at or before now?}
 C -- Yes --> D[Delete expired entry]
 D --> B
 C -- No --> B
 B -- No --> E{Cache size at least 1000?}
 E -- Yes --> G[Delete oldest entry]
 G --> H[Store new result set with ten-minute expiry]
 E -- No --> H
 H --> I{Any linked provider has no snapshot?}
 I -- Yes --> J[Provider state UNAVAILABLE; rank and return]
 I -- No --> K[Provider state AVAILABLE; rank and return]
 J --> X([Exit])
 K --> X
```

Four binary decisions: B loop, C expiry, E capacity, I provider-state ternary. **V(G) = decisions + 1 = 5**. Independently, **E - N + 2 = 15 - 12 + 2 = 5**.

Common input: real matching class with fixture collaborators and controlled clock `1,800,000,000,000 ms`; no database/network. Unless specified, the centre catalogue is empty so ranking returns zero counts. Setup calls populate the real cache through public `findMatches`; the path refers to the final measured call.

| Test | Input/setup | Executed path | Expected and actual result |
|---|---|---|---|
| F1-empty | Empty cache, empty catalogue | S A B E H I K X | AVAILABLE, zero results; newly created result can be reranked. PASS |
| F2-fresh | One prior unexpired cache entry | S A B C B E H I K X | Prior and new result IDs both remain reusable. PASS |
| F3-expired | One prior entry, advance clock exactly 600,000 ms | S A B C D B E H I K X | Old entry deleted; new reusable. After rewinding clock, old ID STILL rejected, distinguishing physical cleanup from mere expiry rejection. PASS |
| F4-capacity | Populate 1,000 entries at the same clock instant | S A B (C B)×1000 E G H I K X | Oldest ID rejected, new ID reusable. All prior entries fresh; eviction cannot be explained by expiry. PASS |
| F5-provider | Empty cache; one matching centre with provider ID, snapshot null | S A B E H I J X | UNAVAILABLE, one match, newly created ID reusable. PASS |

Independence: after F1, F2 introduces B→C/C→B, F3 introduces C→D, F4 introduces E→G, and F5 introduces I→J. Each adds an unused edge. Their directed edge-count vectors have rank 5, matching V(G). The feasible 1,000-iteration capacity path is used because a one-iteration capacity path is impossible from an empty or one-entry cache without private-state manipulation.

Provider callback supplement: F6 uses a nonempty catalogue with no provider ID (short-circuit false → AVAILABLE); F7 uses a provider ID with a real-shaped test snapshot (right operand false → AVAILABLE); F5 supplies provider ID with null snapshot (right operand true → UNAVAILABLE). These two extra tests are not counted as extra independent paths in the containing method's five-path basis.

## Method 2: reapplyRanking

```mermaid
flowchart TD
 S([Entry]) --> A[Load owned context and cached result]
 A --> C1{Cached result exists?}
 C1 -- Yes --> C2{Same actor?}
 C2 -- Yes --> C3{Same child?}
 C3 -- Yes --> C4{Expiry strictly after now?}
 C4 -- Yes --> C5{Same eligibility signature?}
 C1 -- No --> G1[Throw RESULTS_STALE, 409]
 C2 -- No --> G1
 C3 -- No --> G1
 C4 -- No --> G1
 C5 -- No --> G1
 C5 -- Yes --> L[Reload catalogue; sort expected signatures]
 L --> C6{Same catalogue length?}
 C6 -- Yes --> C7{Every sorted signature equal?}
 C6 -- No --> G2[Throw RESULTS_STALE, 409]
 C7 -- No --> G2
 C7 -- Yes --> R[Rank cached results and return]
 R --> X([Exit])
 G1 --> X
 G2 --> X
```

Seven binary decisions: C1–C5, C6, C7. **V(G) = 7 + 1 = 8**. Independently, **E - N + 2 = 20 - 14 + 2 = 8**. No explicit loop appears in this method; library iteration inside `every` and signature helpers is outside the selected procedure CFG.

Common setup: create one cached result through real `findMatches`; change only ranking to TRAVEL_TIME (permitted). Each case changes exactly the indicated guard input; all earlier guard conditions are true. Fixture context lookup is deliberately permissive so method-local owner/child guards can be exercised even though production preference lookup may reject an unauthorised request earlier.

| Test | Input variation | Executed path after S A | Expected and actual result |
|---|---|---|---|
| R1-valid | All guard inputs valid | C1 C2 C3 C4 C5 L C6 C7 R X | Same ID/classifications; updated ranking; one catalogue read and one rank call. PASS |
| R2-missing | Unknown result ID | C1 G1 X | RESULTS_STALE/409; no catalogue read or rank. PASS |
| R3-actor | Different actor ID | C1 C2 G1 X | RESULTS_STALE/409; no catalogue read or rank. PASS |
| R4-child | Different child ID | C1 C2 C3 G1 X | RESULTS_STALE/409; no catalogue read or rank. PASS |
| R5-expired | Clock exactly 600,000 ms later | C1 C2 C3 C4 G1 X | RESULTS_STALE/409; no catalogue read or rank. PASS |
| R6-inputs | Budget changed from 300 to 150 | C1 C2 C3 C4 C5 G1 X | RESULTS_STALE/409; no catalogue read or rank. PASS |
| R7-count | Remove the sole catalogue centre | C1 C2 C3 C4 C5 L C6 G2 X | RESULTS_STALE/409; one catalogue read, no rank. PASS |
| R8-content | Same count; change centre fee from 200 to 201 | C1 C2 C3 C4 C5 L C6 C7 G2 X | RESULTS_STALE/409; one catalogue read, no rank. PASS |

All eight cases assert that `evaluateCentres` is never called during reranking. With R1 as baseline, R2–R8 each introduce a different false edge. Their edge-count vectors have rank 8, matching V(G).

## Execution evidence and practical limits

`lab3/test/matching-basis-path.test.ts` executes 15 cases: 5 findMatches basis paths, 2 callback supplements, and 8 reapplyRanking basis paths. The public fixture exposes its repository collaborator for call-count assertions; production code is unchanged. Private cache state is not inspected or mutated. Tests infer paths from controlled inputs, fixed source and observable call/results, rather than adding tracing code to production.

See `run-metadata.json`, `basis-tests.txt`, `combined-tests.txt`, `backend-typecheck.txt` and `graph-check.txt` for actual commands, dates, source hashes, counts and exit codes. `graphs.json` contains full node sequences including the 1,000 loop iterations; `verify_graphs.py` validates path edges, graph formulas, edge coverage and exact rational matrix rank. This graph checker validates the mathematical worksheet, not dynamic code coverage.

The preserved five-file suite remains 64 tests. Adding the separate 15-case basis file makes the combined selection 79, not 64. Do not relabel all 35 explicit white box executions as basis paths: the new file contains 13 method-level basis paths plus 2 callback supplements, alongside the original 20 branch/guard/loop tests.

This completes the documented two-method analysis under the stated procedure-level convention. It does not establish basis-path coverage of evaluateCandidate or live-service/browser/deployment correctness. No earlier dated test evidence has been rewritten.
