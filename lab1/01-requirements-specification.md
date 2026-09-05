# Software Requirements Specification — TuitionFinder SG

**Course:** SC2006 Software Engineering — Lab #1 Deliverable 1  
**Document:** Functional and Non-Functional Requirements  
**Version:** 1.1 (revised baseline)

---

## 1. Purpose and Scope

### 1.1 Purpose

TuitionFinder SG is a mobile-first web application that helps a parent find tuition
centres that match a selected child's academic needs and the parent's practical search
preferences. The match considers subject, academic level, budget, acceptable lesson
time slots, preferred regions and, when supplied, travel time from an exact starting
location.

### 1.2 Scope

The system covers account access through an external Identity Provider, management of
multiple Child Profiles, centre discovery, Search Preferences, explained matching,
shortlisting and comparison. Booking, payment, messaging, user reviews and management
of centre listings by centre staff are outside the project scope.

---

## 2. Users and External Actors

| Actor | Description |
|---|---|
| **Guest Visitor** | An unauthenticated user who may browse centres and view centre details. |
| **Parent** | An authenticated user who may manage multiple Child Profiles, preferences and a Shortlist. Parent generalises Guest Visitor. |
| **Identity Provider** | An external service such as Supabase Auth or Google Identity that performs registration, authentication and session management. |
| **Places Provider** | Supplies centre discovery, addresses, coordinates, ratings, contact details and opening hours. |
| **Routing Provider** | Supplies estimated travel time when an exact starting location is provided. |

---

## 3. Conventions and Terms

Each requirement has a unique identifier and uses **must**. Sub-requirements inherit the
scope of their parent requirement. `FR` identifies a functional requirement and `NFR`
identifies a non-functional requirement. FR-30 to FR-32 contain the matching rules cited
by FR-8. Terms are defined in `02-data-dictionary.md`.

---

## 4. Matching Rules

**FR-30 Matching rule.** A Session `t` at Tuition Centre `c` matches Child Profile `p`
and Search Preferences `s` when all of these conditions hold:

```
(1) t.day and [t.start, t.end] fit within one of s.availability_slots
(2) p.level is in c.levels_offered
(3) s.subject is in c.subjects_offered
(4) c.region is in s.preferred_regions
(5) c.fee_per_month is not more than s.budget
(6) s.origin_location is absent, or
    travel_time(s.origin_location, c.location) + s.buffer_minutes
    is not more than s.max_travel_minutes
```

**FR-31 Failure rule.** The first failed condition in FR-30 determines the displayed
Failure Reason.

| Order | Failed condition | Category | Example message |
|---:|---|---|---|
| 1 | Session outside a selected time slot | `TIME_SLOT_UNAVAILABLE` | "No selected time slot fits this session." |
| 2 | Level not offered | `LEVEL_NOT_OFFERED` | "Does not teach Primary 5." |
| 3 | Subject not offered | `SUBJECT_NOT_OFFERED` | "Does not offer Science." |
| 4 | Centre outside preferred regions | `REGION_NOT_PREFERRED` | "This centre is outside your selected regions." |
| 5 | Fee above budget | `OVER_BUDGET` | "$420 per month is above your $350 budget." |
| 6 | Journey exceeds maximum travel time | `TRAVEL_TIME_EXCEEDED` | "The journey is longer than your travel limit." |

If an exact origin was supplied but the Routing Provider returns no journey time, the
system uses `TRAVEL_TIME_UNAVAILABLE` instead of a verdict for that centre.

**FR-32 Ordering rule.** The default result order must be ascending travel time when an
exact origin is supplied, and ascending monthly fee otherwise.

---

## 5. Functional Requirements

### FR-1 Register with an Identity Provider

- **FR-1** The system must allow a Guest Visitor to start registration through the Identity Provider.
- **FR-1.1** The system must create or link one Parent account after the Identity Provider confirms registration.
- **FR-1.2** The system must not collect or store the Parent's external-provider password.

### FR-2 Log in and log out

