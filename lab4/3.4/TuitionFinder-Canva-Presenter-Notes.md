# TuitionFinder - Canva presenter notes

Saved copy from [Canva](https://www.canva.com/design/DAHZXBTdW1s/edit), 7 November 2026. Eleven slides; narration, screen cues and preparation notes. Slide 5 contains condensed demo prompts to fit Canva's 5,000-character limit; the TXT/PDF script contains the full narration.

## Slide 1

SECTION 1 | 0:00-0:10 | PRODUCT INTRODUCTION

ON SCREEN: Slide 1, original application login screenshot.

SAY:
Hi! We'll walk you through TuitionFinder. It's an app for parents to find tuition lessons that fit their child's needs, budget and schedule.

NEXT: Slide 2 at 0:10; same speaker.

PREPARATION - NOT SPOKEN
Relaxed walkthrough for one TA. Use the narration as a guide and pause naturally for screen actions.
Six consecutive speaking sections; names remain unassigned. Prepared content ends at 13:00; reserve 13:00-15:00 for questions or recovery. These are timing budgets, not measured rehearsal results.

## Slide 2

SECTION 1 | 0:10-0:20 | THREE ROLES, ONE JOURNEY

ON SCREEN: Point to Parent, Centre and Administrator responsibilities.

SAY:
We'll show you the parent's side first, then switch over to the centre and admin accounts.

NEXT: Slide 3 at 0:20; same speaker.

REFERENCE - NOT SPOKEN
Parent finds, compares and enquires. Centre publishes lessons and replies. Administrator reviews registrations.
This is a role overview adapted from the use-case model, rather than the complete submitted UML diagram.

## Slide 3

SECTION 1 | 0:20-1:00 | SYSTEM ARCHITECTURE

ON SCREEN: Point to the interface, backend layers, database and gateways.

SAY:
Just a quick look at how we've put it together. We use React and TypeScript for the interface. On the backend, Express boundaries handle requests, controls run the application logic, and repositories access PostgreSQL. Gateways connect us to Supabase Auth and OneMap. We wire those parts together in our application setup. Prisma handles schema changes, while the pg library runs our queries. That way, we can change or test one part without having to work through everything else.

NEXT: Slide 4 at 1:00; same speaker.

REFERENCE / IF ASKED - NOT SPOKEN
React builds the interface; TypeScript is the language. Shared state means data used by multiple UI components, such as the selected child or logged-in account; the app uses React Context for this.
Express HTTP boundaries are API handlers: they check access and inputs, call controls, and return responses. Controls own application rules.
Prisma manages the database schema and migrations; pg executes runtime SQL and transactions. Prisma Client is not used for runtime queries.
Some controls also access Database directly for transactional writes; do not claim every query passes through a repository.
Sources: lab3/src/Application.ts; boundaries; controls; repositories; gateways; frontend/src/contexts.

## Slide 4

SECTION 1 | 1:00-1:30 | SEARCH AND PUBLICATION FLOWS

ON SCREEN: Trace preferences to matching, then registration to review and publication.

SAY:
These are the two flows you'll see in the demo. On the parent's side, we match published lessons to their saved preferences. If they've set a starting point, we estimate the journey too. On the centre's side, the admin approves ownership, then the centre publishes its lessons. We'll come back to matching later and show how it connects to our design, code and tests.

NEXT: Slide 5 at 1:30. Keep it visible for the demo context and order before switching to the application.

REFERENCE - NOT SPOKEN
Ranking for this demo: Fee, then Travel Time. Travel is an approximate planning estimate.
Approval establishes ownership. A complete published lesson is needed for public discovery.
Flow visual summarises the implementation and CD2/CD4, rather than reproducing the complete class diagrams.
Sources: MatchingControl, CentreRegistrationControl, CentreProfileControl.

## Slide 5

LIVE DEMO | 1:30-8:50 | SPEAKING SECTIONS 1-4

READY BEFORE START - NOT SPOKEN
Separate Guest, Parent, Centre and Admin sessions. Saved Secondary 3 Maths profile: North/North-East, S$50/hour, Tuesday 2-6 PM, Woodlands origin, Car; rank Fee then Travel Time.
A pre-saved: North, S$40/hour, Tuesday 4-5:30 PM.
B save live: North-East, S$50/hour, Tuesday 5-6 PM.
Prepare a conversation/reply, a complete lesson, and a new-centre form with a selected OneMap address and unique name.

SECTION 1 | 1:30-2:00 | CONTEXT AND ORDER
SHOW: Keep Slide 5 visible for this introduction, then open the prepared Parent profile/search summary.
SAY: Say we're a parent looking for Secondary 3 Maths in the North or North-East, within fifty dollars an hour, on Tuesday afternoons. We'll start with guest browsing, then use the parent's saved preferences to find, save and compare lessons, and message a centre. Then we'll show the centre publishing a lesson, registering a new centre, and the admin approving it. We'll finish by checking the new centre's public visibility.
HANDOVER 2:00: Leave the profile summary visible; next speaker switches to Guest Browse.

SECTION 2 | 2:00-3:50 | DISCOVERY AND MATCHING
2:00-2:30 SHOW: Guest Browse; change a filter, open a marker, then View centre.
SAY: I'll start with the guest view. You can browse published centres without signing in. When I change this filter, the map updates. Clicking a marker gives us a summary, and View centre opens the full details.
2:30-3:05 SHOW: Parent; reopen the saved child and preferences. Point to budget, availability, origin and ranking.
SAY: Now I'll switch to the parent's account. We've saved the child's details already, so I'll bring those up here. We have our budget, Tuesday availability and Woodlands starting point. We've chosen Car, and we'll rank by fee first, then travel time.
3:05-3:50 SHOW: Run matching once; inspect a qualifying lesson's fee, Tuesday slot and available journey estimate.
SAY: Here's a result that fits what we're looking for: the right subject and year, within budget, with a Tuesday slot we can make. The results follow the priorities we saved: fee first, then travel time. Any journey time shown here is an estimate to help with planning.
HANDOVER 3:50: Leave results visible with B ready to add.

SECTION 3 | 3:50-6:20 | SAVE, COMPARE AND MESSAGE
3:50-4:35 SHOW: B -> Add lesson -> check child and saved journey -> Save to shortlist -> Shortlist.
SAY: I'll save this one so we can compare it with a lesson we picked earlier. Check the child and journey, then Save to shortlist. Now we've got both options here.
4:35-5:20 SHOW: Select A and B of the same subject/year -> Compare lessons. Point to fees, times and saved journeys.
SAY: The North lesson is forty dollars an hour, four to five-thirty on Tuesday. The North-East lesson is fifty dollars an hour, five to six. Either would work, but they overlap, so we'd pick one. We can compare the saved journeys too; this doesn't request a new route.
5:20-5:50 SHOW: Parent thread; send: Is there space in the Tuesday Secondary 3 Mathematics group?
SAY: Say we want to check whether there's still a place. We can message the centre here, and our question appears in the conversation.
5:50-6:20 SHOW: Centre inbox; reply. Show the Parent update if it arrives within this slot.
SAY: The centre can reply in the same thread. The backend checks who's allowed to access it. I'll pass over here; we'll stay in the centre account.

SECTION 4 | 6:20-8:50 | PUBLICATION AND APPROVAL
6:20-7:20 SHOW: Existing approved centre; preview Edit centre details then cancel. Prepared lesson -> Save card -> Publish offered lessons -> View public listing.
SAY: We can edit contact details, description and hours here. Identity or location changes need review. I'll close this, save our prepared lesson, and publish it. The public listing lets us check that parents can see it.
7:20-7:50 SHOW: Submit the new-centre form -> Pending. Note the exact name.
SAY: We've filled this in beforehand and picked its OneMap address. It's now waiting for admin review, with no published lessons yet.
7:50-8:25 SHOW: Admin refresh -> exact Pending registration -> verify name -> reason -> approve -> recorded decision.
SAY: Approval lets the representative manage the centre and its lessons. They still need to publish a lesson before it appears in search.
8:25-8:50 SHOW: Centre refresh My centres -> same new centre -> empty lessons and Not visible.
SAY: It's approved but still hidden until its first complete lesson is published. I'll pass over now to explain the design choices behind that.
HANDOVER 8:50: Return to Slide 6.

RECOVERY - NOT SPOKEN
If a step fails, play only its recorded fallback chapter, then resume. Save full form entry, extra validation and the new centre's first publication for Q&A. Rehearse twice against main cecf2cc.

## Slide 6

SECTION 5 | 8:50-9:50 | BENEFITS, OPTIMISATION AND UPGRADES

ON SCREEN: Slide 6. Point to product benefits and the RoutingGateway upgrade example.

SAY:
A couple of choices are worth pointing out here. We compare the actual lesson slots and keep the journey details saved with them. We also keep approval separate from publication, as you just saw with the new centre.

We've tried to avoid repeating work where we can. Matching caches up to a thousand result sets for ten minutes and checks they're still valid before reranking. Map clusters load in batches of twenty. Messaging pauses updates when its view is hidden and waits longer after failures. We haven't measured the production speed-up yet.

If we wanted to add another routing provider later, we'd write a RoutingGateway adapter and connect it in our application setup. TravelControl would keep using the same interface. We'd test the adapter's contract and integration. Our matching tests already use fake gateways to avoid live provider calls.

NEXT: Slide 7 at 9:50; same speaker.

REFERENCE - NOT SPOKEN
RoutingGateway: lab3/src/gateways/ports.ts. Current adapter: OneMapRoutingGateway. A new provider is a proposed upgrade, not an implemented claim.
Sources: MatchingControl, DiscoveryControl, ConversationContext, visiblePolling, Application.ts.

## Slide 7

SECTION 5 | 9:50-10:40 | UC-07: REQUIREMENT, DESIGN AND CODE

ON SCREEN: Slide 7. Have UC-07, CD2, MatchingControl.ts and the test evidence open in focused tabs.

9:50-10:15 | REQUIREMENT - SAY:
For the traceability part, we'll use use case seven, Find Matching Centres. It starts with the parent's saved child profile and preferences. Seven B checks suitability, while Seven A handles travel. The rule is that the same lesson has to fit the child's subject and year, budget, and available times.

10:15-10:40 | DESIGN AND IMPLEMENTATION
SHOW: MatchingControl and TravelControl in CD2, then the evaluateCandidate filters.
SAY: You can see that split in class diagram two: MatchingControl runs the matching, and TravelControl handles the journey. In the evaluateCandidate method, each filter narrows the same set of lesson sessions. That prevents us from taking a cheap price from one lesson and a suitable time from another. Repository and gateway interfaces let us supply controlled data in tests. I'll pass over here to show you the tests for this.

HANDOVER 10:40: Advance to Slide 8; Section 6 continues this same trace into tests.

PREPARATION - NOT SPOKEN
Use focused excerpts, not scrolling through full documents. Reconcile diagrams with the demo build; older complete exports contain retired behaviour.
Sources: lab3/deliverables/1-use-case-model/Use_Case_Descriptions.pdf; deliverables/2-design-model/class-diagram/CD2_Parent_Discovery_and_Matching.pdf; src/controls/MatchingControl.ts; test/matching-black-box.test.ts; test/matching-white-box.test.ts.

## Slide 8

SECTION 6 | 10:40-11:50 | TEST EVIDENCE AND SCOPE

ON SCREEN: Slide 8. Continue the UC-07 -> CD2 -> MatchingControl -> tests chain from Slide 7.

10:40-11:15 | BLACK BOX
SHOW: BB01 in matching-black-box.test.ts, its input/expected/actual evidence and the dated run in MATCHING_TESTING.md. Label the older monthly-price fixture.
SAY: For black box testing, we split the fee cases into equivalence classes: within budget, over budget, or no known fee. At a monthly budget of three hundred, fees just below and exactly at the limit pass; one cent above fails. An unknown fee fails too. The test data here is from the older monthly-price version; the demo you just saw uses hourly prices. Our recorded run on thirty-first October passed all sixty-four tests in the selected suite.

11:15-11:50 | WHITE BOX
SHOW: evaluateCandidate early returns with WB01, then reapplyRanking guards with WB04/WB05. Label these branch/guard checks.
SAY: The white box tests check rejection before routing, plus ownership, changed inputs and cache expiry. The cache is valid just before ten minutes and stale at the limit. These are branch and guard checks. Formal basis-path coverage still needs control-flow graphs, complexity calculations and executed independent paths for two methods. That evidence is still outstanding.

NEXT: Slide 9 at 11:50; same speaker.

REFERENCE - NOT SPOKEN
BB01 monthly budget 300: 299.99 and 300 pass; 300.01 and unknown fail.
Expiry: 599,999 ms valid; 600,000 ms stale; 600,001 ms stale.
64 tests is the historical selected-suite result recorded on 31 October, not a fresh run today. Separate matching/map or polling suite counts are not substitutes.
Formal basis-path worksheet for two methods was not found during script review. Show it only if completed and checked; candidate methods are evaluateCandidate and reapplyRanking, accounting for decisions and loops.
Sources: lab3/docs/MATCHING_TESTING.md; matching-black-box.test.ts; matching-white-box.test.ts.

## Slide 9

SECTION 6 | 11:50-12:30 | SECURITY AND DELIVERY

ON SCREEN: Slide 9. Show backend access checks, CI jobs and deployment configuration. Show current hosted status only if verified.

SAY:
On the backend, we check identity, role, account status and ownership. We validate inputs, use parameterised SQL, and group related writes in transactions. GitHub Actions is set up for builds, browser tests and PostgreSQL checks. All jobs must pass the CI gate. Render is configured to deploy main after those checks and run migrations at startup. We'd check the hosted status separately to confirm it's healthy.

NEXT: Slide 10 at 12:30; same speaker.

REFERENCE - NOT SPOKEN
Conversation access is limited to authorised participants. Centre operations require ownership. Access is enforced by the backend, not only by hiding UI buttons.
Configuration shows the intended CI/deployment setup; it does not establish current production or CI health.
Sources: HttpBoundary, ConversationControl, Database, boundaries/middleware.ts; .github/workflows/ci.yml; render.yaml; lab3/pipeline/DEPLOYMENT.md.

## Slide 10

SECTION 6 | 12:30-13:00 | CLOSING RECAP

ON SCREEN: Slide 10. Point to the parent, centre and administrator workflows.

SAY:
That's everything we wanted to show you. We went through the parent, centre and admin flows, then followed matching through the design, code and tests. The gateway setup also gives us a way to add another routing provider later.

NEXT: Advance to Slide 11 for the final thanks and questions, within the same closing slot. Finish prepared content by 13:00.

PREPARATION - NOT SPOKEN
Slide 11 adds no extra speaking time. Keep 13:00-15:00 for questions or recovery.
Full form entry, extra validation and the new centre's first publication are optional Q&A demos.
Submission preparation still includes reconciling design documents and completing formal basis-path evidence. These slides do not establish that those tasks are complete.
The updated local walkthrough is 5:08; the older repository export is 4:01. The deck does not replace the separate video submission.

## Slide 11

SECTION 6 | FINAL THANKS AND QUESTIONS | FINISH BY 13:00

ON SCREEN: Slide 11. Keep this slide visible during Q&A.

SAY:
Thanks! Anything you'd like us to go back to?

PREPARATION ONLY - POSSIBLE TA QUESTIONS AND ANSWERS
Use these if asked; they are not part of the timed narration.

Q1. What do shared state and Express HTTP boundaries mean in your architecture?
Answer: Shared state is information several parts of the React interface use, like the selected child or logged-in account. We share it through React Context. The Express boundaries are our API handlers. They check access and inputs, call the controls, and return the response. The controls handle the application rules.

Q2. Why are you using both Prisma and pg?
Answer: They do different jobs in our app. Prisma manages the database structure and migrations. We use pg to run SQL queries and transactions while the app is running. So we're using Prisma for schema changes, rather than Prisma Client for runtime queries.

Q3. How do you make sure a matching result really fits the parent's needs?
Answer: We apply the subject, year, budget and timetable checks to the same lesson session. That stops us from combining a cheap price from one lesson with a suitable time from another. We then rank qualifying results using the saved priorities. Ranking doesn't make an unsuitable lesson qualify.

Q4. Why doesn't an approved centre appear in search straight away, and can another centre edit it?
Answer: Approval gives the representative ownership and permission to manage that centre. They still need to publish a complete lesson before it appears in public search. The backend also checks the user's role and ownership, so hiding an edit button isn't our only protection against another centre changing it.

Q5. How would you add a different routing provider?
Answer: We'd write an adapter that implements RoutingGateway and connect it in the application setup. TravelControl would keep using that interface. We'd check the provider's capabilities and add contract and integration tests. It's an extension point we've designed for; another provider isn't implemented yet.

Q6. What does your testing evidence prove, and what's still missing?
Answer: The recorded 31 October run shows sixty-four tests passing in the selected suite. The black box examples check fee categories and budget boundaries; the white box examples check branches and guards. That's historical evidence. Formal basis-path coverage for two methods still needs the graphs, complexity calculations and executed independent paths documented.

Finish by 13:00; reserve 13:00-15:00 for questions or recovery.
