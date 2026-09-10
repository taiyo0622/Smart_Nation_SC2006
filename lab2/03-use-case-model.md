# Refined Use Case Model — TuitionFinder SG

**Version:** 2.0 — expanded multi-role baseline (`lab2_d`)

## 1. Actors

| Actor | Type | Description |
|---|---|---|
| Public User | Abstract | Shared public-browsing role specialised by Guest Visitor and Parent |
| Registered Account User | Abstract | Shared login/logout role specialised by authenticated account roles |
| Guest Visitor | Primary | Public centre discovery and Parent registration |
| Parent | Primary | Personalised search, comparison and verified-centre messaging |
| Centre Applicant | Primary | Submits a centre-account registration for review |
| Centre Administrator | Primary | Maintains approved listings and answers Parent messages |
| System Administrator | Primary | Reviews registrations and manages local accounts |
| Identity Provider | Supporting | Registration, authentication and sessions |
| Places Provider | Supporting | Centre discovery and current public details |
| Routing Provider | Supporting | Mode-specific travel estimates |

## 2. Inventory and relationships

| ID | Use case | Primary actor | Priority |
|---|---|---|---|
| UC-01 | Register Parent Account | Guest Visitor | Must |
| UC-02 | Log In and Log Out | Registered actor | Must |
| UC-03 | Browse and Filter Centres | Public User | Must |
| UC-04 | View Centre Details | Public User | Must |
| UC-05 | Manage Child Profiles | Parent | Must |
| UC-06 | Set Search and Ranking Preferences | Parent | Must |
| UC-07 | Find and Rank Matching Centres | Parent | Must |
| UC-07a | Compute Multi-Mode Travel Times | Included behaviour | Must when origin exists |
| UC-07b | Evaluate Feasibility | Included behaviour | Must |
| UC-08 | Manage Shortlist | Parent | Must |
| UC-09 | Compare Shortlisted Centres | Parent | Must |
| UC-10 | Register Tuition Centre | Centre Applicant | Must |
| UC-11 | Review Centre Registration | System Administrator | Must |
| UC-12 | Maintain Verified Centre Profile | Centre Administrator | Must |
| UC-13 | Message Verified Centre | Parent | Must |
| UC-14 | Manage Parent Conversations | Parent | Must |
| UC-15 | Respond to Parent Messages | Centre Administrator | Must |
| UC-16 | Manage Application Accounts | System Administrator | Must |

UC-07 always includes UC-07b and conditionally includes UC-07a. UC-08 optionally extends
UC-04 and UC-07. UC-13 optionally extends UC-04 and UC-07 when the actor is an
authenticated Parent and the selected centre is verified with messaging enabled.

## 3. Use-case descriptions

### UC-01 Register Parent Account

**Actors:** Guest Visitor, Identity Provider  
**Precondition:** The visitor is not signed in.  
**Postcondition:** One active Parent account is linked to the provider identity.

**Main flow:**

1. The visitor selects Create Parent Account.
2. The system redirects to the Identity Provider.
3. The provider confirms registration and identity.
4. The system creates or links the Parent account and opens Child Profiles.

**Alternatives:** Cancellation returns to public browsing. Duplicate provider identity links
to the existing compatible account instead of creating another. Provider failure offers Retry.

### UC-02 Log In and Log Out

**Actors:** Parent, Centre Applicant, Centre Administrator, System Administrator, Identity Provider  
**Precondition:** Login requires a registered identity; logout requires an active session.  
**Postcondition:** A role-authorised session is active or has ended.

**Main flow:** The user authenticates through the provider; the system loads local role and
status and routes to the requested authorised page. Logout ends the provider/application
session and returns to Map Browse.

**Alternatives:** Pending/rejected Centre Applicants see Registration Status. Suspended or
removed accounts receive no protected access. Authentication failure provides Retry.

### UC-03 Browse and Filter Centres

**Actors:** Public User (Guest Visitor or Parent), Places Provider  
**Precondition:** None.  
**Postcondition:** Public candidates for the selected map area and transient filters are shown.

**Main flow:** The system chooses device or default Singapore location, requests nearby
centres, and displays markers. The visitor may pan, zoom, search by place/postal code and
filter by level, subject, maximum fee or verification.

**Alternatives:** Denied location uses the default. No candidates or provider failure produces
a clear state without exposing protected functions.

