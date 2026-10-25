# Centre details (T09 / UC-04)

Approved by Shawn on 25 October 2026 after implementation review. Implement only the agreed details slice; T10/T11 and unrelated backlog remain separate. This guide owns the current details contract. SRS centre-information requirements 4.1–4.13 (revision 3.12) and UC-04 apply; no Google verification, automatic approval or review-text import is included.

## Journey and data

Discovery remains centre-based. Open a public centre, inspect identity/contact information and source metadata, choose specific published lesson slots in the existing filtered timetable, then review/confirm the existing shared cart. Preserve provider-owned shortlist, cart, lesson filters and messaging state; optional child tags never apply matching criteria. Twenty saved items belong to the Parent account. Comparison remains 2–4 selected active lessons of the same subject/year without inherited filters or routing. No saved-success notices are added.

Show local contact information and opening hours with the published source. A distinct provider section shows available provider phone, hours, rating and review count, plus source, retrieval time and supplied third-party attribution. Local and provider values remain separately labelled if they differ. Unknown fields are unavailable, never zero or inferred. Local opening_hours is legacy loosely structured JSON: render only readable supported values as text; never dump objects or insert provider HTML. Missing/unsupported hours are explicit. Display available local updated_at and published_at, with Singapore date/time labels. These are record timestamps, not proof of field-level verification. Provider retrievedAt means retrieval time, not the provider's last business update.

## Independent loading and recovery

The UI requests GET /centres/:id?includeProvider=false to display published local data without any Places or OneMap call. The fast projection labels the region as published/stored, not freshly classified. Existing default GET /centres/:id remains compatible and resolves region/provider data. Optional GET /centres/:id/provider-details rechecks public visibility and obtains only the centre's server-held place ID; clients cannot replace that linkage. It makes no region/routing/write call. Responses distinguish AVAILABLE, NOT_LINKED, NOT_CONFIGURED and UNAVAILABLE with retryAvailable. The fast local response uses NOT_REQUESTED when linked. Provider-only /centres/places/:placeId remains supported.

Details state belongs to CentreDetailsProvider, scoped to route identity. Ignore/abort obsolete initial and retry requests. Provider loading/retry/failure cannot clear local content, unmount the timetable, reset filters or alter cart state. Retain a last successful transient provider snapshot during retry/failure and label its retrieval time/stale status. No persistent provider cache or polling is introduced. No linkage/configuration is explained without pointless automatic retry. A failed configured provider request offers explicit Retry provider details; a successful section offers Refresh provider details. Missing fields in a successful response do not imply an outage.

Whole-page transient failures offer retry. Missing/unpublished records show unavailable guidance and return to map. Provider-only failures offer retry and map return; provider-only listings never invent local lessons/approval. External Open in Google Maps is explicit and usable independently of provider lookup, using local identity/address or the provider place ID. It does not route in the application, request device location or populate preferences.

## Access and actions

Any role may view public details. ACTIVE Parents select published active lessons; shortlist eligibility does not require effective centre approval. Guests receive sign-in guidance; other/inactive roles receive clear Parent-only guidance. Server checks remain authoritative. Message centre is available only to an ACTIVE Parent and an effectively approved/public centre with an active current owner. Guests see login guidance for eligible centres; unapproved listings explain messaging is unavailable. Current backend permission failures remain visible and recoverable. Preserve the existing centre-role claim action. Login return destinations belong to T10; timetable time-format consistency belongs to T11.

Travel settings stay in Search Preferences. Details may link there, without matching/routing, a separate travel screen or automatic origin. Lesson comparison displays historical travel snapshots only.

## Visual design and provider limits

Use the repository Hallmark workflow within existing Inter/system sans, blue/muted/border tokens and restrained motion. Replace the undifferentiated two-panel page with a clear identity/contact overview, a distinct attributed provider section and a full-width published timetable. Preserve existing route, component and context boundaries. Verify desktop and 320/375/414/768px, keyboard focus, readable notices and table-contained scrolling.

