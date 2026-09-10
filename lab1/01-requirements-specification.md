# TuitionFinder SG — SRS

Software Requirements Specification

for

TuitionFinder SG

Version 1.3 — Lab 1

Prepared by SC2006 Project Team

NTU SC2006 Software Engineering

10 September 2026

Table of Contents

1  Introduction

1.1  Purpose

1.2  Document Conventions

1.3  Intended Audience and Reading Suggestions

1.4  Product Scope

1.5  References

2  Overall Description

2.1  Product Perspective

2.2  Product Functions

2.3  User Classes and Characteristics

2.4  Operating Environment

2.5  Design and Implementation Constraints

2.6  User Documentation

2.7  Assumptions and Dependencies

3  External Interface Requirements

3.1  User Interfaces

3.2  Hardware Interfaces

3.3  Software Interfaces

3.4  Communications Interfaces

4  System Features

4.1  Account Registration

4.2  Authentication and Access Control

4.3  Map Based Centre Discovery

4.4  Centre Information

4.5  Child Profile Management

4.6  Search Preference Management

4.7  Tuition Centre Matching

4.8  Shortlist Management

4.9  Centre Comparison

4.10  Tuition Centre Registration

4.11  Tuition Centre Profile Management

4.12  Parent and Approved Centre Messaging

4.13  Transport Mode Comparison

4.14  Search Result Ranking

4.15  Administrator Account Management

4.16  Administrator Review of Centre Registrations

5  Other Nonfunctional Requirements

5.1  Performance Requirements

5.2  Safety Requirements

5.3  Security Requirements

5.4  Software Quality Attributes

5.5  Business Rules

6  Other Requirements

6.1  Data Requirements

6.2  Localisation and Display

6.3  Data Provenance

Appendix A: Glossary

Appendix B: Analysis Models

Appendix C: To Be Determined List

Revision History

| Name | Date | Reason for Changes | Version |
| --- | --- | --- | --- |
| SC2006 Project Team | 5 Sep 2026 | Converted Lab 1 notes into the supplied SRS template | 1.1 |
| SC2006 Project Team | 5 Sep 2026 | Restored unique hierarchical requirement identifiers; aligned priority scheme with the use-case specification; made performance and quality requirements verifiable; corrected user classes, assumptions and template headings | 1.2 |
| SC2006 Project Team | 10 September 2026 | Added tuition-centre registration and approval, centre profile editing, parent messaging, transport comparison and ranking, administrator account management, and explicit guest access limits; synchronised diagrams and traceability. Aligned the diagrams with current IDs and administrator actions. | 1.3 |

# 1  Introduction

## 1.1  Purpose

This document specifies the software requirements for TuitionFinder SG, a mobile-first web application that helps parents identify tuition centres suitable for a selected child. It defines the product context, interfaces, system features, quality expectations, business rules, data needs and analysis models for the Lab 1 project baseline.

## 1.2  Document Conventions

The document follows the supplied SRS template. Requirements use shall and stable group.number identifiers. Functional groups 1–9 correspond to Sections 4.1–4.9; new functional groups 15–21 correspond to Sections 4.10–4.16. Groups 10–14 retain their existing meanings in Sections 5.1–5.5. Priority is High, Medium or Low, consistent with the use-case forms. Existing identifiers are retained even when their wording is refined. This revision is the Lab 1 analysis baseline.

## 1.3  Intended Audience and Reading Suggestions

The intended readers are the project team, lab assessors, developers, testers and interface designers. Readers seeking context should begin with Sections 1 and 2. Developers and testers should then read the interfaces in Section 3, the feature behaviour in Section 4, and the quality and business constraints in Sections 5 and 6. Appendix A defines domain language, while Appendix B provides analysis models.

## 1.4  Product Scope

TuitionFinder SG supports guest centre search and viewing; Parent accounts with child profiles, saved preferences, explained matching and ranking, shortlists, centre and transport-mode comparison, and messaging with approved centres; tuition-centre accounts with registration and profile/timetable maintenance; and System Administrator account management and registration decisions. Centre registration starts PENDING. A centre becomes effectively approved only after review and while its managing account remains active.

Lesson booking, payment, new user-authored reviews, and automated guarantees of educational quality remain outside scope. Provider ratings are attributed external information. A centre advertises monthly fees; a Parent supplies a budget constraint.

## 1.5  References

• TuitionFinder_SG_Data_Dictionary.docx, version 1.4; TuitionFinder_SG_Use_Cases.docx, version 1.3; TuitionFinder_SG_AI_Critique.docx, version 1.3 revision addendum, all in completed-documents.

• Editable Excalidraw files accompany the documents. Rendered diagrams are embedded in the Word and PDF reports.

• Static UI screens and interaction variants are in completed-documents/ui-mockups. The Initial Dialog Map describes their navigation and guards.

• Karl E. Wiegers, Software Requirements Specification Template, supplied as SRS_Template.doc; supplied UseCase_Template.doc.

# 2  Overall Description

## 2.1  Product Perspective

TuitionFinder SG is a self-contained responsive web application. It maintains role-based accounts, Parent-owned search data, approved centre-managed offering data, registrations, private conversations and administrative audit history. Public imported/curated centre records remain distinguishable from approved listings. Identity, Places and Routing Providers are external supporting services accessed through replaceable interfaces.

## 2.2  Product Functions

• Public centre search, map browsing, transient filters and centre-detail viewing.

• Parent registration, role-aware authentication and session termination through the Identity Provider.

• Parent-owned Child Profiles, saved Search Preferences, explained matching and ordered result priorities.

• Parent-only Shortlist, two-to-four-centre comparison and comparison of car, bus, public-transport and walking journey times.

• Private Parent-initiated messaging with effectively approved centres and centre replies.

• Centre registration, application status, private draft editing and approved offering/profile updates.

• Administrator viewing, adding, updating and removing accounts; suspension/reactivation; controlled role and ownership changes.

• Administrator approval/denial of centre registrations with decision reasons and audit history.