- **FR-2** The system must allow a Guest Visitor to log in through the Identity Provider.
- **FR-2.1** The system must establish access to Parent-only functions after successful authentication.
- **FR-2.2** The system must allow a Parent to log out and end the application session through the Identity Provider.
- **FR-2.3** The system must display a clear error when the Identity Provider rejects or cannot complete an authentication request.

### FR-3 Guest access boundary

- **FR-3** The system must allow a Guest Visitor to browse Tuition Centres and view Tuition Centre details.
- **FR-3.1** The system must restrict Child Profile management, Search Preferences, matching, the Shortlist and comparison to a Parent.
- **FR-3.2** The system must prompt a Guest Visitor to register or log in when the visitor requests a Parent-only function.
- **FR-3.3** The system must return the Parent to the requested function after successful authentication.

### FR-4 Browse Tuition Centres on a map

- **FR-4** The system must display Tuition Centres as markers on an interactive map.
- **FR-4.1** The system must centre the map on the device location when permission is granted.
- **FR-4.2** The system must centre the map on the default Singapore geographic centre at 1.3521 N, 103.8198 E when device location is unavailable or permission is refused.
- **FR-4.3** The system must allow the user to pan and zoom the map.
- **FR-4.4** The system must allow the user to search for a location by place name or six-digit Singapore postal code and recenter the map on the selected result.
- **FR-4.5** The system must request Tuition Centres within a five-kilometre radius of the map centre from the Places Provider.
- **FR-4.6** The system must display at most 50 Tuition Centre markers for one map search.
- **FR-4.7** When a user selects a marker, the system must display a summary containing the centre name, straight-line distance from the map centre rounded to one decimal kilometre and provider rating.
- **FR-4.8** When the Places Provider returns no Tuition Centres, the system must display "No tuition centres found in this area."

### FR-5 View Tuition Centre details

- **FR-5** The system must display details for a selected Tuition Centre.
- **FR-5.1** The detail view must display the centre name, full address, contact telephone number, rating, review count and opening hours returned by the Places Provider.
- **FR-5.2** The detail view must display the academic levels offered from the project dataset.
- **FR-5.3** The detail view must display the subjects offered from the project dataset.
- **FR-5.4** The detail view must display the Session timetable as a table containing day, start time, end time and subject.
- **FR-5.5** The detail view must display the monthly fee in Singapore dollars.
- **FR-5.6** The detail view must label provider-supplied information with "Source: Places Provider."
- **FR-5.7** If the Places Provider request fails, the detail view must display "Live centre details are temporarily unavailable" while retaining project-dataset information.
- **FR-5.8** The detail view must provide an action that opens the selected centre in an external map application.

### FR-6 Manage Child Profiles

- **FR-6** The system must allow a Parent to create, view and edit multiple Child Profiles.
- **FR-6.1** Each Child Profile must contain a name, academic level and at least one subject.
- **FR-6.2** The system must offer academic levels from Primary 1 through Secondary 5.
- **FR-6.3** The system must offer the supported Subject list defined in the Data Dictionary.
- **FR-6.4** The system must allow the Parent to select a Child Profile for searching.
- **FR-6.5** The system must persist each Child Profile across sessions.
- **FR-6.6** The system must allow the Parent to delete a Child Profile after confirmation.

### FR-7 Set Search Preferences

- **FR-7** The system must allow a Parent to create, view and edit Search Preferences for a selected Child Profile.
- **FR-7.1** The system must require one subject selected from the Child Profile's subjects.
- **FR-7.2** The system must require a monthly budget between $50 and $2,000 inclusive.
- **FR-7.3** The system must allow the Parent to add one or more acceptable weekly time slots, each containing a day, start time and end time.
- **FR-7.4** The system must require at least one preferred region from North, South, East, West and Central.
- **FR-7.5** The system must allow the Parent to enter an optional exact starting location for the child's journey.
- **FR-7.6** When an exact starting location is entered, the system must allow a travel buffer from 0 to 60 minutes and a maximum travel time from 5 to 120 minutes.
- **FR-7.7** The system must validate that each time slot ends after it starts and does not overlap another slot on the same day.
- **FR-7.8** The system must persist Search Preferences for each Child Profile across sessions.