Places is optional and requires a linked provider ID and configured server credential; fields may be absent and its adapter has a ten-second timeout. No live provider acceptance is implied by mocks. Display Google Maps attribution adjacent to its data and supplied third-party credits using safe links/text; never attribute local offerings to Google. Follow [official attribution guidance](https://developers.google.com/maps/documentation/places/web-service/policies). Do not request reviews, verification, billing setup or provider-account changes.

## Documentation and verification

Before code: this guide records the agreed scope; current API/frontend/architecture/audit/priority/index/authz guides and UC-04 wording are aligned. No schema/migration/database or production change is proposed. Fresh development migration status is required before any later database work; earlier applied migrations must not be edited/reapplied.

Implemented and locally verified on 25 October 2026. **183 backend / 287 frontend tests**, combined TypeScript checks and server/frontend builds pass. New automated checks cover independent local/provider loading, missing/zero values, safe attribution/links, configuration/failure/retry, preserved snapshots/filters/cart, route/API races, removed linkage, public visibility and guest/inactive/approval guidance. HTTP fixture listeners required sandbox localhost permission; no hosted database test was enabled. Backend suite includes isolated synthetic database-engine tests, not a fresh hosted migration/status or acceptance run.

Synthetic browser review at desktop and 320/375/414/768px confirms readable controls, no page overflow and table-contained scrolling. Provider retry recovered with the English filter and queued Mathematics lesson retained; guest/missing-data presentation was inspected. Console error checks were empty. The preview /app/dev-preview/centre-details.html uses fictional in-memory data and makes no identity/provider/database request. Other synthetic states: provider-error, refresh-error, loading, missing, not-linked, not-configured, initial-error and unapproved; role=guest and listing=provider vary access/listing presentation. Automated coverage is broader than the scoped browser walkthrough.

UC-04's obsolete details transport action is replaced by the agreed Search Preferences journey in its working Word/PDF pair. The 29-page render/package/XML checks pass; UC-04 page 8 was reviewed at full size, with no diagram/layout redraw. The subsequent authorised SRS revision 3.12 records the approved T09 details and timetable pagination requirements; its matching 33-page PDF is refreshed. The subsequent authorised revision 3.12 reconciles UC-04, the data dictionary, boundary/control notes, initial dialog notes and current technology-report decision notes, plus CD0/CD2, the dialog map and system architecture. The unchanged entity analysis retains revision 3.11. Human review and model acceptance remain open. Broader model/submission reconciliation, D01–D03 and V01–V04 remain open. No live Places, human-account, production or load/performance acceptance is claimed. No schema/migration, hosted database or provider-account change occurred.


## Equal-height timetable and pagination — 25 October 2026

Shawn requested equal-height timetable rows and pagination, with the page size chosen through the Hallmark component workflow. Use five published lessons per page: six columns, fee notes and save controls favour a short, readable page on mobile. All body rows on a page share the tallest visible cell's required height, with an 88px minimum; keep complete fees/notes and accessible actions rather than clipping content. Headers retain their own compact height. Recalculate after content/width changes.

CentreLessonProvider owns the current page. Filter changes/Clear return to page 1; refreshed/removed lessons clamp an invalid page, and centre changes reset the provider. Dependent filter options use the full centre timetable, never just the current page. Previous/Next controls, page/total and visible range remain outside the horizontally scrollable table. Boundary buttons are disabled. Pagination never changes cart/saved membership, child/preferences state, provider data or routing. Retain the existing page typography/palette and silent save-success policy. This is a scoped frontend refinement with no schema/migration/database/provider or production action.


Pagination refinement verified: **290 frontend tests**, combined TypeScript checks and frontend production build pass. Automated cases cover five-item pages, the final partial page, boundary buttons, full-timetable filter options, filter/Clear resets, refreshed-list clamping, centre reset and cart retention. Synthetic browser checks at 320/375/414/768px measured all five visible rows at the same 116px height with the preview's full fee notes; height remains content-dependent with an 88px minimum. No page overflow, wrapped pager controls or console errors were observed. Browser paging to the final page and filtering retained the queued lesson. The preview now has twelve fictional lessons to exercise three pages. No fresh backend/native/provider/human/performance test is claimed; no schema/migration/database/provider/production or Word/diagram change occurred in this refinement.


## Review status

Revision 3.12 documentation/export reconciliation is ready for review. **Human UI acceptance, diagram/model review, live-provider acceptance and performance acceptance remain open.** D01–D03/V01–V04 are not closed by refreshed exports; T10/T11 remain separate. The Google ratings integration remains optional; no alternative-provider or own-review implementation has been approved.
