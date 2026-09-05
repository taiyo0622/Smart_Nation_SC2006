# Initial Use Case Model — TuitionFinder SG

**Course:** SC2006 Software Engineering — Lab #1 Deliverable 3  
**Version:** 1.1 (revised baseline)

---

## 1. Actors

| Actor | Type | Description |
|---|---|---|
| **Guest Visitor** | Primary | Browses and inspects centres without personalised functions. |
| **Parent** | Primary | Manages multiple children, preferences and saved centres. Parent generalises Guest Visitor. |
| **Identity Provider** | Supporting | Registers and authenticates users and ends sessions. |
| **Places Provider** | Supporting | Supplies centre locations and live centre details. |
| **Routing Provider** | Supporting | Supplies travel time when exact origin coordinates are available. |

---

## 2. Use Case Inventory

| ID | Use case | Primary actor | Priority |
|---|---|---|---|
| UC-01 | Register Account | Guest Visitor | Must |
| UC-02 | Log In and Log Out | Guest Visitor or Parent | Must |
| UC-03 | Browse Centres on Map | Guest Visitor | Must |
| UC-04 | View Centre Details | Guest Visitor | Must |
| UC-05 | Manage Child Profiles | Parent | Must |
| UC-06 | Set Search Preferences | Parent | Must |
| UC-07 | Find Matching Centres | Parent | Must |
| UC-07a | Compute Travel Time | Included behaviour | Must |
| UC-07b | Evaluate Match | Included behaviour | Must |
| UC-08 | Shortlist Centre | Parent | Must |
| UC-09 | Compare Shortlisted Centres | Parent | Could |

UC-07 includes UC-07b for every search. UC-07 includes UC-07a only when the active
Search Preferences contain an exact starting location. Authentication is a precondition
for Parent-only use cases, not an included use case.

---

## 3. Use Case Descriptions

### UC-01 Register Account

| Field | Value |
|---|---|
| **Actor** | Guest Visitor; Identity Provider |
| **Description** | Create or link a Parent account through the external Identity Provider. |
| **Preconditions** | The visitor is not authenticated. |
| **Postconditions** | A local Parent account is linked to the authenticated provider identity. |
| **Priority** | Must |
| **Requirements** | FR-1 to FR-1.2 |

**Flow of events**

1. The Guest Visitor selects Create account.
2. The system redirects the visitor to the Identity Provider.
3. The visitor completes the provider's registration process.
4. The Identity Provider confirms the authenticated identity.
5. The system creates or links the Parent account and opens the application.

**Exceptions**

- **UC-01.EX.1:** If registration is cancelled or rejected, the system returns to the public application and displays the provider's safe error message.
- **UC-01.EX.2:** If the provider is unavailable, the system displays a retry action.

### UC-02 Log In and Log Out

| Field | Value |
|---|---|
| **Actor** | Guest Visitor or Parent; Identity Provider |
| **Description** | Start or end an authenticated Parent session through the Identity Provider. |
| **Preconditions** | Login requires an existing provider identity; logout requires an active session. |
| **Postconditions** | The session is either active for a Parent or ended for a Guest Visitor. |
| **Priority** | Must |
| **Requirements** | FR-2 to FR-2.3, FR-3.2 to FR-3.3 |

**Flow of events**

1. The Guest Visitor selects Log in.
2. The system redirects the visitor to the Identity Provider.
3. The provider authenticates the visitor and returns a successful session.
4. The system enables Parent-only functions and returns the Parent to the requested screen.
5. When the Parent selects Log out, the system ends the session through the provider and returns to the Guest Visitor state.

**Exceptions**

- **UC-02.EX.1:** If authentication fails or the provider is unavailable, the system displays an error and a retry action.

### UC-03 Browse Centres on Map

| Field | Value |
|---|---|
| **Actor** | Guest Visitor; Places Provider |
| **Description** | Explore tuition centres geographically. Parent inherits this use case. |
| **Preconditions** | None. |
| **Postconditions** | Centres for the current map area are displayed. |
| **Priority** | Must |
| **Requirements** | FR-3, FR-4 to FR-4.8 |

**Flow of events**

1. The user opens the map.
2. The system uses the device location if permission is granted; otherwise it uses the default Singapore view.
3. The system requests up to 50 centres within five kilometres of the map centre from the Places Provider.
4. The system displays the centre markers.
5. The user selects a marker, and the system displays its name, distance from the map centre and rating.
6. The user pans, zooms or searches by place name or six-digit Singapore postal code, and the system recentres and refreshes the results.