### FR-8 Find matching Tuition Centres

- **FR-8** The system must evaluate candidate Tuition Centres using FR-30 when the Parent requests a search for a selected Child Profile.
- **FR-8.1** The system must treat each Tuition Centre available in the active map or location-search area as a candidate so that centres outside the preferred regions can be identified as non-matching.
- **FR-8.2** When the Search Preferences contain an exact starting location, the system must request travel time from that location to each candidate from the Routing Provider.
- **FR-8.2.1** The system must request the travel-time estimate for the relevant Session day and start time rather than for the current time.
- **FR-8.2.2** If the Routing Provider does not return a travel time for a candidate, the system must place that candidate in the non-matching section with `TRAVEL_TIME_UNAVAILABLE` and continue evaluating the other candidates.
- **FR-8.3** The system must identify the Sessions whose day, start time and end time fit within at least one selected availability slot.
- **FR-8.3.1** When an exact starting location is present, the system must calculate effective travel time as the returned travel time plus the selected travel buffer.
- **FR-8.4** The system must classify a candidate as matching only when every condition in FR-30 holds for at least one Session.
- **FR-8.5** The system must assign the first applicable Failure Reason using FR-31 when a candidate does not match.
- **FR-8.6** The system must display matching and non-matching candidates in separate visual sections.
- **FR-8.7** For each matching candidate, the system must display the compatible Session day, start time and end time, monthly fee, region and selected availability slot.
- **FR-8.7.1** When travel time is available, the system must also display the returned travel time, effective travel time and exact starting location used.
- **FR-8.8** For each non-matching candidate, the system must display one plain-language sentence corresponding to its Failure Reason.
- **FR-8.8.1** For `TRAVEL_TIME_EXCEEDED`, the sentence must state the number of whole minutes by which the effective travel time exceeds the maximum travel time.
- **FR-8.9** The system must order the initial results using FR-32.
- **FR-8.10** The system must allow the Parent to reorder results by monthly fee or, when travel time is available, by travel time.
- **FR-8.11** The system must display the number of matching candidates and the number of non-matching candidates.
- **FR-8.12** The system must display the selected Child Profile and Search Preferences used for the evaluation.
- **FR-8.13** If no Child Profile is selected, the system must display "Create or select a child profile to find matching centres" and link to Child Profile management.
- **FR-8.14** If Search Preferences are missing or invalid, the system must identify the missing or invalid preference and link to Search Preferences.
- **FR-8.15** If no candidate matches, the system must display "No centres match your current preferences. Try changing your time slots, regions or budget."

### FR-10 Manage Shortlist

- **FR-10** The system must allow a Parent to add a Tuition Centre to a Shortlist.
- **FR-10.1** The system must allow shortlisting from the centre detail view and search results.
- **FR-10.2** The system must store each Tuition Centre at most once in the Shortlist.
- **FR-10.3** The system must limit the Shortlist to 10 Tuition Centres and display "Your shortlist is full. Remove a centre before adding another" when the limit is reached.
- **FR-10.4** The system must allow a Parent to remove a Tuition Centre from the Shortlist.
- **FR-10.5** The system must display each shortlisted centre's name, travel time when available, monthly fee and most recent matching verdict for the currently selected Child Profile.
- **FR-10.6** The system must persist the Shortlist across sessions.
- **FR-10.7** When the Shortlist is empty, the system must display "Your shortlist is empty. Add centres from search results or centre details."

### FR-11 Compare shortlisted Tuition Centres

- **FR-11** The system must allow a Parent to compare two to four shortlisted Tuition Centres.
- **FR-11.1** The comparison view must display one column for each selected Tuition Centre.
- **FR-11.2** The comparison view must display rows for monthly fee, region, compatible Session days and times, subjects, academic levels, provider rating and the most recent matching verdict for the selected Child Profile.
- **FR-11.2.1** When the active Search Preferences contain an exact starting location, the comparison view must also display travel time and effective travel time.
- **FR-11.3** The comparison view must visually identify the lowest monthly fee, shortest available travel time and highest provider rating among the selected centres.
- **FR-11.4** If fewer than two centres are selected, the system must display "Select at least two shortlisted centres to compare."