### UC-04 View Centre Details

**Actors:** Public User (Guest Visitor or Parent), Places Provider  
**Precondition:** A centre is selected.  
**Postcondition:** Available public and project-owned centre information is displayed.

**Main flow:** The system loads attributed place details and any internal listing, including
verification, levels, subjects, fee and timetable. The user may open an external map.

**Alternatives:** Provider failure retains internal data. A Parent may invoke UC-08 or UC-13;
a guest choosing those actions is sent to UC-01/UC-02 and then resumed if authorised.

### UC-05 Manage Child Profiles

**Actor:** Parent  
**Precondition:** Active Parent session.  
**Postcondition:** The Parent's profiles reflect a validated create, select, edit or delete.

**Main flow:** The Parent opens profiles, supplies name, level and subjects, and saves. The
system validates ownership and fields, persists the profile, and allows it to be selected.

**Alternatives:** Missing fields prevent saving. Delete requires confirmation. Switching child
does not overwrite either child's preferences.

### UC-06 Set Search and Ranking Preferences

**Actor:** Parent  
**Precondition:** An owned Child Profile is selected.  
**Postcondition:** Valid preferences are saved for that child.

**Main flow:** The Parent selects subject, budget, availability, regions, optional verified-only
filter and optional origin/limit. The Parent selects transport modes, one preferred mode, and
orders travel time, rating and fee priorities. The system validates and saves.

**Alternatives:** Invalid/overlapping slots, duplicate/missing priorities, unselected preferred
mode or out-of-range values are identified beside the relevant input.

### UC-07 Find and Rank Matching Centres

**Actors:** Parent, Places Provider, Routing Provider when required  
**Precondition:** Selected owned child and valid preferences.  
**Postcondition:** Explained matches and non-matches are displayed in deterministic order.  
**Includes:** UC-07b always; UC-07a when an origin exists.

**Main flow:** The system identifies candidates, requests selected-mode routes when needed,
evaluates each candidate and separates matches from non-matches. Matches are ordered by the
Parent's priorities and show compatible session, verification, factors and mode-specific times.

**Alternatives:** Missing input links to the relevant editor. Individual provider/mode failures
do not stop other candidates. Zero matches suggests constraints to change. A Parent may invoke
UC-08 or UC-13 from a result.

### UC-07a Compute Multi-Mode Travel Times

**Actor:** Routing Provider  
**Precondition:** Exact origin, destination, selected modes and relevant session time exist.  
**Postcondition:** Each requested mode has an estimate or explicit unavailable state.

**Main flow:** The system requests a session-time estimate for each selected transport mode,
records returned minutes and adds the buffer to the preferred mode.

**Alternative:** Failure for one mode records it unavailable and continues with other modes.

### UC-07b Evaluate Feasibility

**Actor:** Included system behaviour  
**Precondition:** Child, preferences, candidate and session data are available.  
**Postcondition:** Candidate has a match or one first-failure reason.

**Main flow:** The system checks timetable, level, subject, region, fee, optional verification
filter and preferred-mode travel. At least one fully passing Session produces a match;
otherwise FR-31 determines the displayed reason.

### UC-08 Manage Shortlist

**Actor:** Parent  
**Precondition:** Active Parent session.  
**Postcondition:** The persistent Shortlist contains the requested unique centres, maximum ten.

**Main flow:** From details/results, the Parent adds a centre or removes an existing centre.
The system validates ownership, uniqueness and capacity, then updates the display.

**Alternatives:** Duplicate additions are ignored; full and empty states explain the next action.

### UC-09 Compare Shortlisted Centres

**Actor:** Parent  
**Precondition:** Two to four shortlisted centres and a selected child.  
**Postcondition:** A read-only comparison is displayed.

**Main flow:** The Parent selects centres. The system displays fee, sessions, offerings,
rating, verification, verdict and all available selected-mode travel times, highlighting the
lowest fee, highest rating and shortest time per mode.

**Alternatives:** Invalid selection count is rejected. Unavailable route cells are labelled
Unavailable rather than suppressing the centre.

### UC-10 Register Tuition Centre

**Actors:** Centre Applicant, Identity Provider  
**Precondition:** Applicant is not already assigned to the claimed centre.  
**Postcondition:** A pending Centre Registration and restricted Centre Applicant account exist.