**Alternatives and exceptions**

- **UC-03.AC.1:** If no centres are found, the system states that the selected area has no results.
- **UC-03.EX.1:** If the provider fails, the system keeps the current map state and offers Retry.

### UC-04 View Centre Details

| Field | Value |
|---|---|
| **Actor** | Guest Visitor; Places Provider |
| **Description** | View a selected centre's live provider details and project-dataset offerings. |
| **Preconditions** | A Tuition Centre has been selected. |
| **Postconditions** | Available centre information is displayed. |
| **Priority** | Must |
| **Requirements** | FR-5 to FR-5.8 |

**Flow of events**

1. The user selects a centre.
2. The system requests live details from the Places Provider.
3. The system retrieves the centre's levels, subjects, Sessions and fee from the project dataset.
4. The system separately displays the provider details, academic levels, subjects, Session timetable and monthly fee, with provider attribution.
5. The user may open the centre in an external map or, when authenticated, shortlist it.

**Exceptions**

- **UC-04.EX.1:** If live details are unavailable, the system labels those fields unavailable and still displays project-dataset fields.

### UC-05 Manage Child Profiles

| Field | Value |
|---|---|
| **Actor** | Parent |
| **Description** | Create, select, edit or delete any of the Parent's Child Profiles. |
| **Preconditions** | The Parent is authenticated. |
| **Postconditions** | The Parent's Child Profile collection reflects the saved change. |
| **Priority** | Must |
| **Requirements** | FR-6 to FR-6.6 |

**Flow of events**

1. The Parent opens Child Profiles.
2. The system lists existing profiles and offers Add child.
3. The Parent adds or edits a profile containing name, academic level and subjects.
4. The system validates and saves the profile.
5. The Parent selects the profile to use for searching.

**Alternative and exception flows**

- **UC-05.AC.1:** The Parent may delete a profile after confirming the action.
- **UC-05.AC.2:** The Parent may switch to another saved profile without changing either profile.
- **UC-05.EX.1:** If a required field is missing, the system identifies that field and does not save.

### UC-06 Set Search Preferences

| Field | Value |
|---|---|
| **Actor** | Parent |
| **Description** | Set search filters for the selected Child Profile. |
| **Preconditions** | The Parent is authenticated and a Child Profile is selected. |
| **Postconditions** | Valid Search Preferences are stored for that Child Profile. |
| **Priority** | Must |
| **Requirements** | FR-7 to FR-7.8 |

**Flow of events**

1. The Parent opens Search Preferences for the selected child.
2. The Parent selects a subject and enters a monthly budget.
3. The Parent adds one or more acceptable weekly time slots.
4. The Parent selects one or more preferred regions: North, South, East, West or Central.
5. The Parent may enter an exact starting location, travel buffer and maximum travel time.
6. The system validates and saves the preferences.

**Alternative and exception flows**

- **UC-06.AC.1:** If no exact location is entered, the search uses region, time, academic and budget filters without travel-time filtering.
- **UC-06.EX.1:** If a time slot is invalid or overlaps another slot on the same day, the system identifies the slot and does not save.
- **UC-06.EX.2:** If no region or time slot is selected, the system identifies the missing preference and does not save.

### UC-07 Find Matching Centres

| Field | Value |
|---|---|
| **Actor** | Parent; Places Provider; Routing Provider when needed |
| **Description** | Find centres matching the selected child's profile and active Search Preferences. |
| **Preconditions** | A Child Profile is selected and has valid Search Preferences. |
| **Postconditions** | Candidates are shown as matching or non-matching with explanations. |
| **Priority** | Must |
| **Includes** | UC-07b always; UC-07a when an exact starting location exists |
| **Requirements** | FR-8 to FR-8.15, FR-30 to FR-32 |

**Flow of events**

1. The Parent selects Find centres.
2. The system identifies candidate centres in the active map or location-search area.
3. When an exact origin exists, the system includes UC-07a for each candidate.
4. The system includes UC-07b for each candidate.
5. The system orders and displays matching candidates with their compatible Sessions, fees, regions and travel details when available.
6. The system displays non-matching candidates separately with one Failure Reason each.
7. The system shows both result counts and the Child Profile and Search Preferences used.

