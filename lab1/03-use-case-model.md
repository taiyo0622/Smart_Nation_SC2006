# TuitionFinder SG — Use Cases

Use Cases

for

TuitionFinder SG

Version 1.3 — Lab 1

Prepared by SC2006 Project Team

NTU SC2006 Software Engineering

10 September 2026

Revision History

| Name | Date | Reason For Changes | Version |
| --- | --- | --- | --- |
| SC2006 Project Team | 5 Sep 2026 | Transferred Lab 1 Markdown baseline into supplied template | 1.1 |
| SC2006 Project Team | 5 Sep 2026 | Aligned the priority scheme with the SRS; set NULL actors for internally initiated use cases; reclassified recoverable validation errors as alternative flows; numbered preconditions and postconditions; added the extend relationships and per-requirement traceability | 1.2 |
| SC2006 Project Team | 10 September 2026 | Added tuition-centre registration and approval, centre profile editing, parent messaging, transport comparison and ranking, administrator account management, and explicit guest access limits; synchronised diagrams and traceability. Aligned the diagrams with current IDs and administrator actions. | 1.3 |

# Use Case Model Overview

This document specifies the actors, scope and detailed interaction flows for TuitionFinder SG. Each completed form uses the supplied use-case template fields and is traceable to the SRS through the numbered requirement identifiers quoted in its Special Requirements field.

## Actors

| Actor | Type | Description |
| --- | --- | --- |
| Guest Visitor | Primary | Unauthenticated public search/filter/view access and authentication entry points only. No guest account record. |
| Parent | Primary | ACTIVE Parent account; owns child/search data, comparisons and conversations. Inherits Guest public browsing. |
| Identity Provider | Supporting | Registers and authenticates users and ends sessions. |
| Places Provider | Supporting | Supplies centre locations and live centre details. |
| Routing Provider | Supporting | Supplies travel time when exact origin coordinates are available. |
| Tuition Centre Representative | Primary | Submits registration, maintains owned draft/profile and replies after approval; inherits Guest public capabilities. |
| System Administrator | Primary | Views, adds, updates and removes accounts; approves or denies centre registrations; records audited decisions. |

## Use Case Inventory

| ID | Use case | Primary actor | Priority |
| --- | --- | --- | --- |
| UC-01 | Register Parent Account | Guest Visitor | High |
| UC-02 | Log In and Log Out | Guest Visitor or any authenticated account role | High |
| UC-03 | Browse Centres on Map | Guest Visitor | High |
| UC-04 | View Centre Details | Guest Visitor | High |
| UC-05 | Manage Child Profiles | Parent | High |
| UC-06 | Set Search Preferences | Parent | High |
| UC-07 | Find Matching Centres | Parent | High |
| UC-07a | Compute Travel Time | NULL (initiated by UC-07 / UC-09 / UC-13) | High |
| UC-07b | Evaluate Match | NULL (initiated by UC-07 / UC-09) | High |
| UC-08 | Manage Shortlist | Parent | High |
| UC-09 | Compare Shortlisted Centres | Parent | Medium |
| UC-10 | Register Tuition Centre | Guest Visitor / Tuition Centre Representative | High |
| UC-11 | Manage Tuition Centre Profile | Tuition Centre Representative | High |
| UC-12 | Message Approved Centre | Parent | High |
| UC-13 | Compare Transport Modes | Parent | Medium |
| UC-14 | Rank Search Results | Parent (also invoked by UC-07 to apply default or saved priorities) | Medium |
| UC-15 | Manage All Accounts | System Administrator | High |
| UC-16 | Approve or Deny Centre Registration | System Administrator | High |

UC-07 includes UC-07a, UC-07b and UC-14. UC-07a checks for an exact origin internally, so the include itself is unconditional. UC-09 includes UC-07a and UC-07b; UC-13 includes UC-07a. UC-08 extends UC-04 and UC-07 when a Parent chooses to save a centre. UC-12 extends UC-04 when a Parent chooses to message an approved centre. UC-13 extends UC-04 and UC-09 when a Parent chooses transport comparison with an exact origin. Authentication, roles, account status and ownership are preconditions enforced on every protected request. UC-10 submission and UC-16 review are separate goals; neither includes the other's actor action. NULL is retained for internal cases as required by the team's course convention.

## Use Case Diagram

The use-case overview is supported by matching and administration detail views. Each view uses the same UC identifiers and role restrictions.

*Diagram embedded in the corresponding Word document; editable sources are linked from the document index.*

Figure 1. Use-case overview for all four human user classes.

*Diagram embedded in the corresponding Word document; editable sources are linked from the document index.*

Figure 2. Matching, comparison and optional Parent actions; include/extend directions.

*Diagram embedded in the corresponding Word document; editable sources are linked from the document index.*

Figure 3. Centre registration/profile and administrator account/review goals.

# UC-01 Register Parent Account

