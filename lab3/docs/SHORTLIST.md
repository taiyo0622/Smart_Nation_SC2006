# Shortlist (T03 / UC-08)

Accepted by Shawn on 16 October 2026. One shared Parent-account collection holds **up to 20 distinct centres**, with optional subject/day filters and private historical **Found using** tags. T03 is closed after the final presentation adjustment. Centre comparison (T04), travel (T05/R01), messaging and login-action resumption remain separate.

## Shared saved list

The list is shared across all children in the Parent account; entries are not assigned to a child. Discovery, matching results and public centre/provider details offer Save/Remove. Child selection, academic year, child subjects and saved/unsaved preferences do not select, evaluate, rank or hide saved centres. Shortlist shows no selected-child strip, live verdicts, travel checks or preference-setup prompts. The selected child and preference drafts remain intact for their own screens.

ShortlistContext owns membership, filters, note drafts, loading/mutation state and recovery across navigation. Account/role/status changes reset private state immediately, and obsolete requests cannot restore another account's data. The server enforces current role/status, Parent ownership, uniqueness and capacity. Both persisted-centre and provider-place saves enforce twenty total entries, including unavailable references, under a transaction lock. The PostgreSQL capacity trigger enforces the same limit. Private entries are not copied to localStorage.

GET `/shortlist` without childId loads membership without child/preference, matching, rating, region or routing lookups. Cards show public address, published subjects/years/days, fees with explicit units, effective approval, historical tags and View centre/Remove. Generic published fees are not presented as a selected lesson's matching price. Zero and unknown remain distinct.

## Subject and lesson day filters

Filters start at All and persist across navigation and child changes. Options contain only known values from saved public entries, respecting the other filter. When both are selected, one published Session must have that subject and day. Monday Maths plus Tuesday English must not satisfy Tuesday Maths. Subject-only filtering may use published subject metadata, offerings or Sessions; day filtering requires a Session.

Unknown/provider-only/unavailable entries remain in the unfiltered list and are excluded by criteria they cannot satisfy. Filters affect display only, never membership, capacity, preferences or tags. Show total saved count separately from visible count, offer Clear filters for an active selection, distinguish filtered-empty from an empty shortlist, and recover invalid selections to All after deletion/reload.

Missing/hidden centres retain centreId, addedAt and the Parent's historical annotations with null public centre/matching data. They remain removable and count towards twenty. Never expose private centre fields. One unavailable reference must not break the list; other database failures remain recoverable errors.

## Found using tags

Save captures the context that produced the displayed result. Tags explain a historical save; they neither classify centres nor promise a current match. Existing entries without provenance show “Original search context not recorded”; no context is inferred from current state.

- Matching saves copy the displayed saved response: child name/year, subject, budget/unit, preferred regions, availability, optional exact travel origin/settings, applied ranking and historical match/non-match explanation. Current child selection and unsaved edits cannot replace this snapshot.
- Discovery saves copy the completed request's academic/region/hourly-fee filters and actual radius/region scope. DiscoveryContext retains this snapshot separately from editable controls; typed but unselected address queries are not applied constraints.
- Direct detail saves use “Saved from centre details” and an optional note of up to 200 characters. Navigation does not imply a particular prior search.

Already-saved centres offer Add search context, or Save note / context on details, separately from Remove. Identical normalized snapshots are idempotent; different snapshots append without consuming another centre slot, including at capacity. Once the displayed context is recorded, hide the redundant action. Do not show a “Context saved” button, context-success notice or duplicate-context notice. Normal centre-save/removal confirmations and recoverable errors remain.

Each card shows compact, expandable tags with full historical constraints and a Singapore-time save timestamp. A historical match/non-match is explicitly labelled as such. Tags remain unchanged when child profiles/preferences change or a child is deleted. Removing the saved centre removes its tags. Only the owning Parent can read them; public centre records never contain them.

## Persistence and API

`shortlist_entries.found_contexts` is a JSONB array, default `[]`, containing typed `{id, capturedAt, snapshot}` items. IDs/timestamps are server-created; source/fields are strictly validated. These private descriptive annotations are not proof of matching, child ownership or permission. Context appends and deduplication use the Parent-shortlist transaction lock.

Both save PUTs accept optional `{foundUsing: snapshot}` and return `contextAdded`/`foundContexts` alongside existing add/duplicate fields. Bodyless callers remain compatible and create no invented tags. Persisted-centre saves do not rerun matching/providers. Provider-place saves retain explicit detail retrieval and atomic import/insertion. Optional GET childId and comparison APIs remain backwards-compatible; the Shortlist page does not invoke their evaluation paths.

The development migrations `20261016064000_shortlist_found_contexts` and `20261016065000_shortlist_limit_twenty` are applied. They add the array and retain the PostgreSQL capacity safeguard at twenty. Original migrations remain unchanged. Other environments must deploy these committed migrations through the normal workflow; no production deployment is claimed.

## Save and recovery

Save/remove are idempotent and ownership-scoped. Provider imports retain unknown offerings and report incomplete identity/location data without invention. Place IDs resolve to saved centre IDs so controls reflect membership. Duplicate submissions are disabled during mutations. Unknown membership is distinct from an empty list; failures offer retry. Confirmed writes remain reflected even if a following refresh fails. Capacity includes unavailable and filtered-out entries; confirmed removal frees space. Server checks handle other-tab races.

Guests see sign-in guidance on details; centre/admin accounts receive no Parent save action. Empty guidance links to discovery/results. Unfinished Compare/travel controls and protected-action replay are not part of this feature.

## Verification and coursework alignment

Accepted implementation evidence: **185 frontend tests, 91 backend non-database tests and 20 rollback-only PostgreSQL acceptance tests**, plus type checks, Prisma validation and production builds. Tests cover snapshot accuracy/immutability, source scopes, notes, deduplication/capacity, validation/privacy, legacy entries, recovery, filters and account cleanup. PostgreSQL checks verify JSONB persistence, twenty accepted entries and raw-SQL rejection of a twenty-first. Synthetic desktop/320-pixel checks cover tags, expansion, notes and unchanged counts. The final save check confirms normal centre-save feedback and Remove remain, with no Context saved action/notice. Human-account/live-provider/production acceptance and full cross-browser/performance coverage remain separate.

The [completed coursework alignment](../completed-documents-ver-2/README.md#parent-journey-word-document-review) records the six updated Word documents, matching PDFs and affected diagrams. SRS 8.3/14.6 now define the shared twenty-entry limit; 8.6 separates current public fields from historical annotations, and 8.10–8.15 cover filtering, provenance and recovery. UC-08, the dictionary, entity/boundary classes and dialog map reflect this contract. Broader D01 runtime/centre-navigation work remains open; historical Lab 1/2 originals and genuine AI exchanges remain intact.

Synthetic preview: `frontend/dev-preview/matching-results.html?state=shortlist` (also `shortlist-empty` / `shortlist-error`).
