# Parent and centre messaging

T06 / UC-12 review started 21 October 2026. Shawn approved this reviewed scope on 21 October 2026. The reviewed frontend and scoped backend corrections are implemented and locally verified; human-account acceptance remains pending. Follow [WORKFLOW](../../WORKFLOW.md) before coding. Existing SRS 17.1–17.9, UC-12 and the reviewed CD5/dialog model govern participant privacy, plain-text messages and recovery.

## Existing capability

ConversationBoundary exposes participant inbox, Parent-only open/reuse, paginated history, send and read acknowledgement APIs. ConversationControl creates one conversation per Parent/centre pair. History pages use a timestamp/message-ID cursor and return chronological messages within each page. Merely fetching history does not mark it read. Sending accepts 1–2,000 trimmed plain-text characters and uses a sender-scoped clientSendKey to replay identical requests without duplicates. Reusing a key for different content is rejected.

Parents can retain access to their historical conversations when sending becomes unavailable. Centre access requires current approved ownership. Sending requires active accounts and effective centre approval/publication. Administrators have no message-content access. Existing backend tests cover participant isolation, reuse, unread acknowledgement, retry keys, pagination and ownership changes; these are existing automated evidence, not a new human-account walkthrough.

The application now mounts ConversationProvider and offers participant inbox/thread routes, Messages navigation and a Parent Message centre action. Existing tables and migrations are unchanged; no production action is authorised.

## Approved journey

An authenticated Parent opens an approved public centre's details and chooses Message centre. The server opens or reuses the conversation, then the UI opens its thread. Messaging does not require a child, Search Preferences, saved lesson or travel context. Guests receive sign-in guidance; protected-action return navigation remains T10 unless separately agreed.

Parents and centre accounts have a Messages navigation entry. The inbox shows the counterpart, activity time, unread count and sending availability. Centre accounts managing multiple centres need a clear centre identity per conversation. Opening a thread loads recent messages; Load older retrieves cursor pages without losing the composer draft or duplicating messages. Refresh remains available. The approved 23 October refinement adds periodic updates while Messages is visible: five seconds for a thread and fifteen seconds for the inbox; hidden tabs and other routes do not poll. This remains periodic HTTP updating, not push delivery.

The thread shows plain text, sender and Singapore date/time. The composer validates length, retains failed drafts and shows sending/retry states. An uncertain send retains the original immutable body/key envelope; Retry reuses it. Editing a new draft must not silently reuse that key for a different payload. Reconcile returned message IDs to prevent duplicate display. Acknowledge only messages successfully displayed in the active visible thread, not merely an unopened inbox item.

Loss of sending eligibility produces an explicit read-only state where history is still authorised. Forbidden/removed conversations clear inaccessible content. Logout/account change clears private drafts, messages, unread data and pending requests. Late responses cannot restore old account/conversation content.

## Implementation boundaries and potential defects

Keep inbox state, thread pages, unread markers, drafts, immutable pending sends and recovery in a ConversationProvider. Pages consume context directly; typed props are for reusable presentation components. Add participant-only inbox/thread routes and the scoped centre-details action. Do not apply selected-child filtering or show the global Searching for child strip on messaging routes.

The stale-approval fixture reproduced an inbox/thread mismatch. Centre inbox predicates now require the approved application to belong to the current active centre-role owner, consistently with thread access. Parent historical read-only access is preserved.

Read markers retain timestamps, while pagination uses timestamp/ID pairs. New sends receive strictly increasing per-conversation timestamps under the existing send lock, fixing the equal-timestamp read-marker problem without a schema change. Existing messages/read markers are not rewritten. Read-acknowledgement failure/retry and a new message arriving during an earlier acknowledgement are covered. If a database-structure change becomes necessary, stop that dependent work, give the required prominent warning and update WORKFLOW before creating or modifying a migration.

Opening a conversation currently returns its base row, while inbox/history provide richer metadata. Refresh through existing authorised endpoints; avoid deriving approval locally. Offset-based inbox pagination can move under concurrent activity; deduplicate by conversation ID and provide recovery. The global send transaction lock may limit throughput; performance acceptance remains separate and does not authorise a locking redesign in this UI cycle.

## Verification plan

Cover Parent/centre entry points, multiple-centre identity, empty/loading/retry/read-only states, older-page merging, plain-text rendering, accessible validation and responsive layouts. Test provider cleanup and stale responses on account/thread changes; retained drafts on navigation/failure; identical-key retry after an uncertain response; no duplicate messages; unread acknowledgement only after display; participant/admin isolation and approval/ownership changes.

Use synthetic frontend/provider checks separately from rollback-only native database acceptance. Verify current development migration status before any database work; do not reapply existing migrations or touch production. Human-account delivery/refresh walkthroughs, browser versions and broader release/performance gates remain separately recorded evidence. Verification evidence follows below.

Excluded: attachments, email/SMS/push notifications, read receipts shown to the other party, typing indicators, administrator message access, T07 account management, T10 login-return navigation and unrelated discovery/details backlog work.

Implementation decisions: use the existing soft visual system and tokens with inbox rows, a dedicated thread and a persistent composer. History responses include authorised centre/Parent names. Align centre inbox predicates with thread access. Preserve timestamp-based read markers without a schema change by assigning each new message a server timestamp strictly later than the previous message in that conversation under the existing send lock. This prevents equal-timestamp messages being treated as already read. No migration is required.