## 2.3  User Classes and Characteristics

Guest Visitor. Unauthenticated access state limited to public search/filtering and centre viewing, with login and registration entry points. No guest account record is stored.

Parent. ACTIVE authenticated PARENT account owning child profiles, preferences, matching/ranking, a Shortlist, comparison and private conversations.

Tuition Centre Representative. ACTIVE TUITION_CENTRE account that submits registration, views its status and edits its own centre draft/profile. Approval additionally enables publication, the badge and replies to Parent conversations. It also has public search/view access, without acquiring Parent or System Administrator permissions.

System Administrator. ACTIVE SYSTEM_ADMIN account that manages accounts and decides centre registrations. There is no public administrator sign-up. Account administration does not confer Parent child-profile or message-content access.

The Identity, Places and Routing Providers are supporting software services, not human user classes. The permission matrix below applies to protected requests as well as visible controls.

| Capability | Guest | Parent | Tuition centre | System Administrator |
| --- | --- | --- | --- | --- |
| Search/filter public centres; view details | Yes | Yes | Yes | Yes |
| Child profiles, saved preferences, matching and ranking | No | Own records | No | No |
| Shortlist, centre and transport comparison | No | Own records | No | No |
| Start a conversation with an approved centre | No | Yes | No | No |
| Read/reply to a centre conversation | No | Participant only | Approved owned centre only | No |
| Submit registration; view draft/status | Sign-up entry only | No | Own submission | Review access |
| Edit centre profile and timetable | No | No | Owned centres | Ownership administration only |
| View/add/update/remove accounts | No | No | No | Yes |
| Approve or deny centre registrations | No | No | No | Yes |

## 2.4  Operating Environment

The product operates in a current standards-compliant web browser on mobile and desktop devices. It requires network access over HTTPS to configured external providers. No client-side installation is required. Device location may be used with permission, but the product remains usable when location access is declined.

## 2.5  Design and Implementation Constraints

• Authentication and password handling shall be delegated to an external Identity Provider.

• The user interface shall be implemented as a responsive, mobile-first web application.

• Identity, places and routing integrations shall be isolated behind replaceable application interfaces.

• API credentials shall not be embedded in client-side source code.

• The prototype may use a curated or synthetic dataset for academic levels, subjects, sessions, regions and fees.

## 2.6  User Documentation

The project documentation comprises this SRS, a separate use-case specification, a use-case diagram, a data dictionary and low-fidelity user-interface mockups. Together these artifacts provide the behavioural, data and interaction guidance needed for implementation and testing.

## 2.7  Assumptions and Dependencies

The Places Provider has sufficient Singapore coverage; available curated or synthetic records can provide public discovery and prototype offerings when live coverage is missing.

Approved centres can supply their fees, subjects, levels and timetables. Until sufficient centres register, curated/synthetic offerings remain explicitly attributed; missing values never silently satisfy a filter.

Routing mode support is provider-dependent, especially BUS-only routing. Unsupported modes are shown as Unavailable, never silently replaced. If routing fails while an origin is active, applicable primary-mode travel checks fail with an explanation; the Parent may explicitly remove the origin to search without travel filtering.

Parents express acceptable lessons as recurring weekly intervals and search for one selected child at a time. All relevant journey and lesson times use Asia/Singapore.

An administrator manually checks the submitted business and representative information before approval. The badge describes that review rather than a guarantee of educational quality.

Provider outages produce recoverable states and do not delete locally accepted changes. The Identity Provider supports invitation and identity linking for administrator-created accounts.

# 3  External Interface Requirements

## 3.1  User Interfaces

The responsive interface provides public map search and centre details, Parent and centre registration/login, Child Profiles, Search Preferences with modes and priorities, matching results, Shortlist, centre/transport comparison, a participant inbox, a centre dashboard, administrator account management and registration review.

Parent views keep the selected child and active preferences visible. Guest views explain registration-required actions. Centre views clearly distinguish pending, approved and denied states; denied registrations show the decision reason and resubmission action. Administrator views show role/status filters, confirmation for sensitive account changes, submitted evidence and approval/denial reasons.

Validation appears beside the affected input; provider requests show loading and recovery states. Status uses text or icons as well as colour. The mockup gallery provides the corresponding screens and requirement references.

## 3.2  Hardware Interfaces

No dedicated hardware interface is required. Through the browser, the application may request device location. If permission is denied or location is unavailable, the map uses the default geographic centre of Singapore.

## 3.3  Software Interfaces

Identity Provider. Registration, authentication, session termination, invitations and verified identity linking. Passwords remain with the provider; the application authorises local account roles and states.

Places Provider. Public centre locations and live names, addresses, ratings/review counts, contacts and opening hours, with attribution.

Routing Provider. Origin/destination coordinates, selected mode and relevant Session arrival time; returns a journey duration or a mode-specific unavailability outcome. BUS means bus-only with walking access; PUBLIC_TRANSPORT may include rail.

Application persistence. Accounts, Parent-owned data, published centre profiles and Sessions, private drafts, registration snapshots/decisions, conversations/messages and append-only administrative audit entries.

Curated/synthetic dataset. Attributed prototype offerings and public listings where centre-managed data is not available.

## 3.4  Communications Interfaces

All application traffic uses HTTPS. Provider-specific request formats remain behind replaceable interfaces. Routing requests contain only the necessary coordinates, mode and journey time, excluding child names and account/message data. Messaging occurs inside the application; accepted messages carry server timestamps and retry keys. Registration status and decisions are available in the applicant dashboard; no email, SMS or push-notification service is required by this baseline.

# 4  System Features

Each system feature follows the supplied Description and Priority, Stimulus/Response Sequences, and Functional Requirements pattern. Existing feature groups 1–9 and quality/business groups 10–14 retain their identifiers. New features 4.10–4.16 use groups 15–21.

## 4.1  Account Registration

### 4.1.1  Description and Priority

Allows a Guest Visitor to create or link a Parent account through the configured Identity Provider. Priority: High.

### 4.1.2  Stimulus/Response Sequences