| Use Case ID: | UC-01 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Register Parent Account |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 5 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | Guest Visitor; Identity Provider |
| --- | --- |
| Description: | Create or link a PARENT account through the external Identity Provider. Tuition-centre sign-up uses UC-10; administrator creation uses UC-15. |
| Preconditions: | 1. The visitor is not authenticated. |
| Postconditions: | 1. A local Parent account is linked to the authenticated provider identity. |
| Priority: | High |
| Frequency of Use: | Once per Parent, on first use of the application. |
| Flow of Events: | 1. The Guest Visitor selects Create account.<br>2. The system redirects the visitor to the Identity Provider.<br>3. The visitor completes the provider's registration process.<br>4. The Identity Provider confirms the authenticated identity.<br>5. The system creates or links the Parent account and opens the application. |
| Alternative Flows: | None. |
| Exceptions: | UC-01.EX.1: If registration is cancelled or rejected, the system returns to the public application and displays the provider's safe error message.<br>UC-01.EX.2: If the provider is unavailable, the system displays a retry action. |
| Includes: | None. |
| Special Requirements: | SRS Section 4.1, requirements 1.1 to 1.4; 15.1 and 20.10 distinguish the other account-creation paths. |
| Assumptions: | The role, active-account, provider and data-provenance assumptions in SRS Section 2.7 apply; missing provider data follows the stated recovery rules. |
| Notes and Issues: | The permission matrix in the SRS applies to UI actions and direct requests. Shared implementation choices are recorded in the SRS TBD list. |

# UC-02 Log In and Log Out

| Use Case ID: | UC-02 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Log In and Log Out |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 5 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | Guest Visitor, Parent, Tuition Centre Representative or System Administrator; Identity Provider |
| --- | --- |
| Description: | Start or end a session and enforce the authenticated account's role, status and ownership permissions. |
| Preconditions: | 1. Log in requires an existing identity at the Identity Provider.<br>2. Log out requires an active authenticated session. |
| Postconditions: | 1. An ACTIVE account receives only its authorised role functions after login.<br>2. After logout no application session remains and public browsing is available. |
| Priority: | High |
| Frequency of Use: | Several times per week for each active Parent. |
| Flow of Events: | 1. The visitor selects Log in or follows an authentication prompt.<br>2. The system delegates authentication to the Identity Provider.<br>3. The system resolves the unique local account and verifies its ACTIVE status.<br>4. The system opens the requested function only when role and ownership permit it, otherwise shows an access-denied explanation and the appropriate dashboard.<br>5. The authenticated user selects Log out; the system ends the application session through the provider and returns to public browsing. |
| Alternative Flows: | UC-02.AC.1: An invited account completes its intended identity binding before activation.<br>UC-02.AC.2: A pending or denied centre applicant can view its registration and edit its private draft, but cannot acquire an approval badge or message Parents. |
| Exceptions: | UC-02.EX.1: Failed or unavailable provider authentication displays a safe error and Retry.<br>UC-02.EX.2: A SUSPENDED or REMOVED account is denied application access.<br>UC-02.EX.3: An account suspended or changed during a session loses the affected access on its next request. |
| Includes: | None. |
| Special Requirements: | SRS Section 4.2, requirements 2.1 to 2.9; 12.6, 20.6 and 20.10. |
| Assumptions: | The role, active-account, provider and data-provenance assumptions in SRS Section 2.7 apply; missing provider data follows the stated recovery rules. |
| Notes and Issues: | The permission matrix in the SRS applies to UI actions and direct requests. Shared implementation choices are recorded in the SRS TBD list. |

# UC-03 Browse Centres on Map

| Use Case ID: | UC-03 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Browse Centres on Map |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 5 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | Guest Visitor; Places Provider |
| --- | --- |
| Description: | Search, filter and browse public tuition centres without a saved profile. Parent inherits these public capabilities; centre and administrator accounts may also browse public information. |
| Preconditions: | 1. None. |
| Postconditions: | 1. Tuition Centres for the current map area are displayed as markers. |
| Priority: | High |
| Frequency of Use: | Several times per session; this is the usual entry point to the application. |
| Flow of Events: | 1. The user opens the map; the system uses permitted device location or the Singapore default.<br>2. The system retrieves public centres within five kilometres and displays no more than 50 markers.<br>3. The user enters a place name or six-digit postal code, or pans and zooms.<br>4. The user may filter by keyword, level, subject, region and maximum monthly fee. Guest filters last only for the active browsing session.<br>5. The system displays centres satisfying the selected filters with their effective approval status. Private registration drafts are excluded.<br>6. Selecting a marker displays name, rating and straight-line distance rounded to one decimal kilometre; the user may open UC-04. |
| Alternative Flows: | UC-03.AC.1: No results prompts a change of search area or filters.<br>UC-03.AC.2: A centre with a missing offering value fails an explicitly requested filter; an unapproved public listing may otherwise be shown without an approval badge. |
| Exceptions: | UC-03.EX.1: If the provider fails, the system keeps the current map state and offers Retry. |
| Includes: | None. |
| Special Requirements: | SRS Section 4.3, requirements 3.1 to 3.12; 2.4 and 14.1. |
| Assumptions: | The role, active-account, provider and data-provenance assumptions in SRS Section 2.7 apply; missing provider data follows the stated recovery rules. |
| Notes and Issues: | The permission matrix in the SRS applies to UI actions and direct requests. Shared implementation choices are recorded in the SRS TBD list. |

# UC-04 View Centre Details

