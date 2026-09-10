# UI Mockups — TuitionFinder SG

Historical baseline: the current thirteen-screen set is in [completed-documents/ui-mockup-new](../completed-documents/ui-mockup-new/README.md). Open the [current gallery](../completed-documents/ui-mockup-new/index.html) for centre accounts, administrator workflows, messaging, transport comparisons and ranking.

**Course:** SC2006 Software Engineering — Lab #1 Deliverable 4  
**Fidelity:** Low-fidelity mobile wireframes at 440 × 900 pixels

Open `index.html` to view the eight screens. The wireframes remain elicitation aids;
the revised SRS and use-case documents are the authority for system behaviour.

## Screen Traceability

| Screen | Purpose | Use case |
|---|---|---|
| 01 | Browse Centres on Map | UC-03 |
| 02 | View Centre Details | UC-04 |
| 03 | Register or Log In | UC-01, UC-02 |
| 04 | Manage Child Profiles | UC-05 |
| 05 | Set Search Preferences | UC-06 |
| 06 | Find Matching Centres | UC-07, UC-07a, UC-07b |
| 07 | Shortlist Centre | UC-08 |
| 08 | Compare Shortlisted Centres | UC-09 |

## Revised Interaction Decisions

- Authentication controls launch the external Identity Provider; the application does not define password rules or collect provider passwords (FR-1 to FR-2.3).
- Child Profile management supports multiple profiles and collects only name, academic level and subjects (FR-6 to FR-6.6).
- Search Preferences collect the selected child, subject, budget, one or more weekly time slots, preferred regions and an optional exact starting location (FR-7 to FR-7.8).
- Travel buffer and maximum travel time appear only when an exact starting location is supplied (FR-7.5 to FR-7.6).
- Results show matching and non-matching centres with one reason for each non-match (FR-8.4 to FR-8.10).

## HCI Principles

- The current child and active preferences remain visible on result and comparison screens so the result context is clear (FR-8.12).
- Matching and non-matching results use labels and icons as well as colour.
- Validation appears beside the relevant input (NFR-1.2).
- Provider loading and failure states include visible progress or a retry action (NFR-1.4, NFR-3.3).
- The responsive layout avoids horizontal page scrolling on mobile and desktop (NFR-1.1).

## Regenerating PNG Images

After changing an SVG, regenerate its PNG with the existing headless-browser workflow
used by the project so that the editable SVG and submitted PNG remain consistent.