1. The Guest Visitor selects Create account.

2. The application transfers the visitor to the Identity Provider.

3. The provider confirms a successful registration.

4. The application creates or links the Parent account and opens the authenticated experience.

### 4.1.3  Functional Requirements

1.1  The system shall allow a Guest Visitor to begin registration through the Identity Provider.

1.2  After the provider confirms Parent registration, the system shall create or link exactly one PARENT account to the provider identity; tuition-centre registration shall follow requirements 15.1 to 15.8 and administrator creation shall follow 20.2 and 20.10.

1.3  The system shall not collect or store the password used by the external provider.

1.4  If registration is cancelled, rejected or unavailable, the system shall return to the public application and show a safe error with a retry option.

## 4.2  Authentication and Access Control

### 4.2.1  Description and Priority

Starts and ends sessions and enforces public, Parent, centre-owner and administrator permissions, account state and effective approval. Priority: High.

### 4.2.2  Stimulus/Response Sequences

1. A visitor selects Log in or requests a restricted function.

2. The Identity Provider authenticates the visitor.

3. The application verifies account state and role, then opens an authorised requested view or explains denied access.

4. When the authenticated user selects Log out, the application ends the provider session and returns to public browsing.

### 4.2.3  Functional Requirements

2.1  The system shall allow a Guest Visitor to log in through the Identity Provider.

2.2  The system shall enable a restricted function only after authenticating an ACTIVE account and verifying its required role, ownership and, where relevant, effective centre approval.

2.3  The system shall allow a Parent, tuition-centre representative or System Administrator to log out and end the application session through the Identity Provider.

2.4  Guest Visitors shall be allowed only public centre search, filtering, map browsing and centre-information viewing, together with entry points to registration and login; guest search criteria shall be transient.

2.5  Child Profile management, saved Search Preferences, personalised matching and ranking, the Shortlist, centre and transport-mode comparison, and initiation of messaging shall require an ACTIVE authenticated Parent.

2.6  When a Guest Visitor requests a restricted function, the system shall request authentication and return to that function only if the authenticated account has the required role; an authenticated account with a different role shall receive an access-denied explanation.

2.7  If authentication fails or the provider is unavailable, the system shall display an error and a retry action.

2.8  The system shall apply the role, ownership, approval and account-state rules on every protected server operation, including requests made directly without using the interface.

2.9  An INVITED account shall complete its identity link before receiving role access; SUSPENDED and REMOVED accounts shall receive no authenticated application access.

## 4.3  Map Based Centre Discovery

### 4.3.1  Description and Priority

Lets a user explore tuition centres geographically and select a centre for more information. Priority: High.

### 4.3.2  Stimulus/Response Sequences

1. The user opens the map.

2. The application selects an initial map centre from device location or the Singapore default.

3. The application requests centres for the current area and displays markers.

4. The user pans, zooms or searches for another location, and the application refreshes the visible results.

### 4.3.3  Functional Requirements

3.1  The system shall display Tuition Centres as markers on an interactive map.

3.2  When location permission is granted, the system shall centre the map on the device location.

3.3  When device location is unavailable or permission is refused, the system shall centre the map at 1.3521 N, 103.8198 E.

3.4  The system shall allow the user to pan and zoom the map.

3.5  The system shall accept a place name or six-digit Singapore postal code and recenter on the selected result.

3.6  The system shall request Tuition Centres within five kilometres of the current map centre.

3.7  The system shall display no more than 50 markers for the results of one search.

3.8  When a marker is selected, the system shall show the centre name, provider rating and straight-line distance from the map centre rounded to one decimal kilometre.

3.9  When no centres are returned, the system shall state that no tuition centres were found in the selected area.

3.10  If the Places Provider fails, the system shall retain the current map state and offer a retry action.

3.11  The system shall allow a guest to filter public centres by keyword, academic level, subject, region and maximum monthly fee without creating a profile or saving preferences; missing offering values shall fail an explicitly requested filter and be labelled unavailable.

3.12  The system shall show effective Approved centre status in public results while allowing unregistered provider or curated listings to remain discoverable without that badge; private application drafts shall not appear in public searches.

## 4.4  Centre Information

### 4.4.1  Description and Priority

Presents available live provider information, approved centre-managed or curated offerings and effective approval status for a selected public centre. Priority: High.

### 4.4.2  Stimulus/Response Sequences

1. The user selects a centre.

2. The application requests live details and retrieves approved centre-managed or curated offerings.

3. The application presents all available information with clear source attribution.

4. The user may open the centre in an external map application.

### 4.4.3  Functional Requirements

4.1  The system shall display the selected centre’s name, full address, telephone number, rating, review count and opening hours when supplied by the Places Provider.

4.2  The system shall display the centre's academic levels and subjects from its approved centre-managed profile or the attributed curated project dataset.

4.3  The system shall display the Session timetable with day, start time, end time and subject.

4.4  The system shall display the monthly fee in Singapore dollars.

4.5  Provider-supplied information shall be labelled with its source.

4.6  If live centre information cannot be retrieved, the system shall label it temporarily unavailable while retaining available approved centre-managed or project-maintained information.

4.7  The system shall provide an action that opens the selected centre in an external map application.

4.8  The system shall display an Approved centre — registration reviewed badge only when the centre has a valid approved registration and an ACTIVE managing account; all other public listings shall be labelled Not approved on this platform.

4.9  The system shall show Message centre to an authenticated Parent for an approved centre, show an authentication entry point to guests, and explain when centre approval makes messaging unavailable.

4.10  The system shall distinguish live provider data, approved centre-managed offerings and curated or synthetic project data, including their available update timestamps.

## 4.5  Child Profile Management

### 4.5.1  Description and Priority

Allows a Parent to maintain the minimum academic information needed to search for each child. Priority: High.

### 4.5.2  Stimulus/Response Sequences

1. The Parent opens Child Profiles.

2. The Parent creates or edits a profile and enters the child’s name, academic level and subjects.

3. The application validates and saves the profile.