| Use Case ID: | UC-04 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | View Centre Details |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 5 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | Guest Visitor; Places Provider |
| --- | --- |
| Description: | View public centre details, attributed offerings and effective Approved centre status. |
| Preconditions: | 1. A Tuition Centre has been selected. |
| Postconditions: | 1. The available live and project-dataset information for the selected centre is displayed. |
| Priority: | High |
| Frequency of Use: | Several times per session, once for each centre the user inspects. |
| Flow of Events: | 1. The user selects a public centre.<br>2. The system obtains available live Places Provider information and approved centre-managed or curated offerings.<br>3. The system shows contact information, rating and review count, levels, subjects, timetable, monthly fee and source labels.<br>4. The system shows Approved centre — registration reviewed only when an approved registration and ACTIVE managing account exist; otherwise it shows Not approved on this platform.<br>5. The user may open an external map. Extension point: Centre actions.<br>6. An authenticated Parent may shortlist the centre, compare transport modes when an origin exists, or message the centre when effectively approved. |
| Alternative Flows: | UC-04.AC.1: A guest selects a Parent-only action and is directed to authentication.<br>UC-04.AC.2: An unapproved centre explains that in-application messaging is unavailable. |
| Exceptions: | UC-04.EX.1: Unavailable live details are labelled unavailable while available approved or curated information remains visible. |
| Includes: | None. UC-08, UC-12 and UC-13 extend this use case at Centre actions under their Parent, approval and exact-origin conditions. |
| Special Requirements: | SRS Section 4.4, requirements 4.1 to 4.10; 17.1, 17.9 and 18.1. |
| Assumptions: | The role, active-account, provider and data-provenance assumptions in SRS Section 2.7 apply; missing provider data follows the stated recovery rules. |
| Notes and Issues: | The permission matrix in the SRS applies to UI actions and direct requests. Shared implementation choices are recorded in the SRS TBD list. |

# UC-05 Manage Child Profiles

| Use Case ID: | UC-05 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Manage Child Profiles |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 5 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | Parent |
| --- | --- |
| Description: | Create, select, edit or delete any of the Parent's Child Profiles. |
| Preconditions: | 1. The Parent is authenticated. |
| Postconditions: | 1. The Parent's Child Profile collection reflects the saved change. |
| Priority: | High |
| Frequency of Use: | Once or twice per child during set-up, and rarely thereafter. |
| Flow of Events: | 1. The Parent opens Child Profiles.<br>2. The system lists existing profiles and offers Add child.<br>3. The Parent adds or edits a profile containing name, academic level and subjects.<br>4. The system validates and saves the profile.<br>5. The Parent selects the profile to use for searching. |
| Alternative Flows: | UC-05.AC.1: The Parent may delete a profile after confirming the action.<br>UC-05.AC.2: The Parent may switch to another saved profile without changing either profile.<br>UC-05.AC.3: If a required field is missing or invalid, the system identifies that field, does not save the profile, and returns to step 3. |
| Exceptions: | None identified. |
| Includes: | None. |
| Special Requirements: | SRS Section 4.5 Child Profile Management, requirements 5.1 to 5.8. |
| Assumptions: | The role, active-account, provider and data-provenance assumptions in SRS Section 2.7 apply; missing provider data follows the stated recovery rules. |
| Notes and Issues: | The permission matrix in the SRS applies to UI actions and direct requests. Shared implementation choices are recorded in the SRS TBD list. |

# UC-06 Set Search Preferences

| Use Case ID: | UC-06 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Set Search Preferences |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 5 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | Parent |
| --- | --- |
| Description: | Set search filters for the selected Child Profile. |
| Preconditions: | 1. The Parent is authenticated.<br>2. A Child Profile is selected. |
| Postconditions: | 1. A valid Search Preference set is stored for the selected Child Profile. |
| Priority: | High |
| Frequency of Use: | A few times per child, whenever the search criteria change. |
| Flow of Events: | 1. The Parent opens preferences for an owned selected child.<br>2. The Parent chooses a subject from that profile and a monthly budget from S$50 to S$2,000.<br>3. The Parent enters non-overlapping weekly availability intervals and at least one preferred region.<br>4. The Parent may supply an exact origin, a 0–60 minute buffer and a 5–120 minute maximum effective journey.<br>5. With an origin, the Parent selects a primary transport mode and two to four comparison modes including it.<br>6. The Parent may choose an ordered set of journey-time, rating and monthly-fee priorities.<br>7. The system validates and saves the preference set for that child. |
| Alternative Flows: | UC-06.AC.1: Without an origin, travel constraints and TRAVEL_TIME ranking are inactive; other filters remain valid.<br>UC-06.AC.2: Invalid budgets, overlapping or reversed intervals, missing regions, duplicate priorities or an invalid mode selection receive field-specific messages without a save.<br>UC-06.AC.3: Removing an origin removes TRAVEL_TIME from priorities, using MONTHLY_FEE if none remain.<br>UC-06.AC.4: Until changed, the primary mode is PUBLIC_TRANSPORT and comparison modes are PUBLIC_TRANSPORT, CAR and BUS. |
| Exceptions: | None identified. |
| Includes: | None. |
| Special Requirements: | SRS Section 4.6, requirements 6.1 to 6.12; 18.2, 18.6 and 19.1 to 19.7. |
| Assumptions: | The role, active-account, provider and data-provenance assumptions in SRS Section 2.7 apply; missing provider data follows the stated recovery rules. |
| Notes and Issues: | The permission matrix in the SRS applies to UI actions and direct requests. Shared implementation choices are recorded in the SRS TBD list. |

# UC-07 Find Matching Centres

