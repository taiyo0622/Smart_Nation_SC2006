# Preferences and ranking

Current contract for UC-06.AC.2/3, UC-07/07a/07b/14, dialog transition T19 and SRS 7.7–7.9, 7.13–7.15, 7.17 and 19.5–19.8. Preferences, nationwide matching presentation and the reviewed correctness/recovery fixes were accepted by Shawn on 16 October 2026. This cycle is closed with the verification limits below. Shortlist is accepted under its [own contract](SHORTLIST.md); the complete travel journey remains a separate future feature.

## Travel scope boundary

The accepted scope includes optional origin entry, the explicit device-origin action, saved travel settings, and honest display of travel outcomes supplied by existing backend code. These are supporting parts of preferences/matching. The complete travel feature is not implemented or accepted: transport-comparison UI, action entry points, primary-mode confirmation/recomputation UX, provider capability decisions and real-service journey acceptance remain T05/R01. Existing TravelControl/API/Google adapter code and synthetic tests do not establish a working end-to-end travel feature. CAR/WALKING arrival timing is unsupported; BUS/PUBLIC_TRANSPORT still need real-provider verification. Review and document that separate feature before implementing it.

## Candidate scope and optional origin

Personalised matching evaluates every published persisted centre across Singapore, including stored provider references. It uses no browser/device location, public map point, radius or public filters to choose candidates. Preferred regions, availability, subject, level and compatible-unit budget determine verdicts. The optional saved origin affects only travel feasibility and travel ranking. Results explicitly identify the Singapore-wide published catalogue; there is no discovery 50-candidate cap or hidden truncation. Transient nearby Places listings remain in public discovery; matching may retrieve ratings for persisted provider references but does not perform location-biased Places search.

The matching endpoint needs no geographic query. Previously accepted search-area fields remain validated for backwards compatibility but never affect matching, including origin-removal and confirmed-primary-mode operations. PreferenceContext no longer consumes DiscoveryContext. This approved refinement replaces UC-07’s older “current search area” wording; public UC-03 behaviour is unchanged. The SRS/UC/dialog exports now reflect this scoped Parent contract; broader D01 runtime/centre-navigation reconciliation remains open.

The origin controls expose a labelled **Clear origin** button beside the address input whenever an origin or lookup text exists. Clearing cancels obsolete lookups/device callbacks, removes the selected origin and Travel time priority from the draft, and empties the lookup text. Save applies the change; Cancel restores the saved origin. Explain beside these controls that a saved origin activates travel filtering independently of ranking priorities, and that clearing then saving disables both travel checks and travel-time ranking. This is a discoverability correction, not a change to matching eligibility rules.

Origin is unset unless explicitly selected. Address lookup requires candidate selection. “Use current location as origin” requests device permission only on click, fills an exact Singapore coordinate origin in the draft with a clear coordinate label, and persists it only on Save. No reverse-geocoding or implicit map relocation is required. Permission denial, timeout, out-of-Singapore results, removal, account/child changes and late callbacks preserve the current valid origin or clear superseded work safely. Changing origin text clears obsolete suggestions without changing the selected origin until a new candidate is selected.

## Preference editing and recovery

Both save buttons use the same validated form submission; Save & find navigates only after a successful save. Display adjacent accessible errors for preference fields and aggregate constraints, retain the draft after failure and dynamically remove resolved validation errors. Preserve structured API field errors with a general-error fallback. Cancel restores the saved draft (or suggested defaults for a new aggregate) and returns to the previous screen. Address query/candidates reset with discard.

Results reached with unsaved edits clearly warn that displayed results use saved preferences and link back to review/save; do not silently save or classify the draft. A successful availability save invalidates prior classifications: Tuesday-only saved slots must reject Monday-only lessons. Keep request-generation and identity guards across saves and retries. Expose an explicit refresh of saved-preference results when no unsaved edits exist.

Cache validation compares the same stable public centre projection before/after ranking, excluding transient OneMap enrichment; verify the published catalogue membership as well as changed published fields. Ranking alone must make no routing or region-provider calls. Preserve genuine stale-data rejection and private-context isolation. A travel failure retains a deterministic representative compatible Session, its exact fee and availability, and the provider outcome (unsupported timing/mode, timeout, no route or provider failure). Mode selectors explain that CAR/WALKING arrival timing is unsupported by the current adapter; other live routing still needs provider acceptance.

## Matching results presentation

Results show separate Matches and Non-matches sections with their server counts and supplied order. Display the returned child and saved preference snapshot (subject, budget with hourly/monthly unit, preferred regions, availability, exact origin, primary mode, buffer and maximum effective travel time), plus applied ranking priorities. Never use the editable draft to explain an existing result. The response type includes the server child, preferences, suggestion and candidateScope fields; retain the context-owned snapshot through cached ranking.

Each match shows its server-selected Session (academic year, subject, format, weekday and 12-hour AM/PM times), matched availability, fee/unit and fee notes, region, provider rating and effective approval. Available travel shows the supplied mode, exact origin, provider minutes, separate buffer and effective minutes. Available ranking values are visible in both sections. Each non-match retains exactly the server's first failure explanation, including supplied minutes-over-limit text; the frontend must not classify or select a different Session.

