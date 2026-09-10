# Software Requirements Specification — TuitionFinder SG

**Course:** SC2006 Software Engineering — Lab 2  
**Version:** 2.0 — expanded multi-role baseline (`lab2_d`)

## 1. Purpose and scope

TuitionFinder SG is a mobile-first web application that helps Singapore parents discover
tuition centres and identify feasible classes for a selected child. Personalised matching
uses academic level, subject, fee, timetable, region, transport mode and travel time.
Authenticated parents can rank, shortlist, compare and message verified centres.

Tuition-centre representatives may register a centre. Once a System Administrator approves
the registration, its Centre Administrator may maintain the centre profile and respond to
messages. System Administrators manage local application accounts and centre registrations.
Booking, payment, attendance, teaching delivery and user-written reviews remain outside scope.

## 2. Actors and external systems

| Actor | Responsibility |
|---|---|
| Guest Visitor | Browses, filters and views centre information without saved personalisation |
| Parent | Manages children and receives persistent matching, ranking, comparison and messaging |
| Centre Applicant | Submits a tuition-centre account and verification application |
| Centre Administrator | Maintains one or more approved centre listings and responds to parents |
| System Administrator | Reviews centre registrations and manages local application accounts |
| Identity Provider | Performs authentication, password and session management |
| Places Provider | Supplies place discovery and public place details |
| Routing Provider | Supplies travel estimates for requested transport modes |

## 3. Conventions

`FR` identifies functional requirements and `NFR` identifies quality requirements. All
requirements use **must**. “Delete account” means removing or deactivating the local
application account according to the audit-retention policy; external passwords remain under
the Identity Provider. Data terms are defined in `02-data-dictionary.md`.

## 4. Functional requirements

### FR-1 Account registration

- **FR-1.1** The system must allow a Guest Visitor to register a Parent account through the Identity Provider.
- **FR-1.2** The system must allow a Centre Applicant to register through the Identity Provider and submit a centre registration containing legal/display name, place, contact person, business contact details and supporting evidence.
- **FR-1.3** A submitted centre registration must create or link a local `CENTRE_APPLICANT` account with `PENDING_VERIFICATION` status and must not grant Centre Administrator, listing-edit or messaging access before approval.
- **FR-1.4** The system must create or link at most one local account for each provider identity and requested account role; approval must promote the same centre-side account rather than create a duplicate.
- **FR-1.5** The system must not collect or store an Identity Provider password.

### FR-2 Login, logout and role routing

- **FR-2.1** The system must allow each registered actor, including a pending or rejected Centre Applicant, to log in through the Identity Provider.
- **FR-2.2** After login, the system must enable only functions authorised for the account role and status.
- **FR-2.3** The system must return a user to the protected function that caused the login prompt when authorised.
- **FR-2.4** The system must route a pending or rejected Centre Applicant to registration status instead of centre-management functions.
- **FR-2.5** The system must allow an authenticated user to log out.
- **FR-2.6** The system must display a recoverable error when authentication fails.

### FR-3 Guest-access boundary

- **FR-3.1** A Guest Visitor must be able to browse, search, filter and view centre details.
- **FR-3.2** Guest filters must be transient and may contain location, academic level, subject, maximum displayed fee and verification status.
- **FR-3.3** Child profiles, saved preferences, personalised feasibility matching, ranking, shortlisting, comparison and messaging must require a Parent account.
- **FR-3.4** The system must prompt a Guest Visitor to register or log in when a protected function is requested.

### FR-4 Browse and filter centres

- **FR-4.1** The system must show candidate centres as markers on an interactive map.
- **FR-4.2** The map must use device location when permitted and otherwise default to Singapore centre at 1.3521 N, 103.8198 E.
- **FR-4.3** A user must be able to pan, zoom and search by place name or six-digit Singapore postal code.
- **FR-4.4** The system must request up to 50 centres within five kilometres of the active map centre from the Places Provider.
- **FR-4.5** The system must apply supplied guest filters without saving them to an account.
- **FR-4.6** A selected marker must show centre name, distance, rating and verification badge when applicable.
- **FR-4.7** The system must distinguish provider-discovered unverified centres from administrator-approved verified centres.
- **FR-4.8** The system must show a no-results message and permit filters or location to be changed.

### FR-5 View centre details

- **FR-5.1** The detail view must show provider name, address, telephone, rating, review count and opening hours with provider attribution.
- **FR-5.2** Where project listing data exists, the view must show verification status, academic levels, subjects, fees and recurring session timetable.
- **FR-5.3** Each session row must contain day, start time, end time, subject and level.
- **FR-5.4** The view must offer an external-map action.
- **FR-5.5** An authenticated Parent must be able to request messaging only when the centre is `VERIFIED` and messaging is enabled.
- **FR-5.6** Provider failure must not remove available project-owned listing data and must provide Retry.