| Use Case ID: | UC-07 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Find Matching Centres |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 5 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | Parent; Places Provider. Routing Provider participates through UC-07a. |
| --- | --- |
| Description: | Find centres matching the selected child's profile and active Search Preferences. |
| Preconditions: | 1. The Parent is authenticated.<br>2. A Child Profile is selected.<br>3. Valid Search Preferences are stored for that Child Profile. |
| Postconditions: | 1. Every candidate centre is shown as matching or non-matching.<br>2. Each non-matching candidate carries exactly one Failure Reason. |
| Priority: | High |
| Frequency of Use: | The principal task; several times per session while a Parent is searching. |
| Flow of Events: | 1. The Parent selects Find centres with an owned child and valid saved preferences.<br>2. The system identifies public candidate centres in the current search area.<br>3. The system includes UC-07a for each candidate; it returns without a provider request when no exact origin exists.<br>4. The system includes UC-07b to classify each candidate against the same child, preferences and relevant Sessions.<br>5. The system includes UC-14 to apply default or saved priorities within separate match and non-match sections.<br>6. Each match shows its compatible Session, matched availability, fee, region, provider rating, approval status and primary-mode travel details when available. Extension point: Result actions.<br>7. Each non-match shows exactly one first applicable Failure Reason. The system shows counts, selected child, active preferences and priorities. |
| Alternative Flows: | UC-07.AC.1: The Parent invokes UC-14 to change ranking priorities without changing matching verdicts.<br>UC-07.AC.2: If no centre matches, the system suggests changing availability, region or budget.<br>UC-07.AC.3: Without an exact origin, UC-07a performs no external request and travel feasibility is not applied. |
| Exceptions: | UC-07.EX.1: If no Child Profile is selected, the system links to UC-05.<br>UC-07.EX.2: If preferences are incomplete, the system links to UC-06. |
| Includes: | UC-07a Compute Travel Time; UC-07b Evaluate Match; UC-14 Rank Search Results. These includes are unconditional; the origin guard belongs inside UC-07a. UC-08 optionally extends UC-07 at Result actions. |
| Special Requirements: | SRS Section 4.7, requirements 7.1 to 7.17; 19.1 to 19.8. |
| Assumptions: | The role, active-account, provider and data-provenance assumptions in SRS Section 2.7 apply; missing provider data follows the stated recovery rules. |
| Notes and Issues: | The permission matrix in the SRS applies to UI actions and direct requests. Shared implementation choices are recorded in the SRS TBD list. |

# UC-07a Compute Travel Time

| Use Case ID: | UC-07a |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Compute Travel Time |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 5 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | NULL. Initiated by UC-07, UC-09 or UC-13; Routing Provider is a supporting actor. |
| --- | --- |
| Description: | Obtain mode-specific journey estimates for relevant candidate Sessions, or return without a provider call when no exact origin is supplied. |
| Preconditions: | 1. UC-07, UC-09 or UC-13 supplies the candidate centre and relevant Sessions.<br>2. The caller supplies the active preferences and the mode or modes to evaluate. |
| Postconditions: | 1. Each requested centre, Session and mode has an estimate and effective time, or a specific unavailability status.<br>2. Without an exact origin, no routing call occurs and travel evaluation is marked not applicable. |
| Priority: | High |
| Frequency of Use: | Once for each candidate centre, on every search that uses an exact starting location. |
| Flow of Events: | 1. The system checks whether an exact origin exists; if not, it returns Not applicable without contacting the provider.<br>2. For relevant Sessions the system sends origin and destination coordinates, the requested mode and the relevant lesson arrival time in Asia/Singapore.<br>3. The provider returns an estimate, and the system adds the Parent's buffer.<br>4. The system returns estimates keyed by centre, Session and mode to the caller; UC-07 and UC-09 request only the primary mode, while UC-13 requests the selected comparison modes. |
| Alternative Flows: | UC-07a.AC.1: Missing origin exits at step 1.<br>UC-07a.AC.2: Unsupported BUS or another requested mode remains Unavailable without substitution. |
| Exceptions: | UC-07a.EX.1: A failed or timed-out request is marked unavailable for that centre, Session and mode; completed estimates remain available and processing continues. |
| Includes: | None. |
| Special Requirements: | SRS 7.3 to 7.5, 7.9, 7.16, 10.5, 10.6, 12.5, 13.8 and 18.3 to 18.6. |
| Assumptions: | The role, active-account, provider and data-provenance assumptions in SRS Section 2.7 apply; missing provider data follows the stated recovery rules. |
| Notes and Issues: | NULL retains the course convention for internally initiated use cases. The include relationship is unconditional because the optional-origin decision is inside this use case. |

# UC-07b Evaluate Match