4. The Parent selects a profile for searching or confirms deletion of an existing profile.

### 4.5.3  Functional Requirements

5.1  The system shall allow a Parent to create, view and edit multiple Child Profiles.

5.2  Each Child Profile shall contain a non-empty name, one academic level and at least one subject.

5.3  The available academic levels shall range from Primary 1 through Secondary 5.

5.4  The subject choices shall use the supported Subject list in the data dictionary.

5.5  The system shall allow the Parent to select one Child Profile for searching.

5.6  The system shall persist Child Profiles across sessions.

5.7  The system shall require confirmation before deleting a Child Profile.

5.8  A Parent shall be able to access only Child Profiles belonging to that Parent; administrator account management shall not grant access to child-profile content.

## 4.6  Search Preference Management

### 4.6.1  Description and Priority

Captures and stores the academic, schedule, location, budget and optional journey constraints used for a selected child. Priority: High.

### 4.6.2  Stimulus/Response Sequences

1. The Parent opens Search Preferences for the selected child.

2. The Parent chooses a subject, budget, weekly availability and preferred regions.

3. The Parent may add an exact starting location, travel buffer and maximum journey time.

4. The application validates and saves the preferences.

### 4.6.3  Functional Requirements

6.1  The system shall store one Search Preference set for each Child Profile.

6.2  The system shall require one subject already present in the selected Child Profile.

6.3  The monthly budget shall be between 50 and 2,000 Singapore dollars, inclusive.

6.4  The system shall require one or more acceptable weekly time slots, each containing a day, start time and end time.

6.5  The system shall require at least one preferred region from North, South, East, West and Central.

6.6  The system shall accept an optional exact starting location.

6.7  When an exact starting location is present, the travel buffer shall be from 0 to 60 minutes and the maximum journey time shall be from 5 to 120 minutes.

6.8  A time slot shall end after it starts and shall not overlap another slot on the same day.

6.9  The system shall persist valid Search Preferences across sessions.

6.10  A Parent shall be able to access only Search Preferences belonging to that Parent’s Child Profiles.

6.11  When an exact origin is supplied, the system shall save one primary transport mode from CAR, BUS, PUBLIC_TRANSPORT and WALKING, defaulting to PUBLIC_TRANSPORT until the Parent selects another mode.

6.12  The system shall save a comparison set of two to four distinct transport modes including the primary mode, defaulting to PUBLIC_TRANSPORT, CAR and BUS, and the ordered ranking priorities defined in requirements 19.1 to 19.7.

## 4.7  Tuition Centre Matching

### 4.7.1  Description and Priority

Evaluates candidate centres for the selected child and preferences, separates matches from non-matches, and explains the result. Priority: High.

### 4.7.2  Stimulus/Response Sequences

1. The Parent requests a search for the selected Child Profile.

2. The application gathers candidate centres and optional journey estimates.

3. The application evaluates schedule, level, subject, region, budget and applicable journey constraints.

4. The application displays matching and non-matching centres with reasons and lets the Parent reorder results.

### 4.7.3  Functional Requirements

7.1  The system shall evaluate every centre in the active map or location-search area as a candidate.

7.2  A centre shall match when at least one Session fits a selected weekly time slot and the centre satisfies the selected academic level, subject, preferred region and budget.

7.3  When an exact starting location is present, the system shall request a journey estimate in the selected primary transport mode for the relevant compatible Session day and arrival time.

7.4  Effective journey time shall equal the provider estimate plus the selected travel buffer and shall not exceed the selected maximum.

7.5  If a required primary-mode journey estimate is unavailable, the system shall mark that candidate as non-matching for unavailable travel information after checking earlier failure conditions, and continue evaluating other candidates; another mode shall not silently replace it.

7.6  For a non-matching centre, the system shall display the first applicable reason in this order: time slot, academic level, subject, preferred region, budget, maximum journey time, or unavailable journey information.

7.7  Matching and non-matching candidates shall appear in separate visual sections.

7.8  Each match shall show the compatible Session, monthly fee, region and selected availability slot.

7.9  When journey information is available, each match shall also show the primary mode, provider estimate, effective journey time, relevant Session and exact starting location used.

7.10  Each non-match shall show one plain-language explanation; an exceeded journey limit shall state the number of whole minutes over the limit.

7.11  The initial result order shall follow the default priorities in requirement 19.7 and any later saved Parent priorities shall take precedence.

7.12  The Parent shall be able to rank each result section by an ordered choice of journey time, provider rating and monthly fee under requirements 19.1 to 19.8.

7.13  The system shall show the numbers of matching and non-matching candidates and the Child Profile and preferences used.

7.14  If a Child Profile is not selected or preferences are missing or invalid, the system shall identify the required action and link to the relevant view.

7.15  If no candidate matches, the system shall suggest changing time slots, preferred regions or budget.

7.16  For a centre with multiple Sessions, the system shall evaluate compatible subject-level Sessions independently; a match shall use the compatible Session with the shortest available primary-mode effective time when an origin exists, otherwise the earliest weekly Session, breaking remaining ties by Session identifier. Failure reasons shall be selected by successively retaining Sessions satisfying each applicable condition, so that all conditions pass for the same Session.

7.17  Matching results shall show the current provider rating when available, the effective Approved centre status, the primary mode when used, and the applied ranking priorities.

## 4.8  Shortlist Management

### 4.8.1  Description and Priority

Allows a Parent to save a limited set of centres for later review and comparison. Priority: High.

### 4.8.2  Stimulus/Response Sequences

1. The Parent selects the shortlist control on a centre.

2. The application checks for an existing entry and available capacity.

3. The application adds or removes the centre and persists the Shortlist.

4. The Shortlist view shows the saved centres and their latest information for the selected child.

### 4.8.3  Functional Requirements

8.1  The system shall allow a Parent to add a centre from search results or the centre-information view.

8.2  Each centre shall appear at most once in the Shortlist.

8.3  The Shortlist shall contain no more than 10 centres.