### FR-6 Manage child profiles

- **FR-6.1** A Parent must be able to create, view, select, edit and delete multiple Child Profiles.
- **FR-6.2** A Child Profile must contain a name, one level from Primary 1 through Secondary 5 and at least one supported subject.
- **FR-6.3** Child Profiles must persist across sessions and be visible only to their owning Parent.
- **FR-6.4** Deleting a profile must require confirmation.

### FR-7 Manage parent search and ranking preferences

- **FR-7.1** A Parent must be able to save one Search Preferences record per Child Profile.
- **FR-7.2** Preferences must contain one subject from the child profile, a monthly budget of SGD 50–2,000, at least one weekly availability slot and at least one preferred region.
- **FR-7.3** Each availability slot must end after it starts and must not overlap another slot on the same day.
- **FR-7.4** A Parent may supply an exact origin, travel buffer of 0–60 minutes and maximum preferred-mode journey of 5–120 minutes.
- **FR-7.5** A Parent must select one or more transport modes from `DRIVING`, `PUBLIC_TRANSIT`, `WALKING` and `CYCLING` and designate one selected mode as preferred.
- **FR-7.6** A Parent must be able to order the ranking priorities `TRAVEL_TIME`, `RATING` and `FEE`, without duplicates.
- **FR-7.7** Preferences and ranking priorities must persist across sessions.

### FR-8 Find and rank matching centres

- **FR-8.1** The system must evaluate candidates using FR-30 for the selected Child Profile and Search Preferences.
- **FR-8.2** When an exact origin exists, the system must request one travel estimate per selected transport mode for each candidate at the relevant session day and start time.
- **FR-8.3** The preferred transport mode must be used for the maximum-travel feasibility condition and travel-ranking criterion.
- **FR-8.4** One unavailable mode must not prevent available estimates for other modes from being displayed.
- **FR-8.5** A candidate must match when at least one session passes every applicable condition.
- **FR-8.6** The system must separate matching and non-matching candidates and give each non-match the first applicable FR-31 reason.
- **FR-8.6.1** When `verificationOnly` is selected, an unverified candidate must be placed in the non-matching section with `CENTRE_NOT_VERIFIED` as its first applicable reason.
- **FR-8.7** Each match must show its compatible session, fee, region, rating, verification status and all available selected-mode travel estimates.
- **FR-8.8** Matches must be ordered lexicographically using the Parent's FR-32 priority order.
- **FR-8.9** Each result must explain which ordered criteria determined its position.
- **FR-8.10** The system must retain counts and the child/preference context used for the evaluation.
- **FR-8.11** Missing profiles, invalid preferences, provider failures and zero matches must produce recoverable messages.

### FR-9 Message verified centres

- **FR-9.1** A Parent must be able to start a Conversation with a verified centre from Centre Details or Match Results.
- **FR-9.2** The first message must identify the Parent, selected child, requested subject and optional Session without exposing information about another child.
- **FR-9.3** A Parent must be able to view their Conversations, send subsequent messages and see read/delivery status where available.
- **FR-9.4** An approved Centre Administrator must be able to view and respond to Conversations addressed to a centre they manage.
- **FR-9.5** Pending or rejected Centre Applicants, suspended Centre Administrators, and administrators without an active Verified centre assignment must not send or receive centre-side application messages.
- **FR-9.6** Messages must be retained with sender and timestamp and must not be edited after sending.

### FR-10 Manage shortlist

- **FR-10.1** A Parent must be able to add or remove centres from a persistent Shortlist from details or results.
- **FR-10.2** A centre must occur at most once and the Shortlist must contain at most ten centres.
- **FR-10.3** The system must display clear empty, duplicate and capacity states.

### FR-11 Compare shortlisted centres

- **FR-11.1** Only a Parent must be able to compare two to four shortlisted centres.
- **FR-11.2** Comparison must show fee, region, compatible sessions, subjects, levels, rating, verification and matching verdict.
- **FR-11.3** When an origin exists, comparison must show available travel time for every selected transport mode and effective preferred-mode time.
- **FR-11.4** The view must identify lowest fee, highest rating and shortest time for each displayed transport mode.
- **FR-11.5** A Guest Visitor requesting comparison must be prompted to register or log in.

### FR-12 Review centre registration