| Use Case ID: | UC-07b |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Evaluate Match |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 5 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | NULL. Initiated by UC-07 or UC-09. |
| --- | --- |
| Description: | Apply the matching and failure rules to one candidate centre. |
| Preconditions: | 1. UC-07 or UC-09 provides the child, valid preferences and centre offerings.<br>2. Travel data for the primary mode, or its unavailability status, is available when an exact origin is active. |
| Postconditions: | 1. The candidate carries a matching result, or exactly one Failure Reason. |
| Priority: | High |
| Frequency of Use: | Once for each candidate centre, on every search. |
| Flow of Events: | 1. The system keeps Sessions fitting an acceptable availability interval, then successively keeps those matching academic level and subject.<br>2. The system checks preferred region and budget, followed by primary-mode journey feasibility when an origin exists.<br>3. If no Session survives, it selects the first applicable failure category in SRS 7.6; a failed journey limit precedes unavailable journey information when at least one estimate exists.<br>4. If a Session satisfies all applicable conditions, the centre matches; the system chooses the representative Session using SRS 7.16.<br>5. The system returns the verdict, representative Session and travel data, or exactly one Failure Reason. |
| Alternative Flows: | None. |
| Exceptions: | None identified. |
| Includes: | None. |
| Special Requirements: | SRS 7.2, 7.4 to 7.6, 7.16, 13.7, 14.4 and 14.5. |
| Assumptions: | The role, active-account, provider and data-provenance assumptions in SRS Section 2.7 apply; missing provider data follows the stated recovery rules. |
| Notes and Issues: | The permission matrix in the SRS applies to UI actions and direct requests. Shared implementation choices are recorded in the SRS TBD list. |

# UC-08 Manage Shortlist

| Use Case ID: | UC-08 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Manage Shortlist |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 5 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | Parent |
| --- | --- |
| Description: | Add or remove a centre from the Parent's Shortlist. |
| Preconditions: | 1. An ACTIVE Parent is authenticated.<br>2. For addition, a public centre is displayed in results or details. For viewing or removal, the Parent's own Shortlist is open. |
| Postconditions: | 1. The Shortlist reflects the requested addition or removal and has been persisted. |
| Priority: | High |
| Frequency of Use: | A few times per search cycle, up to the ten-centre Shortlist limit. |
| Flow of Events: | 1. The Parent adds a displayed centre or opens the owned Shortlist.<br>2. For an addition, the system checks uniqueness and the 10-centre capacity, then saves the centre identifier and added time.<br>3. The Shortlist view retrieves current names, fees, approval status and matching outcomes for the selected child.<br>4. The Parent may remove a saved centre; the system persists the change.<br>5. The Parent may select two to four entries and invoke UC-09. |
| Alternative Flows: | UC-08.AC.1: Selecting the shortlist toggle for an already saved centre removes it.<br>UC-08.AC.2: A full Shortlist prompts removal of an entry before addition.<br>UC-08.AC.3: An empty Shortlist links to centre discovery.<br>UC-08.AC.4: With no selected child or valid preferences, saved centres remain visible and the view prompts for matching context; no historical verdict is presented as current. |
| Exceptions: | None identified. |
| Includes: | None. This use case extends UC-04 View Centre Details at extension point Centre actions, and UC-07 Find Matching Centres at extension point Result actions. |
| Special Requirements: | SRS Section 4.8 Shortlist Management, requirements 8.1 to 8.9. |
| Assumptions: | The role, active-account, provider and data-provenance assumptions in SRS Section 2.7 apply; missing provider data follows the stated recovery rules. |
| Notes and Issues: | Only saved centre references and added times are persisted. Display names, fees, approval and match outcomes are refreshed; optional shortlisting extends UC-04 and UC-07 only for a Parent. |

# UC-09 Compare Shortlisted Centres

| Use Case ID: | UC-09 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Compare Shortlisted Centres |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 5 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | Parent; Places Provider; Routing Provider through UC-07a |
| --- | --- |
| Description: | Compare two to four shortlisted centres for the selected child. |
| Preconditions: | 1. An ACTIVE Parent is authenticated.<br>2. An owned Child Profile and valid preferences are selected.<br>3. Two to four centres from the Parent's Shortlist are selected. |
| Postconditions: | 1. A side-by-side comparison of the selected centres is displayed.<br>2. No saved data has been modified. |
| Priority: | Medium |
| Frequency of Use: | Once or twice per search cycle, when a Parent is choosing between saved centres. |
| Flow of Events: | 1. The Parent selects two to four owned Shortlist entries.<br>2. The system retrieves current details and includes UC-07a for primary-mode travel data; its internal origin check avoids routing when no origin exists.<br>3. The system includes UC-07b to compute current matching outcomes for the selected context.<br>4. One column per centre displays fee, region, compatible Sessions, subjects, levels, attributed rating, approval and matching result.<br>5. Primary-mode estimated and effective journey times appear when available. The system highlights lowest fee, shortest available primary-mode time and highest available rating.<br>6. Extension point: Travel comparison. The Parent may invoke UC-13 to compare two to four transport modes. |
| Alternative Flows: | UC-09.AC.1: Fewer than two or more than four selections prompts a valid selection.<br>UC-09.AC.2: Without an origin, non-travel attributes are compared and an Add origin action is offered for transport comparison.<br>UC-09.AC.3: Unavailable values remain labelled unavailable and do not receive best-value highlights. |
| Exceptions: | UC-09.EX.1: A guest or different role is denied comparison access.<br>UC-09.EX.2: A centre outside the Parent's Shortlist is rejected; missing child/preferences link to UC-05 or UC-06. |
| Includes: | UC-07a Compute Travel Time; UC-07b Evaluate Match. UC-13 optionally extends this use case at Travel comparison [Parent chooses modes and exact origin exists]. |
| Special Requirements: | SRS Section 4.9, requirements 9.1 to 9.7; 18.1 to 18.8. |
| Assumptions: | The role, active-account, provider and data-provenance assumptions in SRS Section 2.7 apply; missing provider data follows the stated recovery rules. |
| Notes and Issues: | The permission matrix in the SRS applies to UI actions and direct requests. Shared implementation choices are recorded in the SRS TBD list. |