No origin means travel is not applied, not a successful zero-minute trip. With an origin, absent travel or lesson data stays explicitly unavailable or not supplied; early failures need not have a selected Session or estimate. Never borrow a fee from another lesson for a displayed Session; a travel-related non-match uses its representative Session’s own fee, fee notes and matched availability. Earlier failures with no representative Session may retain a clearly labelled aggregate candidate fee. Known zero fees, ratings and durations are displayed as zero. No-match suggestions come from the server, with links to edit preferences or inspect the public catalogue. An empty published catalogue has an explicit empty state.

Missing/invalid preference codes produce a setup/correction action linked to Preferences; no selected child links to Children. Network/load failures keep retry actions distinct from required setup. Keep these states in PreferenceContext, reset them on context changes and clear them on successful recovery. Existing explicit stale/rank recovery and late-response guards remain in force. Typed props are limited to reusable presentation components where needed.

This cycle corrects matching candidate scope, cache comparison, representative-lesson context and preference recovery/validation. Failure precedence, same-Session eligibility, provider arrival rules and authorization remain authoritative; no Shortlist, comparison or provider replacement work is included. Current feature notes and the scoped Parent Word/PDF/diagram alignment describe this preference/matching contract; full dialog/runtime-design reconciliation remains D01.

Acceptance covers separate sections/counts, saved snapshot versus unsaved edits, Session/availability context, travel breakdown/no-origin/unavailable cases, null versus zero, provider failures, server guidance, missing/invalid preferences, empty/loading/retry states and existing cached-ranking/stale/context-isolation regressions. Automated synthetic checks and browser presentation checks are reported separately from live-account/provider acceptance.

## State and save contract

PreferenceContext owns the selected child's draft, last saved preference snapshot, current classified result set/ID, matching request/error and stale state across Preferences/Results navigation. Private state resets on account, role or selected-child context changes. Token renewal alone preserves it. Pages consume context; no shared workflow state is passed through props.

New drafts use Fee without an origin. Until priorities are explicitly chosen, selecting an origin uses Travel time → Fee. Existing saved priorities are treated as explicit and preserved. Removing the origin removes Travel time and falls back to Fee if nothing remains. Origin removal edits the draft; it is persisted only on Save, alongside any other draft changes, using the validated aggregate endpoint. No schema/migration change is needed.

Save compares the draft against the saved snapshot. With only priorities changed, PATCH the priorities endpoint; if a current result set exists for the same child and saved eligibility, POST its resultSetId to matches/rank. Merge the returned order into the existing result context. Do not issue a fresh matching or routing request as part of this operation. With eligibility inputs changed, PUT the aggregate, invalidate classifications and run fresh matching when Results is displayed. Unchanged saves need not write.

First-time matching requires fresh matching. Public map point/radius/region changes never invalidate personalised results. Returning to Results with a usable current set reuses it rather than fetching on every mount. Unsaved preference edits do not alter results based on saved preferences. Selected-child/profile changes invalidate old classifications.

## Stale and failure recovery

The server remains authoritative for ownership, changed eligibility/offerings and its ten-minute bounded result cache. RESULTS_STALE after ranking keeps the successful priority save, marks old classifications unusable and offers an explicit Find matches again action. Do not silently rematch during a priority-only operation or present the old order as current. Missing/invalid preferences require setup/correction; other ranking failures offer an explicit retry-ranking action without repeating the successful preference mutation. Failed preference saves retain the draft. Late responses from a superseded child/account/request must not replace current state.

The frontend also expires its cached set ten minutes after the original matching request starts; reordering/navigation does not extend that deadline. Expiry while viewing Results or returning to it offers the same explicit recovery. A failed initial preference load offers Retry loading preferences on both Preferences and Results before attempting matching. Loading preferences for editing requires ownership but permits invalid saved aggregates to be repaired; matching/ranking still require valid saved preferences.

## Acceptance coverage

- New defaults and origin-dependent defaults; explicit/saved choices survive origin selection; origin removal cannot leave an empty list.
- Priority-only save uses PATCH/rank, not PUT/fresh matching; candidate verdicts/reasons and result context survive reordering and route remount.
- Changed budget/subject/slots/region/origin/primary mode invalidates results; fresh matching occurs on the Results flow. Saved ranking without an existing result set is allowed; the first search classifies normally.
- Stale cache, successful save with ranking failure, explicit recovery, independence from map changes, child/account switches, logout and late responses are tested. Refresh preserves state.

Automated fake-provider evidence is not live Supabase/OneMap acceptance.

## Verification

Preferences and matching were accepted by Shawn on 16 October 2026. The final current implementation includes the visible Clear origin action beside the address input; clearing removes origin/query and Travel time from the draft, while Save persists removal and Cancel restores saved state. Ranking-only edits remain independent of travel filtering while an origin is saved.

Current implementation evidence is recorded in the [Shortlist verification summary](SHORTLIST.md#verification-and-coursework-alignment): 185 frontend / 91 backend non-database / 20 rollback-only PostgreSQL acceptance tests, type checks, Prisma validation and builds passed. Preference coverage includes nationwide candidates, Monday→Tuesday availability, same-Session fees, OneMap-enriched cache validation, genuine stale recovery, representative travel failures, save/navigation, dynamic field errors, query recovery, explicit device-origin outcomes, origin clearing and Cancel. These are implementation checks, not live routing acceptance.

Synthetic Preferences/Results browser checks covered desktop/320-pixel presentation, validation recovery and the cleared-origin state. Device-location outcomes were mocked, not obtained from the real device. No live account/provider, full cross-browser or production acceptance is implied. Word/use-case/dialog exports now include nationwide UC-07 scope and explicit optional-origin/Clear origin semantics; broader D01 work remains separate.
