# Section 3.4 Presentation and Application Video

Team **TDDA_G5** presents TuitionFinder in a fifteen-minute online session. The application video is a separate submission. This bundle was updated on **7 November 2026**.

## Current presentation bundle

- [Presentation and live demo script (PDF)](TuitionFinder-Live-Presentation.pdf)
- [Editable presentation script (TXT)](TuitionFinder-Live-Presentation.txt)
- [Canva slides (PDF, 11 slides)](TuitionFinder-Canva-Slides.pdf)
- [Editable slides with presenter notes (PowerPoint)](TuitionFinder-Canva-Slides.pptx)
- [Presenter notes, including final-slide Q&A](TuitionFinder-Canva-Presenter-Notes.md)
- [Original editable Canva deck](https://www.canva.com/design/DAHZXBTdW1s/edit)

The script uses conversational wording for a walkthrough with one TA. It has six consecutive, unassigned speaking sections, thirteen minutes of prepared content and two minutes for recovery/questions. The six suggested TA questions and answers at the end are preparation material, outside the timed narration.

The current deck has eleven slides: introduction, roles, architecture, search/publication flows, live demo, benefits/engineering, UC-07 traceability, testing, security/delivery, workflow recap, and final thanks/questions. Slide 5 introduces the parent scenario and demo order; its notes contain condensed action and narration prompts to fit Canva's 5,000-character limit. The TXT/PDF contains the full script. The final slide's notes contain all six Q&A answers. The PowerPoint export contains eleven slides and eleven presenter-note pages.

## Updated application video

- [Current application video - 5:08, 1080p](TuitionFinder-Walkthrough-Gabriel-Updated.mp4)
- [Subtitles](TuitionFinder-Walkthrough-Gabriel-Updated.srt)
- [Video metadata, SHA-256 and verification scope](TuitionFinder-Walkthrough-Gabriel-Updated-Verification.json)

The current export runs **307.967 seconds**, within Lab 5's 5-7 minute range. Packaging checks confirmed H.264 video, AAC audio, 1920 x 1080 resolution, and a SHA-256 matching the recorded updated-export verification. That earlier verification records a successful full decode and subtitle checks; this packaging update does not claim a fresh full decode or a new review of the footage, narration or application.

## Demo order and prepared scenario

Use a saved Secondary 3 Mathematics profile: North/North-East, S$50/hour budget, Tuesday 2-6 PM, Woodlands origin and Car. Rank by Fee, then Travel Time.

Follow guest browsing, parent preferences and matching, lesson saving/comparison, parent enquiry and centre reply, existing-centre lesson publication, new-centre registration, administrator approval, and the same newly approved centre's private, empty-lesson outcome. Approval establishes ownership; public discovery still requires a complete published lesson.

| Section | Time | Content |
| --- | --- | --- |
| 1 | 0:00-2:00 | Introduction, system design, demo context and order |
| 2 | 2:00-3:50 | Public discovery, preferences and matching |
| 3 | 3:50-6:20 | Saving, comparison and messaging |
| 4 | 6:20-8:50 | Centre publication, registration and approval |
| 5 | 8:50-10:40 | Optimisation, upgrades and design traceability |
| 6 | 10:40-13:00 | Testing, security, delivery and closing |

The UC-07 requirement/design/code/test trace continues across Sections 5 and 6. Finish the Slide 10 recap and Slide 11 thanks by 13:00; reserve 13:00-15:00 for recovery or questions.

## Evidence and rehearsal limits

Lab 4 describes a fifteen-minute demo; Lab 5 suggests about twenty minutes overall and 13-15 minutes of live product demonstration. This compressed schedule follows the later fifteen-minute online-session brief recorded by the team. Two actual timed rehearsals are still required.

UI instructions target application source `cecf2cc`: Fee and Travel Time ranking, immediate Add lesson confirmation and Save to shortlist, and direct owner contact edits with identity/location changes subject to registration review. This documentation branch's application source is older; use the matching application build for rehearsal.

Testing numbers remain explicitly dated: the 31 October MatchingControl report records 64 selected tests. The separate 1 November review records 23 matching/map and 13 polling cases. These are different suites, and no fresh application test run is claimed here. BB01 uses an older monthly-price fixture, while the live demo uses hourly prices.

Remaining submission preparation includes reconciling design exports with the current app and completing formal basis-path evidence for two complex methods. Branch/guard tests alone do not establish formal basis-path coverage. The script and Q&A state this limitation.

## Earlier repository export (retained for history)

- [Earlier application video - 4:01](SC2006_TuitionFinder_Application_Demo_FINAL.mp4)
- [Earlier screen actions and narration](TuitionFinder-Application-Video.txt)
- [Earlier scene, caption and narration timings](TuitionFinder-Video-Timeline.json)
- [Earlier video verification](TuitionFinder-Video-Verification.json)

These files describe the older 4:01 video, not the current 5:08 export. Registration footage demonstrates malformed-email and mismatched-password validation only; it does not depict successful signup. The accepted recording triggered no Supabase Auth requests or confirmation email. See the earlier video script for recording limits.

Section 3.4 sits alongside `coding-agent-exercise`, which contains the section 3.3 exercises.