# UC-10 Register Tuition Centre

| Use Case ID: | UC-10 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Register Tuition Centre |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 10 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | Guest Visitor / Tuition Centre Representative; Identity Provider |
| --- | --- |
| Description: | Allows a tuition-centre representative to create a centre account through the Identity Provider and submit a registration for administrator review. |
| Preconditions: | 1. The representative can authenticate with the Identity Provider.<br>2. The intended account is or can become a TUITION_CENTRE account without conflicting role-owned data. |
| Postconditions: | 1. A unique centre account is linked to the provider identity.<br>2. A complete registration snapshot is PENDING and visible to its applicant and administrators.<br>3. Submission alone grants no badge, published draft or messaging. |
| Priority: | High |
| Frequency of Use: | On each registration/review or account-management action. |
| Flow of Events: | 1. The representative chooses Register a tuition centre and authenticates with the Identity Provider.<br>2. The representative supplies the centre details and evidence of authority to manage it.<br>3. The system validates the submission, records a PENDING registration and displays its status.<br>4. The representative views the administrator decision and, after denial, may correct the details and resubmit. |
| Alternative Flows: | UC-10.AC.1: An existing public listing is linked as a claim for review.<br>UC-10.AC.2: After denial, corrected details create a new application; prior decisions remain.<br>UC-10.AC.3: Missing or invalid fields remain in the draft for correction. |
| Exceptions: | UC-10.EX.1: Identity-provider failure offers Retry without creating duplicate accounts.<br>UC-10.EX.2: Conflicting ownership or another pending application blocks submission. |
| Includes: | None. Review is a later independent administrator goal, UC-16; submission does not include an immediate approval. |
| Special Requirements: | SRS Section 4.10, requirements 15.1 to 15.8; 2.2, 2.8, 12.6 and 14.1 apply to access control. |
| Assumptions: | Provider and prototype-data assumptions are stated in SRS Section 2.7. Registration approval is manual; status and decisions are available in the application. |
| Notes and Issues: | The role/ownership matrix and supporting data definitions apply to all entry points. Related workflows are linked by the stated preconditions and extension points. |

# UC-11 Manage Tuition Centre Profile

| Use Case ID: | UC-11 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Manage Tuition Centre Profile |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 10 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | Tuition Centre Representative |
| --- | --- |
| Description: | Allows a centre account to maintain its own offering details. A centre advertises fees; the parent's budget remains a separate search constraint. |
| Preconditions: | 1. An ACTIVE tuition-centre account is authenticated.<br>2. It owns the selected centre or its submitted draft. |
| Postconditions: | 1. A valid approved-profile edit is published with its update time, or an unapproved edit is saved as a private draft.<br>2. The submitted registration snapshot and provider ratings remain unchanged. |
| Priority: | High |
| Frequency of Use: | As needed during an active account session. |
| Flow of Events: | 1. The centre representative opens the centre dashboard and selects an owned centre.<br>2. The representative edits contact details, monthly fee, levels, subjects and recurring lesson Sessions.<br>3. The system validates the changes and shows a preview.<br>4. The representative saves; approved listings update publicly, while unapproved submissions remain private drafts. |
| Alternative Flows: | UC-11.AC.1: Invalid fee, level, subject or Session data produces inline errors.<br>UC-11.AC.2: Pending/denied profile edits stay private; denied applicants can resubmit using UC-10.<br>UC-11.AC.3: Business identity or address changes require a new UC-16 review; the prior approved identity remains visible.<br>UC-11.AC.4: Cancellation leaves the published profile unchanged. |
| Exceptions: | UC-11.EX.1: Editing another centre or protected approval/rating fields is denied.<br>UC-11.EX.2: A suspended or removed account cannot save changes. |
| Includes: | None. |
| Special Requirements: | SRS Section 4.11, requirements 16.1 to 16.9; 2.2, 2.8, 12.6 and 14.1 apply to access control. |
| Assumptions: | Provider and prototype-data assumptions are stated in SRS Section 2.7. Registration approval is manual; status and decisions are available in the application. |
| Notes and Issues: | The role/ownership matrix and supporting data definitions apply to all entry points. Related workflows are linked by the stated preconditions and extension points. |

# UC-12 Message Approved Centre