**Alternative and exception flows**

- **UC-07.AC.1:** The Parent changes the result order by fee or, when available, travel time.
- **UC-07.AC.2:** The Parent shortlists a centre using UC-08.
- **UC-07.AC.3:** If nothing matches, the system displays the message specified by FR-8.15.
- **UC-07.EX.1:** If no Child Profile is selected, the system links to UC-05.
- **UC-07.EX.2:** If preferences are incomplete, the system links to UC-06.

### UC-07a Compute Travel Time

| Field | Value |
|---|---|
| **Actor** | Routing Provider |
| **Description** | Obtain journey time from the optional exact origin to a candidate centre. |
| **Preconditions** | Exact origin and centre coordinates are known. |
| **Postconditions** | Travel time is returned or marked unavailable. |
| **Priority** | Must when exact-location filtering is used |
| **Requirements** | FR-8.2 to FR-8.2.2, FR-8.3.1, NFR-2.5, NFR-3.2 to NFR-3.3, NFR-4.3 |

**Flow of events**

1. The system sends the origin and centre coordinates to the Routing Provider.
2. The system requests the estimate for the relevant Session day and start time, and the provider returns the journey time.
3. The system adds the selected buffer and records the effective travel time.

**Exceptions**

- **UC-07a.EX.1:** If no travel time is returned, the system marks travel time unavailable for that centre and continues with other candidates.

### UC-07b Evaluate Match

| Field | Value |
|---|---|
| **Actor** | Included system behaviour |
| **Description** | Apply the matching and failure rules to one candidate centre. |
| **Preconditions** | Child, preferences, centre and Session data are available; travel time is available if required. |
| **Postconditions** | The candidate has a matching result or one Failure Reason. |
| **Priority** | Must |
| **Requirements** | FR-8.3 to FR-8.5, FR-30 to FR-31, NFR-4.2 |

**Flow of events**

1. The system checks whether a Session fits an acceptable weekly time slot.
2. The system checks level, subject, preferred region and budget in the FR-31 order.
3. If an exact origin exists, the system checks the maximum travel time.
4. The system marks the candidate as matching when every applicable condition passes.
5. Otherwise, the system assigns the Failure Reason for the first failed condition.

### UC-08 Shortlist Centre

| Field | Value |
|---|---|
| **Actor** | Parent |
| **Description** | Add or remove a centre from the Parent's Shortlist. |
| **Preconditions** | The Parent is authenticated. |
| **Postconditions** | The Shortlist reflects the requested change. |
| **Priority** | Must |
| **Requirements** | FR-10 to FR-10.7 |

**Flow of events**

1. The Parent selects the shortlist control on a centre.
2. The system checks that the centre is not already saved and that the 10-centre limit has not been reached.
3. The system adds the centre, or removes it if the Parent selected a saved centre.
4. The system persists the Shortlist and updates the control.

**Alternative and exception flows**

- **UC-08.AC.1:** When the Shortlist is empty, the system displays the message specified by FR-10.7.
- **UC-08.EX.1:** If the centre is already saved, the system does not create a duplicate entry.
- **UC-08.EX.2:** If the Shortlist contains 10 centres, the system displays the message specified by FR-10.3.

### UC-09 Compare Shortlisted Centres

| Field | Value |
|---|---|
| **Actor** | Parent |
| **Description** | Compare two to four shortlisted centres for the selected child. |
| **Preconditions** | At least two centres are shortlisted and a Child Profile is selected. |
| **Postconditions** | A side-by-side comparison is displayed without modifying saved data. |
| **Priority** | Could |
| **Requirements** | FR-11 to FR-11.4 |

**Flow of events**

1. The Parent selects two to four shortlisted centres.
2. The system retrieves current details and matching results for the selected child.
3. The system displays one column per centre and rows for fee, region, compatible Sessions, subjects, levels, rating and matching verdict.
4. The system also displays travel and effective travel time when exact-location filtering is active.
5. The system identifies the lowest fee, shortest available travel time and highest rating.

**Exception**

- **UC-09.EX.1:** If fewer than two centres are selected, the system prompts the Parent to select at least two.

---

## 4. Traceability

The use-case requirement fields above agree with Section 8 of
`01-requirements-specification.md`. All referenced FR and NFR identifiers have been
checked against the revised specification.