---

## 6. Non-Functional Requirements

These requirements are intentionally limited to qualities that a student project can
implement and demonstrate without large-scale performance or user studies.

### NFR-1 Usability

- **NFR-1.1** The interface must work on mobile and desktop screen sizes without horizontal page scrolling.
- **NFR-1.2** The system must display validation messages beside the relevant input.
- **NFR-1.3** The system must display monetary values in Singapore dollars and times with an AM or PM suffix.
- **NFR-1.4** The system must display a loading indicator while waiting for an external provider.

### NFR-2 Security and privacy

- **NFR-2.1** The system must send application traffic over HTTPS.
- **NFR-2.2** The system must delegate authentication and password handling to the Identity Provider.
- **NFR-2.3** The system must allow a Parent to access only their own Child Profiles, Search Preferences and Shortlist.
- **NFR-2.4** The system must not place API credentials in client-side source code.
- **NFR-2.5** The system must send the Routing Provider only the coordinates needed for a requested travel-time calculation.

### NFR-3 Reliability

- **NFR-3.1** The system must preserve saved Child Profiles, Search Preferences and the Shortlist after a page refresh or new login session.
- **NFR-3.2** The system must keep centre browsing available when the Routing Provider is unavailable.
- **NFR-3.3** The system must display a recoverable error and a retry action when an external provider request fails.

### NFR-4 Maintainability and compatibility

- **NFR-4.1** The application must run in a current standards-compliant web browser without additional installation.
- **NFR-4.2** The matching rule in FR-30 must be implemented in one reusable application component.
- **NFR-4.3** External Identity, Places and Routing Providers must be accessed through replaceable interfaces.
- **NFR-4.4** Source code and project deliverables must be maintained in the team repository.

---

## 7. Assumptions and Constraints

| ID | Statement | Impact if false |
|---|---|---|
| **A-01** | The Places Provider supplies sufficient Singapore centre coverage. | The prototype uses only the curated dataset. |
| **A-02** | The Routing Provider can estimate journeys between Singapore coordinates. | Exact-location travel filtering is disabled while other filters remain usable. |
| **A-03** | Parents can express recurring availability as weekly time slots. | Date-specific availability would be required. |
| **A-04** | A Parent may maintain multiple Child Profiles but searches for one selected child at a time. | Matching and comparison would need multi-child results. |
| **A-05** | The prototype uses a curated or synthetic dataset for levels, subjects, Sessions, regions and fees. | The matcher has incomplete centre information. |
| **C-01** | Authentication is handled by an external Identity Provider such as Supabase Auth or Google Identity. | A separate authentication design would be required. |
| **C-02** | The product is a mobile-first responsive web application. | Interface requirements must be revised for another platform. |

---

## 8. Requirements to Use Case Traceability

| Use case | Requirements realised |
|---|---|
| UC-01 Register Account | FR-1 to FR-1.2 |
| UC-02 Log In and Log Out | FR-2 to FR-2.3, FR-3.2 to FR-3.3 |
| UC-03 Browse Centres on Map | FR-3, FR-4 to FR-4.8 |
| UC-04 View Centre Details | FR-5 to FR-5.8 |
| UC-05 Manage Child Profiles | FR-6 to FR-6.6 |
| UC-06 Set Search Preferences | FR-7 to FR-7.8 |
| UC-07 Find Matching Centres | FR-8 to FR-8.15, FR-30 to FR-32 |
| UC-07a Compute Travel Time | FR-8.2 to FR-8.2.2, FR-8.3.1, NFR-2.5, NFR-3.2 to NFR-3.3, NFR-4.3 |
| UC-07b Evaluate Match | FR-8.3 to FR-8.5, FR-30 to FR-31, NFR-4.2 |
| UC-08 Shortlist Centre | FR-10 to FR-10.7 |
| UC-09 Compare Shortlisted Centres | FR-11 to FR-11.4 |