| Use Case ID: | UC-12 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Message Approved Centre |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 10 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | Parent; Tuition Centre Representative |
| --- | --- |
| Description: | Provides an in-application conversation between a registered Parent and an administrator-approved tuition centre. |
| Preconditions: | 1. The Parent and managing centre account are ACTIVE.<br>2. The centre is effectively approved.<br>3. Reading/replying requires participation in the selected conversation. |
| Postconditions: | 1. One conversation exists for the Parent-centre pair.<br>2. Each accepted message is stored once with its sender and server timestamp; unread state reflects new messages. |
| Priority: | High |
| Frequency of Use: | As needed during an active account session. |
| Flow of Events: | 1. The Parent opens an approved centre and selects Message centre.<br>2. The system checks both accounts and the centre's current approval, then opens or creates their conversation.<br>3. The Parent sends a message; the system records it and updates the centre inbox.<br>4. The centre representative reads the conversation and replies; both participants can reopen their history. |
| Alternative Flows: | UC-12.AC.1: An existing conversation is reopened.<br>UC-12.AC.2: Invalid message text remains unsent with an explanation.<br>UC-12.AC.3: A guest receives Parent login/registration entry points.<br>UC-12.AC.4: The authorised centre representative opens its inbox and replies in the same conversation. |
| Exceptions: | UC-12.EX.1: Loss of account access, ownership or centre approval blocks sending, including a direct request.<br>UC-12.EX.2: Failed delivery retains the draft; retry with the same send key creates no duplicate.<br>UC-12.EX.3: Nonparticipants and administrators without a participant role cannot access message content. |
| Includes: | None. Optionally extends UC-04 at Centre actions [authenticated Parent chooses Message and centre is approved]. The inbox is also a direct entry point. |
| Special Requirements: | SRS Section 4.12, requirements 17.1 to 17.9; 2.2, 2.8, 12.6 and 14.1 apply to access control. |
| Assumptions: | Provider and prototype-data assumptions are stated in SRS Section 2.7. Registration approval is manual; status and decisions are available in the application. |
| Notes and Issues: | The role/ownership matrix and supporting data definitions apply to all entry points. Related workflows are linked by the stated preconditions and extension points. |

# UC-13 Compare Transport Modes

| Use Case ID: | UC-13 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Compare Transport Modes |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 10 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | Parent; Routing Provider through UC-07a |
| --- | --- |
| Description: | Allows a Parent to compare car, bus, public-transport and walking journey estimates for the same origin and relevant lesson arrival time. |
| Preconditions: | 1. An ACTIVE Parent has a selected child, valid preferences and an exact origin.<br>2. One public centre or two to four shortlisted centres with relevant Sessions are selected.<br>3. Two to four distinct modes including the primary mode are selected. |
| Postconditions: | 1. Estimates or explicit unavailability states are shown per centre, Session and mode.<br>2. The matching mode remains unchanged unless the Parent confirms a new primary mode. |
| Priority: | Medium |
| Frequency of Use: | As needed during an active account session. |
| Flow of Events: | 1. The Parent selects an exact origin and at least two transport modes.<br>2. The system retrieves estimates for each selected centre, Session and mode.<br>3. The system presents separate journey estimates and effective times for the selected modes.<br>4. The Parent may choose one mode for matching, which triggers fresh matching and ranking. |
| Alternative Flows: | UC-13.AC.1: Without an origin, offer Add origin and make no routing calls.<br>UC-13.AC.2: The Parent chooses a new primary mode and confirms; preferences, matching and ranking refresh.<br>UC-13.AC.3: An unsupported bus-only mode stays Unavailable while other modes remain comparable. |
| Exceptions: | UC-13.EX.1: A timeout or missing route affects only its centre, Session and mode.<br>UC-13.EX.2: Guests and other roles cannot invoke transport comparison. |
| Includes: | UC-07a Compute Travel Time for selected modes. Optionally extends UC-04 at Centre actions and UC-09 at Travel comparison [Parent chooses comparison and exact origin exists]. |
| Special Requirements: | SRS Section 4.13, requirements 18.1 to 18.8; 2.2, 2.8, 12.6 and 14.1 apply to access control. |
| Assumptions: | Provider and prototype-data assumptions are stated in SRS Section 2.7. Registration approval is manual; status and decisions are available in the application. |
| Notes and Issues: | The role/ownership matrix and supporting data definitions apply to all entry points. Related workflows are linked by the stated preconditions and extension points. |

# UC-14 Rank Search Results

| Use Case ID: | UC-14 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Rank Search Results |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 10 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | Parent (also invoked by UC-07 to apply default or saved priorities) |
| --- | --- |
| Description: | Lets a Parent choose an ordered list of ranking criteria while retaining the matching rules and explanations. |
| Preconditions: | 1. An ACTIVE Parent has current matching results for an owned child and valid preferences. |
| Postconditions: | 1. Matches and non-matches are ordered separately by the displayed priorities.<br>2. All verdicts and first failure reasons are unchanged. |
| Priority: | Medium |
| Frequency of Use: | As needed during an active account session. |
| Flow of Events: | 1. The Parent chooses priorities from journey time, provider rating and monthly fee.<br>2. The system validates and saves the ordered criteria for the selected child.<br>3. The system orders matches and non-matches within their respective sections.<br>4. The results show the applied priorities and the values used to order each centre. |
| Alternative Flows: | UC-14.AC.1: With no explicit choice, use origin-dependent defaults.<br>UC-14.AC.2: Removing the origin removes journey-time ranking, falling back to monthly fee if required.<br>UC-14.AC.3: Unknown ratings or journey values sort after known values; remaining ties use centre identifiers. |
| Exceptions: | UC-14.EX.1: Empty/duplicate priorities or travel ranking without an origin are rejected.<br>UC-14.EX.2: Non-Parent requests for saved personalised ranking are denied. |
| Includes: | None. UC-07 includes UC-14 for every displayed result set; the Parent may also invoke it to reorder existing results. |
| Special Requirements: | SRS Section 4.14, requirements 19.1 to 19.8; 2.2, 2.8, 12.6 and 14.1 apply to access control. |
| Assumptions: | Provider and prototype-data assumptions are stated in SRS Section 2.7. Registration approval is manual; status and decisions are available in the application. |
| Notes and Issues: | The role/ownership matrix and supporting data definitions apply to all entry points. Related workflows are linked by the stated preconditions and extension points. |