8.4  When the Shortlist is full, the system shall ask the Parent to remove a centre before adding another.

8.5  The system shall allow a Parent to remove a centre from the Shortlist.

8.6  Each entry shall show the centre name, monthly fee, latest matching result and journey time when available for the selected Child Profile.

8.7  The system shall persist the Shortlist across sessions.

8.8  When the Shortlist is empty, the system shall direct the Parent to add centres from search results or centre information.

8.9  A Parent shall be able to access only that Parent’s Shortlist.

## 4.9  Centre Comparison

### 4.9.1  Description and Priority

Provides a side-by-side comparison of selected shortlisted centres without changing saved data. Priority: Medium.

### 4.9.2  Stimulus/Response Sequences

1. The Parent selects two to four centres from the Shortlist.

2. The application retrieves current details and matching results for the selected child.

3. The application displays one centre per column and highlights the strongest comparable values.

### 4.9.3  Functional Requirements

9.1  The system shall allow a Parent to compare two to four shortlisted centres.

9.2  The comparison shall use one column for each selected centre.

9.3  The comparison shall show monthly fee, region, compatible Sessions, subjects, academic levels, attributed provider rating, Approved centre status and the latest matching result for the selected Child Profile.

9.4  When an exact origin is present, the comparison shall show the primary-mode journey estimate and effective time and offer comparison of at least two modes under requirements 18.1 to 18.8.

9.5  The system shall identify the lowest monthly fee, shortest available primary-mode journey time and highest available provider rating among the selected centres, excluding unavailable values from best-value highlights.

9.6  If fewer than two centres are selected, the system shall ask the Parent to select at least two centres.

9.7  The system shall enforce Parent-only comparison for direct requests as well as interface actions and shall reject selections of more than four centres or centres outside the requesting Parent's Shortlist.

## 4.10  Tuition Centre Registration

### 4.10.1  Description and Priority

Allows a tuition-centre representative to create a centre account through the Identity Provider and submit a registration for administrator review. Priority: High.

### 4.10.2  Stimulus/Response Sequences

1. The representative chooses Register a tuition centre and authenticates with the Identity Provider.

2. The representative supplies the centre details and evidence of authority to manage it.

3. The system validates the submission, records a PENDING registration and displays its status.

4. The representative views the administrator decision and, after denial, may correct the details and resubmit.

### 4.10.3  Functional Requirements

15.1  The system shall allow a Guest Visitor to select tuition-centre registration, authenticate through the Identity Provider and create or link one TUITION_CENTRE account to that provider identity.

15.2  The system shall require the centre name, business registration identifier, address, six-digit postal code, contact email and telephone, representative name, and evidence of the representative's authority to manage the centre.

15.3  The system shall validate required fields and check for an existing centre with the same provider place identifier or business identifier and address before accepting a registration; an existing listing shall be claimed through review rather than duplicated.

15.4  The system shall record each submitted registration as PENDING, preserve a snapshot of its submitted details and associate it with the submitting account and target centre.

15.5  The system shall allow the submitting centre account to view its own registration status, submission time and any decision reason; a pending or denied registration shall not enable an Approved centre badge or parent messaging.

15.6  The system shall allow a denied registration to be corrected and resubmitted as a new PENDING application while preserving the earlier decision; at most one application may be pending for a centre at a time.

15.7  The system shall publish a new centre listing and enable its Approved centre badge and messaging only after administrator approval and while its managing account is ACTIVE; an existing public provider or curated listing may remain visible without that badge.

15.8  The system shall prevent a public registrant from assigning an administrator role, assigning an approval status or taking ownership of a centre already managed by another account.

## 4.11  Tuition Centre Profile Management

### 4.11.1  Description and Priority

Allows a centre account to maintain its own offering details. A centre advertises fees; the parent's budget remains a separate search constraint. Priority: High.

### 4.11.2  Stimulus/Response Sequences

1. The centre representative opens the centre dashboard and selects an owned centre.

2. The representative edits contact details, monthly fee, levels, subjects and recurring lesson Sessions.

3. The system validates the changes and shows a preview.

4. The representative saves; approved listings update publicly, while unapproved submissions remain private drafts.

### 4.11.3  Functional Requirements

16.1  The system shall allow an ACTIVE tuition-centre account to view and edit only centres it owns or has submitted for registration.

16.2  The system shall allow the centre to maintain its description, contact details, opening hours, region, academic levels, subjects, monthly fee and Session timetable.

16.3  The system shall validate a non-negative monthly fee in Singapore dollars, supported regions, levels and subjects, and Sessions whose end time is later than their start time; each Session's level and subject shall occur in the centre's offered sets.

16.4  The system shall require at least one offered level, subject and valid Session before publishing a centre profile; unpublished drafts may be incomplete.

16.5  The system shall save valid offering and contact changes to an approved centre, record its update time and make them available to subsequent discovery, details, matching and comparison requests.

16.6  The system shall retain pending or denied centre edits as private drafts and shall not alter an already submitted registration snapshot; after denial the representative may submit the corrected draft for review.

16.7  The system shall require a new administrator review for changes to the centre's business identity, physical address or ownership; the last approved identity shall remain published until the change is approved, and ownership transfer shall be administered through account management.

16.8  The system shall not allow centre accounts to edit provider ratings or reviews, their own approval state, another centre's profile, or any parent-owned records.

16.9  The system shall reject invalid saves with field-specific messages and retain the entered draft; cancelling an edit shall leave the published profile unchanged.

## 4.12  Parent and Approved Centre Messaging

### 4.12.1  Description and Priority

Provides an in-application conversation between a registered Parent and an administrator-approved tuition centre. Priority: High.

### 4.12.2  Stimulus/Response Sequences

1. The Parent opens an approved centre and selects Message centre.

2. The system checks both accounts and the centre's current approval, then opens or creates their conversation.

3. The Parent sends a message; the system records it and updates the centre inbox.

4. The centre representative reads the conversation and replies; both participants can reopen their history.

### 4.12.3  Functional Requirements