Timestamp ordering: history/send/replay responses preserve six fractional digits in UTC sent_at, avoiding node-postgres millisecond truncation when merging messages. Conversation activity advances to the inserted message timestamp. Refresh reloads the latest page while preserving drafts and messages confirmed during the in-flight fetch; older-page navigation remains explicit.

## Verification status — 21 October 2026

150 backend tests, 227 frontend tests, type checks and full server/frontend production builds pass. The native development acceptance suite passes all 26 tests, including the two new UC-12 approval/read-marker regressions; its synthetic fixtures are rolled back. A fresh read-only status check confirmed all eleven development migrations current before native testing. No migration/schema change, data backfill, production access or real-user message was performed.

Synthetic browser checks cover the actual provider/page at 320/375/414/768px with equal body/viewport widths (no horizontal overflow), desktop conversation, composer input, synthetic send/clear and inbox navigation. These previews have no database or identity access. Automated UI coverage includes plain-text output, pagination/deduplication, immutable retries, draft navigation, read-only history, account cleanup/late responses, centre identity, actual App routing/no child strip, late open-navigation isolation and read acknowledgement recovery/access loss. Manual human-account delivery, broader cross-browser/performance and production acceptance remain open. No push/live-delivery claim is made.

Source: frontend/src/contexts/ConversationContext.tsx, frontend/src/pages/MessagesPage.tsx, frontend/src/pages/DetailsPage.tsx and src/controls/ConversationControl.ts. Review preview: /app/dev-preview/messages.html; optional query state=inbox, state=empty, state=readonly, state=error or role=centre. Word UC-12 requirements remain applicable without a requirement change; final graphical runtime/status reconciliation remains in D01, including retained planned Conversation UI labels in the design model. This cycle does not claim those diagram status labels were regenerated.

## Automatic updates — approved 23 October 2026

Use provider-owned visibility-aware polling: thread checks every five seconds, inbox every fifteen seconds, scheduled only after the prior check completes. Pause/abort checks when hidden or leaving Messages, refresh on visibility return, and clear scope on account changes. Back off failed checks exponentially to at most sixty seconds; keep drafts and existing content, with an unobtrusive retry notice. No overlapping polling cycles or automatic message sends.

Authenticated change endpoints return fingerprints of accessible conversation metadata/activity/permission state, without fetching message bodies or calculating unread counts. A changed inbox reconciles the loaded inbox range; a changed thread retrieves forward pages after its last sequential catch-up cursor using exact timestamp/ID cursors. Preserve earlier pages, composer/pending sends and scroll position. Catch up across more than one page without silently dropping a gap. Permission changes are rechecked even without new messages; inaccessible thread content is cleared. Changes arriving between checks and fetches must be seen on the next cycle. No schema/migration, provider service, WebSocket or production change is proposed. Automated timing, visibility, cursor/permission and stale-response checks are recorded separately from browser/native evidence below.

## Automatic-update verification — 23 October 2026

Type checks, full builds, 150 backend and 240 frontend tests pass. Thirteen new polling regressions cover thread/inbox intervals, unchanged metadata, hidden/return/route cleanup, non-overlap, failure backoff/recovery/cap, permission loss, older-page preservation, multi-page and bounded catch-up, own-send gaps, retained drafts and account-switch stale responses. Existing messaging acceptance remains applicable. All 27 native development PostgreSQL acceptance tests pass with rollback-only fixtures, including metadata version changes/read-marker isolation, exact forward paging, endpoint input/no-store/privacy checks and approval loss. A fresh read-only status check confirmed all eleven development migrations current; no schema/index/migration or production change was made.

A synthetic browser check using the actual MessagesPage/ConversationProvider received a simulated incoming message without Refresh and retained the exact unsent composer draft; the browser reported no console errors. This is in-memory UI evidence, not human-account or live cross-account delivery. Earlier responsive evidence remains dated above; no new responsive-layout claim is made. Existing Word UC-12 requirements remain applicable; D01 graphical runtime/status labels remain outstanding. No Word/diagram/export edit or production work occurred in this refinement.

## Coursework reconciliation — 23 October 2026

Revision 3.9 updates seven affected Word/PDF pairs and four design masters/PNGs after reviewing all eight Word files and fifteen masters. The retained planned messaging-screen labels are corrected; CD5/architecture describe context-owned polling, metadata versions and forward catch-up, while ConversationRepository remains planned. The SRS embedded dialog map is refreshed. All 128 rendered pages and package/relationship, template-field and diagram-geometry checks pass. Historical AI, Lab1/2 and protected application/schema/migration files are unchanged. This closes the scoped messaging export gap; broader D01, human-account and performance acceptance remain open. See the [coursework index](../completed-documents-ver-2/README.md#messaging-reconciliation).

## Permanent account deletion — approved 23 October 2026

The approved T07 deletion policy preserves shared messages/conversations while removing private Parent data and the actual account. Migration `20261023120000_account_deletion_history` makes conversation Parent and message sender references nullable with SET NULL. Participant queries use optional Parent/account joins without widening ownership checks. A currently approved centre owner can read Deleted parent history, with sending disabled; new accounts cannot inherit it by email. Null senders display Deleted account and count as incoming for the remaining participant's unread/read markers. Message bodies and business-centre identity stay shared content; administrators still cannot read messages. Account deletion updates affected conversation activity so normal polling sees changed metadata. Current ADMIN_ACCOUNTS.md governs the deletion phases, failure/retry and verification; this intentionally supersedes the earlier unchanged-schema claim for this new cycle only. Coursework reconciliation remains separate.