# UC-15 Manage All Accounts

| Use Case ID: | UC-15 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Manage All Accounts |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 10 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | System Administrator; Identity Provider for invitations and identity linking |
| --- | --- |
| Description: | Enables a System Administrator to view, add, update and remove Parent, tuition-centre and administrator accounts, with auditable changes. |
| Preconditions: | 1. An ACTIVE System Administrator is authenticated. |
| Postconditions: | 1. The validated account action is saved and audited, or no change occurs on rejection.<br>2. Suspension, removal or role change is enforced on subsequent requests and sessions are invalidated. |
| Priority: | High |
| Frequency of Use: | On each registration/review or account-management action. |
| Flow of Events: | 1. The System Administrator opens Accounts and searches by account name, email, role or status.<br>2. The administrator views an account or chooses Add, Update, Suspend, Reactivate or Remove.<br>3. The system validates the action and requests confirmation for removal or privilege changes.<br>4. The system saves the change, enforces the revised access and records an audit entry. |
| Alternative Flows: | UC-15.AC.1: Add an account by invitation; it becomes ACTIVE after the intended identity accepts.<br>UC-15.AC.2: Update display/contact information or suspend/reactivate an account.<br>UC-15.AC.3: Confirm a role change or centre ownership transfer after resolving dependencies and reviewing representative authority.<br>UC-15.AC.4: Confirm removal; retain a REMOVED account reference and audit history with access revoked.<br>UC-15.AC.5: Cancelling confirmation leaves the account unchanged. |
| Exceptions: | UC-15.EX.1: Duplicate identity/invitation, incompatible dependent data or conflicting ownership prevents the operation.<br>UC-15.EX.2: Self-removal/self-suspension or loss of the last active administrator is blocked.<br>UC-15.EX.3: Provider invitation failure leaves no falsely ACTIVE account and offers Retry.<br>UC-15.EX.4: An unauthorised or no-longer-active administrator request is rejected. |
| Includes: | None. Centre approval is a separate goal, UC-16, and is not bypassed by adding a centre account. |
| Special Requirements: | SRS Section 4.15, requirements 20.1 to 20.10; 2.2, 2.8, 12.6 and 14.1 apply to access control. |
| Assumptions: | Provider and prototype-data assumptions are stated in SRS Section 2.7. Registration approval is manual; status and decisions are available in the application. |
| Notes and Issues: | The role/ownership matrix and supporting data definitions apply to all entry points. Related workflows are linked by the stated preconditions and extension points. |

# UC-16 Approve or Deny Centre Registration

| Use Case ID: | UC-16 |  |  |
| --- | --- | --- | --- |
| Use Case Name: | Approve or Deny Centre Registration |  |  |
| Created By: | SC2006 Project Team | Last Updated By: | SC2006 Project Team |
| Date Created: | 10 September 2026 | Date Last Updated: | 10 September 2026 |

| Actor: | System Administrator |
| --- | --- |
| Description: | Allows a System Administrator to approve or deny submitted tuition-centre registrations and record a reasoned decision. |
| Preconditions: | 1. An ACTIVE System Administrator is authenticated.<br>2. A PENDING registration is selected. |
| Postconditions: | 1. Exactly one decision is saved with reason, deciding administrator, time and audit entry.<br>2. Approval publishes the reviewed profile and grants its active owner centre access; denial grants no submitted ownership or publication.<br>3. The applicant can view the result and reason in its dashboard. |
| Priority: | High |
| Frequency of Use: | On each registration/review or account-management action. |
| Flow of Events: | 1. The System Administrator opens the pending-registration queue.<br>2. The administrator reviews the submitted business details, representative evidence and any matching existing listing.<br>3. The administrator selects Approve or Deny and enters a decision reason.<br>4. The system saves the decision and audit record together, updates the applicant dashboard and applies the resulting centre access. |
| Alternative Flows: | UC-16.AC.1: Deny the registration with a required reason; the representative may later correct and resubmit.<br>UC-16.AC.2: Approve a valid claim by linking the existing listing, without duplication.<br>UC-16.AC.3: Denying a proposed identity change leaves the previously approved unchanged profile in place.<br>UC-16.AC.4: An empty pending queue displays No registrations awaiting review. |
| Exceptions: | UC-16.EX.1: Missing reason, evidence or required offering data blocks an approval.<br>UC-16.EX.2: A concurrent/stale decision, inactive applicant or ownership conflict rejects the action and refreshes current state.<br>UC-16.EX.3: Failure to save either decision or audit entry rolls back the whole operation. |
| Includes: | None. Registration submission in UC-10 precedes this administrator-initiated workflow; it is not an include or extend relationship. |
| Special Requirements: | SRS Section 4.16, requirements 21.1 to 21.8; 2.2, 2.8, 12.6 and 14.1 apply to access control. |
| Assumptions: | Provider and prototype-data assumptions are stated in SRS Section 2.7. Registration approval is manual; status and decisions are available in the application. |
| Notes and Issues: | The role/ownership matrix and supporting data definitions apply to all entry points. Related workflows are linked by the stated preconditions and extension points. |

# Traceability

The use-case descriptions and Special Requirements fields align with Sections 3 to 5 of the Software Requirements Specification. Each reference gives the SRS section together with the unique requirement identifiers it contains, so that every use case can be traced to the individual requirements it realises.