- **FR-12.1** A System Administrator must be able to list and inspect pending centre registrations and their evidence.
- **FR-12.2** The administrator must approve or reject a pending registration and must record a reason.
- **FR-12.3** Approval must set the Centre Registration to `APPROVED`, promote its Centre Applicant to an active Centre Administrator, create the centre assignment, activate the listing, set centre verification to `VERIFIED`, and enable authorised profile maintenance.
- **FR-12.4** Rejection must retain the reason and allow the applicant to submit corrected information.
- **FR-12.5** Every decision must record reviewer and timestamp and must create an in-application notification for the applicant.

### FR-13 Maintain verified centre profile

- **FR-13.1** An active Centre Administrator must be able to view and update only active Verified centres assigned to their account.
- **FR-13.2** Editable data must include display description, contact channels, academic levels, subjects, monthly fees, messaging availability and recurring Sessions.
- **FR-13.3** Session end must follow start, and duplicate or overlapping sessions for the same level and subject must be rejected.
- **FR-13.4** Listing changes must record editor and timestamp and become available to matching after successful validation.
- **FR-13.5** A suspended Centre Administrator or pending/rejected Centre Applicant must have read-only access to the applicable registration/status page.

### FR-14 System-administrator account management

- **FR-14.1** A System Administrator must be able to list, search and view local Parent, Centre Administrator and System Administrator accounts.
- **FR-14.2** A System Administrator must be able to add/invite, update, suspend, reactivate and remove a local account after confirmation.
- **FR-14.3** Administrative changes must not reveal, set or modify Identity Provider passwords.
- **FR-14.4** The system must prevent an administrator from removing or suspending the final active System Administrator.
- **FR-14.5** Every administrative account action must record actor, target, action, reason and timestamp.
- **FR-14.6** Registration decisions must also create an immutable audit entry and an in-application notification for the applicant.

## 5. Matching and ranking rules

**FR-30 — Feasibility.** A Session matches when it fits an availability slot, teaches the
child's level and selected subject, belongs to a preferred region, does not exceed budget,
and—when an exact origin exists—its preferred-mode travel time plus buffer does not exceed
the maximum. When `verificationOnly` is selected, the candidate must also be `VERIFIED`.
Verification is otherwise displayed and controls messaging without being a match condition.

**FR-31 — First failure order.** `TIME_SLOT_UNAVAILABLE`, `LEVEL_NOT_OFFERED`,
`SUBJECT_NOT_OFFERED`, `REGION_NOT_PREFERRED`, `OVER_BUDGET`, `CENTRE_NOT_VERIFIED`,
`PREFERRED_MODE_TRAVEL_UNAVAILABLE`, then `TRAVEL_TIME_EXCEEDED`.

**FR-32 — Priority ranking.** The system compares matching centres using the Parent's
ordered priorities. `TRAVEL_TIME` means lower effective preferred-mode time, `RATING` means
higher provider rating, and `FEE` means lower monthly fee. Ties move to the next priority,
then centre name ascending. A criterion with unavailable data is placed after available
values for that criterion.

## 6. Non-functional requirements

### NFR-1 Usability and accessibility

- Responsive mobile/desktop pages must not require horizontal page scrolling, except deliberate comparison tables with an accessible alternative.
- Forms must place validation beside the relevant field and communicate status using text rather than colour alone.
- Fees must use SGD and times must show AM/PM consistently.

### NFR-2 Security and privacy

- All traffic must use HTTPS and provider secrets must remain server-side.
- Role and ownership checks must be enforced server-side for every protected operation.
- Parents must access only their children, shortlist and conversations; Centre Administrators only assigned centres and conversations; System Administrators only authorised administrative data.
- Child details included in messaging must be minimised and visible to the Parent before sending.
- Administrative and verification actions must be auditable.

### NFR-3 Reliability

- Saved accounts, profiles, preferences, listings, messages and shortlist must survive refresh and later login.
- Failure of one external provider or transport mode must not disable unrelated functions.
- External failures must provide a clear retry or fallback state.

### NFR-4 Maintainability

- Identity, Places and Routing Providers must be accessed through replaceable interfaces.
- Feasibility and ranking rules must each have one reusable implementation.
- Role permissions and account statuses must use central policy definitions.
- Source and generated deliverables must remain in the team repository.

## 7. Assumptions and constraints

| ID | Statement |
|---|---|
| A-01 | Provider-discovered centres may exist without a claimed internal listing and are shown as unverified. |
| A-02 | Synthetic data may seed fees and Sessions until verified Centre Administrators maintain them. |
| A-03 | Routing-mode availability varies; unavailable values are shown rather than fabricated. |
| A-04 | One Centre Administrator may be assigned to one or more centres only after approval. |
| A-05 | The course prototype does not establish legal accreditation; “Verified” only means the submitted centre account was approved in this application. |
| C-01 | Authentication and passwords remain delegated to an Identity Provider. |
| C-02 | The system is a responsive web application. |