17.1  The system shall allow only an ACTIVE authenticated Parent to initiate a conversation with a centre that currently has an Approved centre badge.

17.2  The system shall allow the ACTIVE account managing that approved centre to view its conversations and reply to the participating Parents.

17.3  The system shall keep at most one conversation per Parent and centre pair and shall reuse its existing history when Message centre is selected again.

17.4  The system shall accept plain-text messages of 1 to 2,000 characters after trimming whitespace and shall reject an empty or oversized message without sending it.

17.5  The system shall persist each accepted message with its conversation, sender and server timestamp, display messages chronologically, and expose unread state in the participants' inboxes.

17.6  The system shall restrict conversation and message access to the participating Parent and current authorised centre owner; account administration alone shall not grant access to message content.

17.7  The system shall recheck account status, ownership and effective centre approval on every send; when either account is suspended or removed or the centre is no longer approved, it shall block new messages and label the conversation unavailable for sending.

17.8  The system shall retain an unsent draft after a delivery failure and allow retry; a client-generated send key shall prevent the same retried message being stored twice.

17.9  The system shall offer a Parent login or registration action to guests requesting messaging and shall show why messaging is unavailable for an unapproved centre.

## 4.13  Transport Mode Comparison

### 4.13.1  Description and Priority

Allows a Parent to compare car, bus, public-transport and walking journey estimates for the same origin and relevant lesson arrival time. Priority: Medium.

### 4.13.2  Stimulus/Response Sequences

1. The Parent selects an exact origin and at least two transport modes.

2. The system retrieves estimates for each selected centre, Session and mode.

3. The system presents separate journey estimates and effective times for the selected modes.

4. The Parent may choose one mode for matching, which triggers fresh matching and ranking.

### 4.13.3  Functional Requirements

18.1  The system shall restrict transport-mode comparison to an ACTIVE authenticated Parent with an exact starting location and a selected centre or a comparison of two to four shortlisted centres.

18.2  The system shall offer CAR (driving), BUS (bus-only with walking access), PUBLIC_TRANSPORT (bus and/or rail with walking access) and WALKING, and shall allow selection of at least two distinct modes for comparison.

18.3  The system shall request each selected mode using the same origin, destination and relevant Session arrival time; all times shall use Asia/Singapore.

18.4  The system shall label each mode and display its provider journey estimate, the selected buffer and the effective journey time separately; it shall identify the shortest available effective time for each centre.

18.5  The system shall mark an unsupported mode, missing route, timeout or provider failure as Unavailable for that centre and mode, retain successful estimates, and never substitute a different mode without the Parent selecting it.

18.6  The system shall use only the saved primary transport mode to determine journey feasibility and travel-time ranking; viewing a faster alternative mode shall not silently change a centre's matching verdict.

18.7  The system shall allow the Parent to set one compared mode as the primary transport mode and shall recompute affected matching results and ordering after confirmation.

18.8  When an exact origin is absent, the system shall prompt the Parent to add one, make no routing request and continue to support non-travel centre comparison.

## 4.14  Search Result Ranking

### 4.14.1  Description and Priority

Lets a Parent choose an ordered list of ranking criteria while retaining the matching rules and explanations. Priority: Medium.

### 4.14.2  Stimulus/Response Sequences

1. The Parent chooses priorities from journey time, provider rating and monthly fee.

2. The system validates and saves the ordered criteria for the selected child.

3. The system orders matches and non-matches within their respective sections.

4. The results show the applied priorities and the values used to order each centre.

### 4.14.3  Functional Requirements

19.1  The system shall allow an ACTIVE authenticated Parent to choose and reorder a non-empty, duplicate-free list of priority criteria from TRAVEL_TIME, RATING and MONTHLY_FEE.

19.2  The system shall sort lexicographically in the chosen priority order: effective journey time ascending, provider rating descending, and monthly fee ascending; the monthly fee is the centre's advertised price and the saved budget remains a hard matching limit.

19.3  The system shall use the primary transport mode and the compatible Session selected for the matching result when applying travel-time ranking.

19.4  The system shall place missing or unavailable values after known values for the affected criterion, apply subsequent criteria to ties and use the stable centre identifier as the final tie-breaker.

19.5  The system shall enable TRAVEL_TIME only when an exact origin exists; when an origin is removed it shall remove that priority and use MONTHLY_FEE if the remaining list is empty.

19.6  The system shall persist the Parent's ranking priorities with the selected child's Search Preferences and display the applied priorities and available ranking values in matching results.

19.7  Until the Parent chooses priorities, the system shall order by TRAVEL_TIME then MONTHLY_FEE when an origin exists, or by MONTHLY_FEE otherwise; matches and non-matches shall remain in separate sections.

19.8  Changing ranking priorities shall change display order only and shall not change the matching verdict or the first failure reason for any candidate.

## 4.15  Administrator Account Management

### 4.15.1  Description and Priority

Enables a System Administrator to view, add, update and remove Parent, tuition-centre and administrator accounts, with auditable changes. Priority: High.

### 4.15.2  Stimulus/Response Sequences

1. The System Administrator opens Accounts and searches by account name, email, role or status.

2. The administrator views an account or chooses Add, Update, Suspend, Reactivate or Remove.

3. The system validates the action and requests confirmation for removal or privilege changes.

4. The system saves the change, enforces the revised access and records an audit entry.

### 4.15.3  Functional Requirements

20.1  The system shall allow only an ACTIVE authenticated SYSTEM_ADMIN account to list, search and view accounts of all supported roles, including their profile, role, status and associated centre-registration state.

20.2  The system shall allow the administrator to add an account by supplying its display name, contact email and role, issuing an Identity Provider invitation and storing the account as INVITED until the intended identity accepts it.

20.3  The system shall reject duplicate provider identity bindings or an outstanding invitation for the same contact email; creating a tuition-centre account shall not bypass centre-registration approval.

20.4  The system shall allow the administrator to update account display name and contact email, suspend or reactivate an account, and change its role after explicit confirmation and validation of any dependent records or centre ownership.

