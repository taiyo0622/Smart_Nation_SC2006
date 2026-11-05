# Section 3.4 Presentation and Application Video

Team **TDDA_G5** presents TuitionFinder in a fifteen-minute online session, following the lecturer's presentation brief. The application video is a separate submission.

## Application video — final submission

- [Final application video — 4:01, 1080p](SC2006_TuitionFinder_Application_Demo_FINAL.mp4)
- [Exact screen actions and narration](TuitionFinder-Application-Video.txt)
- [Machine-readable scene, caption and narration timings](TuitionFinder-Video-Timeline.json)
- [Verified export metadata and video SHA-256](TuitionFinder-Video-Verification.json)

The current edit runs **4:01**, within the five-minute limit. It follows Guest discovery → registration validation → a clearly labelled prepared Parent account → matching, saved comparison and enquiry → Centre reply and lesson publication → a separate new registration → Administrator approval → the same centre’s private, empty-lesson outcome. It retains the approved application-footage style, visible native menus, purposeful cursor movement and narration aligned with the shown controls. Ratings and the administrator account-filtering detour are omitted.

Registration demonstrates malformed-email and mismatched-password validation only. The accepted take made **zero Supabase Auth requests** and triggered no confirmation email; it does not depict successful signup. Contact edits save directly, while identity/location changes follow registration review. The script includes precise recording and request-limit instructions. Previously verified application footage is reused, and no deleted demonstration records were recreated for this revision.

## Live presentation and demonstration

- [Presentation and live demo script](TuitionFinder-Live-Presentation.pdf)
- [Editable script](TuitionFinder-Live-Presentation.txt)

The five-page script provides speaking notes and screen actions for six supporting slides and a live application demonstration. It budgets thirteen minutes of content, with two minutes for recovery or questions. It covers the product, architecture and data flows, Parent, Centre and Administrator scenarios, and engineering evidence. The architecture explanation lists Supabase Auth and OneMap.

The demonstration uses generic prepared data: a Secondary 3 Mathematics profile, North and North-East, a S$50 hourly budget, Tuesday from 2 to 6 PM, a Woodlands origin, Car, and Fee, Travel Time and Rating priorities. Explain the controls and their results directly.

Begin the Parent feature demonstration at 2:10. Prepare the saved profile and preferences beforehand. Demonstrate one map change, one matching result, one cart save and one comparison. After the centre replies, preview its existing centre's details editor, then add and publish one prepared lesson and use View public listing to show the new lesson. Centre detail submissions require administrator review; they do not become public immediately. The centre segment has one minute; the closing has thirty seconds, retaining the thirteen-minute budget. Then submit the completed new-centre form, approve that same registration in the Administrator account, and return to My centres to show the newly approved centre with no published lessons. Explain that it stays hidden publicly until its first complete lesson is published. Full field entry, validation examples and account edits are available for Q&A.

The optimisation explanation covers bounded matching-cache reuse, map clustering with twenty-member pages, and visibility-aware messaging polling. On 1 November 2026, the focused matching/map tests passed 23 cases and messaging polling passed 13 cases on checkout `0db7e43`, which incorporated `origin/main` at `4b59141`. The testing segment uses concrete budget-boundary, early-return and cache-expiry examples from [MatchingControl testing](../../lab3/docs/MATCHING_TESTING.md). These are behaviour checks, not performance benchmarks. See [implementation review and rehearsal record](Implementation-Review.txt).

The schedule remains a budget. Two uninterrupted timed rehearsals on the actual demonstration system are pending; include role switches, saves and provider waits and finish the main content by 13:00.

The five-minute application video is a separate submission item. It can also supply a fallback chapter for a failed live step; playing the complete video is not budgeted inside the fifteen-minute presentation.

Section 3.4 sits alongside `coding-agent-exercise`, which contains the section 3.3 exercises.