**Main flow:** The applicant registers identity, selects/enters a centre, supplies business and
contact details plus evidence, reviews the declaration and submits. The system records the
application and shows Pending status.

**Alternatives:** Duplicate claims are flagged for administrator review. Missing evidence blocks
submission. A rejected applicant may correct and resubmit.

### UC-11 Review Centre Registration

**Actor:** System Administrator  
**Precondition:** Active administrator session and a pending/resubmitted registration.  
**Postcondition:** An immutable approval/rejection decision and notification exist.

**Main flow:** The administrator opens the queue, inspects the centre, applicant and evidence,
records a reason and approves or rejects. Approval marks the registration `APPROVED`, promotes
the applicant account to an active Centre Administrator, creates its centre assignment, activates
the listing and displays the centre as Verified; rejection preserves restricted access and
correction instructions.

**Alternatives:** A registration changed by another reviewer must be refreshed. The final action
requires confirmation and is audited.

### UC-12 Maintain Verified Centre Profile

**Actor:** Centre Administrator  
**Precondition:** Active Centre Administrator assigned to an active Verified centre.  
**Postcondition:** Valid listing changes and editor timestamp are persisted.

**Main flow:** The administrator edits description, contacts, levels, subjects, fee, messaging
availability and Sessions. The system validates ownership and consistency, saves, and makes the
listing available to discovery/matching.

**Alternatives:** Invalid/overlapping sessions or offerings inconsistent with Sessions block
saving. Suspended/unverified accounts receive read-only status access.

### UC-13 Message Verified Centre

**Actor:** Parent  
**Precondition:** Active Parent, owned selected child, verified centre with messaging enabled.  
**Postcondition:** A new/open Conversation contains the sent message.

**Main flow:** From details/results, the Parent selects Message, reviews the included child,
subject and optional Session context, enters a message and sends. The system authorises,
persists and shows the Conversation.

**Alternatives:** Guest is prompted to authenticate. Unverified/disabled centre has no message
action. Delivery failure retains a retryable unsent draft without duplicating messages.

### UC-14 Manage Parent Conversations

**Actor:** Parent  
**Precondition:** Active Parent session.  
**Postcondition:** Owned conversation list/detail is displayed or a new message is appended.

**Main flow:** The Parent views conversation summaries, opens one, reads replies and sends a
follow-up. The system updates read status and timestamps.

**Alternatives:** Closed/blocked conversations are read-only. Empty state links to verified centres.

### UC-15 Respond to Parent Messages

**Actor:** Centre Administrator  
**Precondition:** Active Centre Administrator assigned to the conversation's active Verified centre.  
**Postcondition:** A response is appended to the Conversation.

**Main flow:** The administrator opens the centre inbox, filters/open conversations, reads the
parent context and sends a reply.

**Alternatives:** Unassigned or suspended accounts are denied. Closed conversations require
reopening if policy permits; failed sends remain retryable without duplicates.

### UC-16 Manage Application Accounts

**Actor:** System Administrator  
**Precondition:** Active System Administrator session.  
**Postcondition:** Confirmed local account change and immutable audit entry exist.

**Main flow:** The administrator searches accounts, opens one, and invites/adds, updates,
suspends, reactivates or removes it. The system validates policy, requires reason/confirmation,
applies the change and records the audit entry.

**Alternatives:** The final active System Administrator cannot be suspended/removed. Provider
passwords are never shown or changed. Concurrently modified records must be refreshed.

## 4. Requirement traceability

| Use case | Requirements |
|---|---|
| UC-01 | FR-1.1, FR-1.4–1.5 |
| UC-02 | FR-2.1–2.6, FR-3.4 |
| UC-03 | FR-3.1–3.2, FR-4.1–4.8 |
| UC-04 | FR-5.1–5.6 |
| UC-05 | FR-6.1–6.4 |
| UC-06 | FR-7.1–7.7 |
| UC-07/07a/07b | FR-8.1–8.11, FR-30–32 |
| UC-08 | FR-10.1–10.3 |
| UC-09 | FR-11.1–11.5 |
| UC-10 | FR-1.2–1.5 |
| UC-11 | FR-12.1–12.5, FR-14.6 |
| UC-12 | FR-13.1–13.5 |
| UC-13–15 | FR-9.1–9.6 |
| UC-16 | FR-14.1–14.5 |