20.5  The system shall allow the administrator to remove an account after confirmation by marking it REMOVED and revoking application access; associated records and audit history shall remain referentially valid and inaccessible to the removed account.

20.6  The system shall enforce account suspension, removal and role changes on subsequent requests and invalidate application sessions; loss of an active centre owner shall immediately disable its Approved centre badge and new messaging.

20.7  The system shall prevent an administrator from removing or suspending their own account or removing, suspending or demoting the last ACTIVE administrator, and shall explain the rejected action.

20.8  The system shall record each successful account creation, update, status change, removal, role change or ownership transfer with the acting administrator, target account, action, timestamp and changed account metadata; passwords and message content shall not enter the audit log.

20.9  The system shall allow an administrator to initiate a centre ownership transfer only to an ACTIVE tuition-centre account through a new registration review of the new representative's authority; the prior owner shall remain in place until approval, and conflicting ownership or unresolved Parent-owned records shall block incompatible role changes.

20.10  The system shall provision the initial administrator through controlled deployment setup; subsequent administrators shall be added by an existing administrator, and no public sign-up path shall grant administrator access.

## 4.16  Administrator Review of Centre Registrations

### 4.16.1  Description and Priority

Allows a System Administrator to approve or deny submitted tuition-centre registrations and record a reasoned decision. Priority: High.

### 4.16.2  Stimulus/Response Sequences

1. The System Administrator opens the pending-registration queue.

2. The administrator reviews the submitted business details, representative evidence and any matching existing listing.

3. The administrator selects Approve or Deny and enters a decision reason.

4. The system saves the decision and audit record together, updates the applicant dashboard and applies the resulting centre access.

### 4.16.3  Functional Requirements

21.1  The system shall allow only an ACTIVE System Administrator to list pending registrations and view their submitted details, supporting evidence and previous decisions.

21.2  The system shall allow the administrator to approve or deny a PENDING registration after checking business identity, contact information, authority to manage the centre, duplicate listings and required offering data.

21.3  The system shall require a non-empty decision reason, record the deciding administrator and decision time, and make the outcome and reason visible to the submitting account.

21.4  Approval shall atomically set the registration to APPROVED, associate the approved centre with the authorised ACTIVE centre account, publish the approved profile or approved identity changes, and enable the Approved centre badge and parent messaging.

21.5  Denial shall set the registration to DENIED and shall not publish the submitted draft or grant approval, ownership or messaging; a previously approved unchanged profile shall retain its earlier approval unless its account is separately suspended or removed.

21.6  The system shall reject a second decision for an application already decided, a decision based on a stale application version, or approval involving conflicting ownership or an inactive applicant, and shall refresh the current state without partially applying a decision.

21.7  The system shall retain the decision history and an audit entry for each accepted decision; centre representatives shall not be able to modify these records.

21.8  The system shall describe the badge as Approved centre — registration reviewed, indicating an approved registration and active managing account without representing a guarantee of tuition quality or altering provider ratings.

# 5  Other Nonfunctional Requirements

## 5.1  Performance Requirements

10.1  The system shall display a loading indicator within 300 milliseconds of issuing an external provider request that has not yet returned.

10.2  The system shall keep the user interface responsive to input while external provider requests are pending.

10.3  The system shall display map markers for a completed centre search within 3 seconds of a change to the map area, for up to 50 markers, over a nominal broadband connection.

10.4  The system shall display matching results within 5 seconds of a search request, for up to 50 candidate centres, when no journey estimate is required.

10.5  When primary-mode journey estimates are required, the system shall display matching results within 15 seconds for up to 50 candidates; a transport comparison shall show completed estimates within 15 seconds for up to four centres and four selected modes under the same nominal broadband conditions.

10.6  The system shall abandon an individual journey request that has not returned within 10 seconds, mark only the affected centre, Session and mode as unavailable, and continue evaluating the remaining requests.

10.7  The system shall display a saved Child Profile, Search Preference set or Shortlist change within 1 second of the save being confirmed.

10.8  The system shall confirm a successfully stored message or account, centre-profile or registration-decision change within two seconds after server acceptance under nominal broadband conditions.

## 5.2  Safety Requirements

The application is not safety-critical and does not control physical equipment. The following requirements protect user data from unintended loss.

11.1  The system shall require explicit confirmation from the Parent before deleting a Child Profile.

11.2  A provider failure shall not delete or modify stored profiles, preferences, shortlists, centre drafts, registrations, accepted messages, account states or review decisions.

11.3  The system shall label as unavailable any field whose provider information could not be retrieved, rather than presenting a stale or empty value as current.

11.4  The system shall require explicit administrator confirmation before account removal, role changes or ownership transfers, and shall save each administrative decision and its audit entry atomically.

## 5.3  Security Requirements

12.1  All application traffic shall use HTTPS.

12.2  Authentication and password handling shall remain with the Identity Provider.

12.3  A Parent shall access only that Parent’s Child Profiles, Search Preferences and Shortlist.

12.4  API credentials shall not appear in client-side source code.

12.5  The Routing Provider shall receive only the origin and destination coordinates, selected mode and relevant journey time needed for the calculation, without child names, account identifiers or message content.

12.6  The system shall enforce role and record-ownership authorisation on the server and prevent direct-request access to private profiles, drafts, registration evidence and conversations by unauthorised accounts.

12.7  The system shall render message text and profile inputs as escaped text and shall never execute embedded markup or scripts.

12.8  The system shall restrict registration evidence to the applicant and active System Administrators; account listing privileges shall not expose passwords, provider secrets, child-profile content or private conversations.

## 5.4  Software Quality Attributes

13.1  Usability. The system shall present every view without horizontal page scrolling at viewport widths from 320 to 1920 pixels.

13.2  Usability. The system shall display each validation message adjacent to the input that caused it.

13.3  Usability. The system shall display every monetary value in Singapore dollars.

13.4  Usability. The system shall display every time of day in 12-hour form with an AM or PM suffix.

