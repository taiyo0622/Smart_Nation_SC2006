# UI Extension and Dialog Specification

The original eight screens remain. The following states are added so the expanded use cases have
complete user journeys rather than disconnected actions.

## Existing screens with revisions

| Screen | Revision |
|---|---|
| 01 Map Browse | Add transient guest filters and verified/unverified marker state |
| 02 Centre Details | Add verification explanation and conditional Message action |
| 03 Register/Login | Add Parent versus Tuition Centre registration choice and role routing |
| 05 Search Preferences | Add selected/preferred transport modes and ordered ranking priorities |
| 06 Match Results | Add ranking explanation, verification and per-mode travel times |
| 08 Compare | Restrict to Parent; add one travel row per selected transport mode |

## New Parent screens

### P1 — Conversation list

Shows centre name, child/subject context, latest message, unread state and last activity. Empty
state links to verified centres. Only the owning Parent's Conversations are displayed.

### P2 — Conversation detail/composer

Shows immutable message history, recipient centre, selected child/subject/session context and a
composer. Before the first send, the Parent confirms which child information will be shared.

## New centre screens

### C1 — Centre registration

Collects applicant identity, centre/place selection, legal/display name, contact person,
business contacts and evidence. Submission confirmation explains that verification is pending.

### C2 — Registration status

Shows Draft, Pending, Approved or Rejected state; reviewer reason; submission date; and a
correction/resubmission action when rejected.

### C3 — Centre dashboard/profile editor

Available only after approval. Edits description, contacts, levels, subjects, fees, messaging
availability and timetable. Inline validation protects inconsistent or overlapping Sessions.

### C4 — Centre inbox/conversation

Lists Conversations for assigned centres and lets authorised verified Centre Administrators
read and append replies.

## New system-administrator screens

### A1 — Registration review queue/detail

Lists pending/resubmitted applications. Detail shows applicant, centre, evidence and duplicate
claim warnings. Approve/Reject requires a reason and confirmation.

### A2 — Account management

Searches local accounts by role/status and supports invite, update, suspend, reactivate and
remove. Destructive actions require reason and confirmation; the final active administrator is
protected.

## Shared UI states

- `LOADING`, `EMPTY`, `VALIDATION_ERROR`, `PROVIDER_UNAVAILABLE`, `FORBIDDEN` and `RETRYABLE_ERROR`.
- Verification must use text/icon plus colour and include an explanation.
- Pending/rejected/suspended centre accounts see status, not editable centre/message pages.
- Authentication stores a return target only if the resulting role/status is authorised.