13.5  The system shall retain valid saved Child Profiles, Search Preferences including modes and ranking, Shortlists, centre profiles, registration decisions, account states and accepted messages across refreshes and new authenticated sessions.

13.6  Reliability. When an external provider request fails, the system shall present a recoverable state that offers a retry action.

13.7  Maintainability. The matching rules shall be implemented in a single reusable component that is invoked by every feature which classifies a candidate.

13.8  Maintainability. Each external provider shall be accessed only through a replaceable application interface.

13.9  Compatibility. The system shall run in a current standards-compliant web browser without additional client-side installation.

13.10  Accessibility. The system shall convey matching status and validation state by text or icon in addition to colour.

## 5.5  Business Rules

14.1  Guests may only search, filter and view public centres; Parent features require an ACTIVE Parent account, centre management requires the owning centre account, and account administration and registration decisions require an ACTIVE System Administrator.

14.2  One Child Profile is selected for a search at a time.

14.3  A Search Preference set belongs to one Child Profile.

14.4  A centre must satisfy every applicable matching condition for at least one Session to be classified as a match.

14.5  The first failed condition determines the explanation shown for a non-match.

14.6  A Shortlist stores no more than 10 distinct centres.

14.7  A comparison includes between two and four shortlisted centres.

14.8  A new centre registration starts PENDING; only a System Administrator can decide APPROVED or DENIED, and approval requires complete published offerings and an ACTIVE authorised managing account.

14.9  Approved centre status indicates reviewed registration, not educational quality; ratings remain attributed to the Places Provider.

14.10  A Parent may message only effectively approved centres; a centre may reply only within its own Parent-initiated conversations.

14.11  The saved primary mode determines matching and travel ranking; alternative modes are comparison information until the Parent confirms a primary-mode change.

14.12  Ranking uses ordered criteria within the existing match and non-match sections and shall not override any academic, timetable, region, budget or journey constraint.

14.13  Guest Visitor is an unauthenticated access state, not a stored account role. Account roles are PARENT, TUITION_CENTRE and SYSTEM_ADMIN.

# 6  Other Requirements

## 6.1  Data Requirements

The data dictionary defines Account, Parent, ChildProfile, SearchPreferences, AvailabilitySlot, TuitionCentre, Session, CentreDraft, CentreRegistration, Shortlist, ShortlistEntry, Conversation, Message and AuditLog. Guest filters, PlacesSnapshot, TravelEstimate, MatchResult and FailureReason are transient. Saved Shortlist entries contain centre references and added timestamps; displayed fees, approval and matching outcomes are refreshed rather than stored as authoritative matching snapshots.

Account role/status is separate from registration status. Account removal is logical and revokes access while keeping references and audit history valid. Confirmed child-profile deletion removes that child's preferences and availability slots. Registration snapshots/decisions are preserved across resubmissions.

## 6.2  Localisation and Display

The initial release targets Singapore. Currency shall be displayed in Singapore dollars, postal-code search shall accept six-digit Singapore postal codes, and supported regions shall be North, South, East, West and Central. Academic levels shall cover Primary 1 through Secondary 5.

## 6.3  Data Provenance

Live Places Provider information, approved centre-managed fields and curated/synthetic offerings are labelled separately with available update timestamps. Provider failure retains available published/local information with unavailable fields identified. A centre cannot edit provider ratings. Private registration drafts and authority evidence are not public. A denied proposed identity revision does not overwrite the centre's prior approved published identity.

# Appendix A: Glossary

Account. A provider-linked local identity with role and lifecycle status; Guest Visitor is not a stored role.

Approved centre. A public centre with an approved current registration and an ACTIVE authorised managing account; the badge states that registration was reviewed.

Availability Slot. A recurring weekly interval containing an acceptable tuition Session.

Candidate. A public centre in the active search area evaluated against the selected child/preferences.

Child Profile. Minimum academic data for one Parent-owned child.

Effective journey time. Provider journey estimate plus the Parent's selected buffer for a stated mode and Session.

Primary transport mode. The one saved mode used for journey matching and travel-time ranking.

Comparison modes. Two to four selected modes shown together; a new primary mode requires Parent confirmation.

Ranking priorities. An ordered, duplicate-free list of journey time, rating and monthly fee, applied lexicographically within each result section.

Centre registration. Submitted business/profile details and representative evidence with a PENDING, APPROVED or DENIED review state.

Conversation. A private thread between one Parent and one approved centre; only its participants may access messages.

System Administrator. An authorised account manager and registration reviewer, provisioned outside public sign-up.

Session. A recurring lesson for one subject and level, with day/start/end time in Asia/Singapore.

Shortlist. A Parent's saved collection of up to ten distinct centre references.

Match. At least one Session satisfies all applicable timetable, level, subject, region, budget and primary-mode journey conditions.

Identity, Places and Routing Providers. External services for account identity, live place information and journey estimates respectively.

# Appendix B: Analysis Models

The overview includes all four human user classes, supporting providers and the new centre and administrator goals. The companion matching and administration diagrams show detailed relationships and lifecycle rules. Typed data definitions and cardinalities appear in the data dictionary. Figures are exported from the editable Excalidraw sources in this folder.

*Diagram embedded in the corresponding Word document; editable sources are linked from the document index.*

Figure B1. Use-case overview — all account roles and public access.

*Diagram embedded in the corresponding Word document; editable sources are linked from the document index.*

Figure B2. Conceptual data relationships — account, centre, review and messaging records.

# Appendix C: To Be Determined List

Implementation choices remain open: production Identity/Places/Routing Providers, persistence technology and deployment environment. Provider selection must assess explicit bus-only routing support; unsupported requested modes remain visible as Unavailable.

Before production deployment the team must finalise the administrator evidence checklist, data-retention schedule for removed accounts/messages/evidence, and operational administrators. The prototype requirements already define manual review, logical removal, participant access controls and retained audit history.

The historical Gemini critique is preserved in the AI critique document together with a separately identified review of this revision. Any course-required final upload must use this revised SRS and its matching diagram exports.
