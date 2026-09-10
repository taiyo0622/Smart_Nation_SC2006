# TuitionFinder SG — Data Dictionary

Data Dictionary

for

TuitionFinder SG

Version 1.4 — Lab 1

Prepared by SC2006 Project Team

NTU SC2006 Software Engineering

10 September 2026

Revision History

| Name | Date | Reason For Changes | Version |
| --- | --- | --- | --- |
| SC2006 Project Team | 5 Sep 2026 | Transferred the Lab 1 data dictionary baseline into the supplied template | 1.1 |
| SC2006 Project Team | 6 Sep 2026 | Completed the ShortlistEntry definition; added attributes and relationships to the TuitionCentre, Session, AvailabilitySlot and Shortlist definitions; renamed FeasibilityVerdict to MatchResult and PlaceSnapshot to PlacesSnapshot; repointed Match to requirement 7.2; removed the duplicate Availability slot entry. | 1.2 |
| SC2006 Project Team | 6 Sept 2026 | Updated the Region definition to use North, South, East, West and Central, consistent with the SRS and use-case specification; expanded the Subject definition to explain its use in ChildProfile and SearchPreferences and list the 13 supported subjects. | 1.3 |
| SC2006 Project Team | 10 September 2026 | Added tuition-centre registration and approval, centre profile editing, parent messaging, transport comparison and ranking, administrator account management, and explicit guest access limits; synchronised diagrams and traceability. Aligned the diagrams with current IDs and administrator actions. Added typed fields, enumerations, ownership, lifecycle and transient-data constraints. | 1.4 |

# Entity Overview

Account represents identity, role and account status. Parent is its PARENT domain record; centre ownership and administrator privileges derive from their respective account roles. Guest Visitor is an unauthenticated state.

Parent owns ChildProfiles, SearchPreferences, AvailabilitySlots and one Shortlist. Public centre data is separated from private drafts and submitted registration snapshots. Decisions and administrative changes retain their history.

Conversation joins one Parent and one centre, with Messages restricted to its participants. Travel estimates, live place snapshots, matching outcomes, failure explanations and guest filters remain transient.

*Diagram embedded in the corresponding Word document; editable sources are linked from the document index.*

Figure 1. Stored conceptual relationships; detailed conditional cardinalities are defined below.

# Glossary

| Term | Definition |
| --- | --- |
| Identity Provider | External service that performs registration, authentication and session handling. |
| Preferred region | A selected Singapore region in which the Parent is willing to consider a centre. |
| Exact starting location | Optional address or map point from which a journey estimate is requested. |
| Candidate | A centre available in the active map or location-search area and evaluated against the preferred-region filter. |
| Match | A candidate satisfying every applicable academic, schedule, preferred-region, budget and journey condition set out in requirement 7.2. |
| Transient | Existing only during a request and not saved to application storage. |
| Parent | An authenticated Parent's domain record; the latest baseline's ownership semantics are retained. |
| ChildProfile | Minimum academic data for one child. A child's home, school and dismissal times are not profile attributes; the optional origin is a SearchPreference. |
| SearchPreferences | One saved preference set per child, with academic, budget, timetable, region, optional travel and result-ranking choices. |
| AvailabilitySlot | A recurring weekly interval in Asia/Singapore containing an acceptable lesson in its entirety. |
| TuitionCentre | A public provider/curated centre or the target of a private registration. Only approved centre-managed data is published. 'Budget' in a centre profile is represented by the advertised monthly fee. |
| Session | One recurring lesson for one subject and level; every matching condition must hold for the same Session. |
| PlacesSnapshot | Live information from the Places Provider; each missing field is explicitly unavailable. |
| MatchResult | The result for one centre under one child and preference context, using current published offering data. |
| FailureReason | The first applicable explanation in the SRS's fixed precedence order. |
| Shortlist | The Parent's saved set of centre references, with up to ten distinct entries. |
| ShortlistEntry | One saved centre reference. Names, fees, approval and matching results are current display projections, not persisted matching snapshots. |
| Level | The standard academic levels in Singapore’s education system from primary to secondary school. (e.g Primary 3, Secondary 2) |
| Subject | An academic subject offered for tuition and selected in a ChildProfile or SearchPreferences. Supported subjects are English, Mathematics, Science, Chinese, Malay, Tamil, Additional Mathematics, Physics, Chemistry, Biology, History, Geography and Literature. |
| Weekday | The days of the week used for scheduling and checking availability slots. |
| Region | Geographic categories used to filter tuition centres: North, South, East, West and Central. |
| FailureCategory | The exact programmatic reason a tuition centre failed to match a Parent’s search criteria. (e.g TIME_SLOT_UNAVAILABLE) |
| Guest Visitor | Unauthenticated public search/filter/view state; no stored guest account. |
| Tuition Centre Representative | An ACTIVE TUITION_CENTRE account; can manage owned drafts/profiles, with messaging requiring effective approval. |
| System Administrator | An ACTIVE SYSTEM_ADMIN account allowed to manage accounts and review registrations, without message-content access. |
| Approved centre | An approved current registration and ACTIVE authorised managing account. Registration review does not guarantee educational quality. |
| Primary transport mode | The saved mode used for travel feasibility and ranking; alternative modes do not replace it without confirmation. |
| Ranking priorities | An ordered list applied lexicographically within separate match/non-match result sections. |

# Account

A locally authorised identity. Guest Visitor is not an Account. Roles control capabilities; account status and centre approval are separate states.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| accountId | UUID; primary key | Stable local identifier, retained after logical removal. | 1.2, 15.1, 20.5 |
| identityIssuer; identitySubject | Strings; pair unique; subject null while INVITED | Provider identity binding; ACTIVE accounts require both values. No local password. | 1.2, 1.3, 20.2, 20.3 |
| displayName | String; 1–64 trimmed characters | Name shown in account views and participant labels. | 20.2, 20.4 |
| contactEmail | Email string; non-empty | Contact/invitation address. Duplicate outstanding invitations are rejected. | 15.2, 20.2, 20.3 |
| role | AccountRole | Exactly one of PARENT, TUITION_CENTRE, SYSTEM_ADMIN. A role change must satisfy dependent-record constraints. | 2.2, 20.4, 20.9 |
| status | AccountStatus | INVITED, ACTIVE, SUSPENDED or REMOVED; only ACTIVE receives role access. | 2.9, 20.5, 20.6 |
| createdAt; updatedAt; removedAt | UTC instants; removedAt nullable | Server-managed lifecycle timestamps; logical removal retains references. | 20.5, 20.8 |

One PARENT Account has exactly one Parent; a TUITION_CENTRE Account can manage zero or more TuitionCentres and submit registrations. An administrator is an Account with SYSTEM_ADMIN role, not a public sign-up type.

# Parent

An authenticated Parent's domain record; the latest baseline's ownership semantics are retained.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| parentId | UUID; primary key | Parent identifier. | 5.8, 8.9 |
| accountId | UUID; unique foreign key to Account | Must refer to a PARENT account. | 1.2, 2.5 |

Owns zero or more ChildProfiles, exactly one Shortlist, and zero or more Conversations. Account removal revokes access to these records without leaving dangling references.

# ChildProfile

Minimum academic data for one child. A child's home, school and dismissal times are not profile attributes; the optional origin is a SearchPreference.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| childId | UUID; primary key | Child profile identifier. | 5.1 |
| parentId | UUID; foreign key to Parent | Owning Parent; checked on every protected request. | 5.8, 12.3 |
| name | Non-empty string | Display name distinguishing children. | 5.2 |
| level | Level | One supported level P1–P6 or S1–S5. | 5.2, 5.3 |
| subjects | Non-empty set of Subject | Subjects available for this child's search preference. | 5.2, 5.4 |

Parent 1 to 0..* ChildProfile; ChildProfile 1 to 0..1 SearchPreferences. Confirmed child deletion also removes its saved preferences and AvailabilitySlots.

# SearchPreferences

One saved preference set per child, with academic, budget, timetable, region, optional travel and result-ranking choices.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| preferencesId | UUID; primary key | Preference-set identifier. | 6.1 |
| childId | UUID; unique foreign key to ChildProfile | Selected child whose owner controls the preferences. | 6.1, 6.10 |
| subject | Subject; member of ChildProfile.subjects | Selected subject for this search. | 6.2 |
| budget | Integer; S$50–S$2,000 inclusive | Hard upper bound on advertised monthly fee, not a ranking weight. | 6.3, 19.2 |
| preferredRegions | Non-empty set of Region | Regions acceptable to the Parent. | 6.5 |
| originAddress; originLocation | Optional string and Coordinate | Resolved exact journey origin; both are absent when travel filtering is off. | 6.6, 12.5 |
| bufferMinutes | Integer; 0–60 when origin exists | Added to every mode's provider estimate. | 6.7, 7.4 |
| maxTravelMinutes | Integer; 5–120 when origin exists | Maximum effective journey for the primary mode. | 6.7, 18.6 |
| primaryTransportMode | TransportMode; default PUBLIC_TRANSPORT | Exactly one mode determines travel feasibility and travel-time ranking; inactive without origin. | 6.11, 18.6 |
| comparisonModes | Set of 2–4 distinct TransportModes including primary | Default PUBLIC_TRANSPORT, CAR, BUS; inactive without origin. | 6.12, 18.2 |
| rankingPriorities | Ordered list of 1–3 distinct RankingCriteria | Defaults to TRAVEL_TIME then MONTHLY_FEE with origin, MONTHLY_FEE otherwise. TRAVEL_TIME requires origin. | 6.12, 19.1–19.7 |
| updatedAt | UTC instant | Identifies the preference context used for current results. | 6.9, 19.6 |

Belongs to one ChildProfile and owns one or more AvailabilitySlots. Ranking is lexicographic; transport comparison does not replace the primary mode without Parent confirmation.

# AvailabilitySlot

A recurring weekly interval in Asia/Singapore containing an acceptable lesson in its entirety.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| slotId | UUID; primary key | Slot identifier. | 6.4 |
| preferencesId | UUID; foreign key to SearchPreferences | Owning preference set. | 6.1, 6.4 |
| day | Weekday | Weekly availability day. | 6.4 |
| startTime; endTime | Local times; end later than start | Slots in one set may not overlap on the same day. Overnight slots are outside this model. | 6.8 |

SearchPreferences 1 to 1..* AvailabilitySlot.

# TuitionCentre

A public provider/curated centre or the target of a private registration. Only approved centre-managed data is published. 'Budget' in a centre profile is represented by the advertised monthly fee.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| centreId | UUID; primary key | Stable local key, including centres with no Places Provider identifier. | 3.12, 15.3 |
| placeId | Optional unique provider string | External listing identity, used to link rather than duplicate a claimed listing. | 4.1, 15.3 |
| ownerAccountId | Optional foreign key to Account | At most one managing TUITION_CENTRE account; assigned by approval or administrator-reviewed transfer. | 15.7, 20.9, 21.4 |
| businessIdentifier | Optional string for imported listings; required for registration | Business identifier verified during registration; branches distinguished by address. | 15.2, 15.3 |
| name; description | Name required for public listings; optional description | Published centre identity and description. | 4.1, 16.2 |
| address; postalCode; location | Address, six-digit Singapore code, Coordinate | Published location; identity/location changes require review. | 15.2, 16.7 |
| contactEmail; phoneNumber; openingHours | Optional imported values; contact fields required for registration | Contact and opening information with provenance. | 4.1, 15.2, 16.2 |
| region | Region; required for a published centre-managed profile | Centre's geographic region. | 6.5, 16.3 |
| levelsOffered; subjectsOffered | Non-empty sets for published centre-managed profiles | Supported levels and subjects; imported missing values are explicitly unavailable. | 4.2, 16.3, 16.4 |
| feePerMonth | Optional non-negative integer SGD; required for centre-managed publication | Advertised monthly tuition fee used for budget filtering and ranking. | 4.4, 16.3, 19.2 |
| offeringSource | OfferingSource | CURATED, SYNTHETIC or CENTRE_MANAGED; provider fields carry separate attribution. | 4.10 |
| isPublic | Boolean | True for a public imported listing or approved publication; false for a new private application target. | 3.12, 15.7 |
| currentApprovedRegistrationId | Optional foreign key to approved CentreRegistration | Most recent accepted published identity/ownership approval; a denied later proposal does not replace it. | 16.7, 21.4, 21.5 |
| publishedAt; updatedAt | Optional UTC instants | Publication and published-profile update times. | 16.5 |
| isApproved | Derived Boolean; not independently editable | True when current registration is APPROVED, ownership agrees and the owner account is ACTIVE with TUITION_CENTRE role. | 4.8, 20.6, 21.8 |

A published centre-managed profile has 1..* Sessions; imported listings or private targets may have 0..* when offering data is unavailable. A centre has 0..1 managing account, 0..1 CentreDraft, 0..* registrations, shortlist references and conversations.

# Session

One recurring lesson for one subject and level; every matching condition must hold for the same Session.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| sessionId | UUID; primary key | Stable tie-breaker when selecting a representative Session. | 7.16 |
| centreId | UUID; foreign key to TuitionCentre | Centre offering the lesson. | 4.3, 16.2 |
| day; startTime; endTime | Weekday and local times | Asia/Singapore; end strictly later than start. | 4.3, 16.3 |
| subject; level | Subject and Level | Each must belong to the corresponding centre's offered set. | 7.2, 16.3 |

TuitionCentre 1 to 0..* Sessions overall; 1..* required for publication of a centre-managed profile. Simultaneous classes for different groups are permitted; the model imposes no single-room resource constraint.

# CentreDraft

Private, editable proposed centre details; separated from public approved values and immutable submitted snapshots.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| centreId | UUID; primary key and foreign key to TuitionCentre | At most one current draft for a centre. | 16.6 |
| editorAccountId | UUID; foreign key to Account | Applicant or current owning centre account; must be ACTIVE to edit. | 16.1 |
| profileData | CentreProfileData | Editable proposed name, identity, contacts, location, fee, levels, subjects and Sessions; may be incomplete until submission/publication. | 16.2–16.7 |
| updatedAt | UTC instant | Latest draft save; not a public publication timestamp. | 16.6 |

A submitted registration copies the draft into its own snapshot. Later draft edits cannot silently alter the pending evidence under review.

# CentreRegistration

A reviewable application to create/claim a centre or change approved identity/ownership. Earlier applications and decisions are preserved.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| registrationId | UUID; primary key | Application identifier. | 15.4 |
| centreId; applicantAccountId | Foreign keys to TuitionCentre and Account | Target centre and submitting TUITION_CENTRE account. | 15.4 |
| applicationType; initiatedByAccountId | RegistrationType and foreign key to Account | NEW_CENTRE, CLAIM, IDENTITY_CHANGE or OWNERSHIP_TRANSFER. Only an active administrator may initiate an ownership transfer for the intended new centre account. | 15.3, 16.7, 20.9 |
| submittedProfile | CentreProfileData; immutable after submission | Complete snapshot of proposed identity, contact and offering fields including Sessions. | 15.2, 15.4, 21.2 |
| representativeName; authorityEvidence | Non-empty strings | Representative's name and supporting authority details/reference; visible only to applicant and administrators. | 15.2, 12.8 |
| status | RegistrationStatus | PENDING, APPROVED or DENIED. At most one PENDING application per centre. | 15.4, 15.6 |
| submittedAt | UTC instant | Submission time. | 15.5 |
| decidedByAccountId; decidedAt; decisionReason | Administrator FK, UTC instant and non-empty string; null while PENDING | Required together for approval/denial; immutable after decision. | 21.3, 21.7 |
| previousRegistrationId | Optional self-reference | Links a corrected resubmission or identity revision to its prior application. | 15.6, 16.7 |
| version | Positive integer | Optimistic concurrency guard preventing duplicate or stale review decisions. | 21.6 |

Account 1 to 0..* submitted registrations; TuitionCentre 1 to 0..* registration history. A decided registration has exactly one deciding administrator. A decision, its published-state changes and AuditLog entry commit together.

# Shortlist

The Parent's saved set of centre references, with up to ten distinct entries.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| shortlistId | UUID; primary key | Shortlist identifier. | 8.7 |
| parentId | UUID; unique foreign key to Parent | Exactly one Shortlist per Parent. | 8.9 |

Shortlist 1 to 0..10 ShortlistEntry; ownership derives from Parent.

# ShortlistEntry

One saved centre reference. Names, fees, approval and matching results are current display projections, not persisted matching snapshots.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| shortlistId; centreId | Composite primary key; foreign keys | One occurrence of a centre per Shortlist. | 8.2, 8.3 |
| addedAt | UTC instant | Time the centre was saved. | 8.1, 8.7 |

Each entry belongs to exactly one Shortlist and refers to exactly one TuitionCentre. Current names, fees and verdicts are retrieved/recomputed under the selected child's context; a prior verdict must not be presented as current.

# Conversation

The private conversation between one Parent and one effectively approved centre.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| conversationId | UUID; primary key | Stable thread identifier. | 17.3 |
| parentId; centreId | Foreign keys; pair unique | Participants; only the centre's currently authorised account may act for it. | 17.3, 17.6 |
| createdAt; updatedAt | UTC instants | Creation and latest accepted message activity. | 17.5 |
| parentLastReadAt; centreLastReadAt | Optional UTC instants | Latest viewed message time per participant; used to derive unread state. | 17.5 |
| canSend | Derived Boolean | Both accounts ACTIVE and centre effectively approved, plus current sender participation. | 17.7 |

Parent 1 to 0..* Conversations; TuitionCentre 1 to 0..* Conversations; Conversation 1 to 0..* Messages. A blocked sender may not bypass canSend with a direct request.

# Message

An accepted plain-text message. Failed sends remain client drafts, not delivered messages.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| messageId | UUID; primary key | Stable accepted-message identifier. | 17.5 |
| conversationId; senderAccountId | Foreign keys to Conversation and Account | Sender must be its participating Parent or current authorised centre owner at send time. | 17.6, 17.7 |
| body | Plain text; 1–2,000 trimmed characters | Escaped on display; no attachment or rich-text requirement. | 17.4, 12.7 |
| sentAt | Server UTC instant | Chronological order, with messageId breaking equal timestamps. | 17.5 |
| clientSendKey | String; unique with senderAccountId | Idempotency key retained across retries of the same send. | 17.8 |

Conversation 1 to 0..* Messages. Account removal retains a non-accessible sender reference so historical records remain valid; administrator account management does not expose message bodies.

# AuditLog

Append-only administrative history, saved atomically with each successful change.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| auditId | UUID; primary key | Audit-event identifier. | 20.8, 21.7 |
| actorAccountId | Foreign key to Account | Acting System Administrator. | 20.8, 21.3 |
| targetType; targetId | Enum ACCOUNT/CENTRE/REGISTRATION and stable target identifier | Object affected by the administrative action. | 20.8, 21.7 |
| action | AuditAction | Creation, update, role/status change, removal, ownership transfer, approval or denial. | 20.8, 21.7 |
| occurredAt | Server UTC instant | Decision or change time. | 20.8 |
| changedMetadata; reason | Structured account/review metadata; optional reason except decisions | Captures changed fields and decision reason; excludes passwords, provider secrets, child data and message bodies. | 20.8, 21.3 |

One administrator may create many entries. Entries are not editable through centre or parent accounts, and are retained after logical account removal.

# PublicSearchFilter (transient)

Guest-visible search options stored only in the current browsing session.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| query; mapCentre | Optional string and Coordinate | Keyword/place/postal-code search and current map area. | 3.5, 3.6, 3.11 |
| level; subject; regions; maxMonthlyFee | Optional Level, Subject, set of Region and non-negative SGD integer | Explicit filters; an unavailable value does not satisfy a selected filter. | 3.11 |

No Parent, ChildProfile or persisted SearchPreferences are created by guest browsing.

# PlacesSnapshot (transient)

Live information from the Places Provider; each missing field is explicitly unavailable.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| placeId; source; fetchedAt | Provider string, attribution string and UTC instant | External identity and provenance. | 4.1, 4.5, 4.10 |
| name; address; phoneNumber; openingHours | Optional display fields | Live provider details, distinguished from managed profile values. | 4.1, 4.6 |
| rating; reviewCount | Optional decimal in provider scale; optional non-negative integer | Unknown is null, not zero. Ratings are not writable by centre accounts. | 4.1, 16.8, 19.4 |

Joined to TuitionCentre by placeId for display and rating comparison; not persisted as an authoritative application rating.

# TravelEstimate (transient)

One route outcome for a particular centre, Session, exact origin and mode.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| centreId; sessionId; origin; mode | Centre/Session identifiers, Coordinate and TransportMode | Full context prevents comparing different origins, modes or lesson times accidentally. | 7.3, 18.3 |
| arrivalAt; requestedAt | UTC instants; displayed in Asia/Singapore | Relevant lesson arrival time and request time. | 18.3 |
| status | RouteStatus | AVAILABLE, UNSUPPORTED_MODE, NO_ROUTE, TIMED_OUT or PROVIDER_ERROR. | 18.5, 10.6 |
| providerMinutes | Optional non-negative decimal | Present only for AVAILABLE; unknown values are null. | 7.3, 18.4 |
| effectiveMinutes | Derived decimal or null | providerMinutes + bufferMinutes when available. | 7.4, 18.4 |

The primary-mode estimate is used by matching and ranking. Comparison can hold several estimates per centre, all for the same relevant Session context.

# MatchResult (transient)

The result for one centre under one child and preference context, using current published offering data.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| childId; preferencesId; centreId | Identifiers | Evaluation context. | 7.1, 7.13 |
| sessionId; availabilitySlotId | Optional identifiers | Representative matching Session and containing availability interval, selected by 7.16. | 7.8, 7.16 |
| isMatch | Boolean | True only when every applicable condition passes for one Session. | 7.2, 14.4 |
| primaryMode; travelEstimate | Optional TransportMode and TravelEstimate | Primary-mode values when an exact origin is active. | 7.9, 18.6 |
| failureReason | FailureReason or null | Exactly one when isMatch is false; null when true. | 7.6, 7.10 |
| rating; feePerMonth; isApproved | Current display values; rating/fee may be unavailable for imported data | Values used for ordering and badge display; never user-written ranking scores. | 7.17, 19.2, 19.4 |

Derived from ChildProfile, SearchPreferences, TuitionCentre, relevant Sessions and primary-mode TravelEstimates. Changing priorities reorders results without reclassifying them.

# FailureReason (transient)

The first applicable explanation in the SRS's fixed precedence order.

| Field | Type and constraints | Definition | SRS |
| --- | --- | --- | --- |
| category | FailureCategory | TIME_SLOT_UNAVAILABLE, LEVEL_NOT_OFFERED, SUBJECT_NOT_OFFERED, REGION_NOT_PREFERRED, OVER_BUDGET, TRAVEL_TIME_EXCEEDED or TRAVEL_TIME_UNAVAILABLE. | 7.6 |
| message | Non-empty string | Plain-language explanation of the first failed applicable condition; missing imported offering data is explained as unavailable at the affected stage. | 7.10 |
| minutesOver | Optional non-negative integer | Ceiling of effectiveMinutes minus maxTravelMinutes, only for an exceeded limit. | 7.10 |

Exactly one per non-matching result; no FailureReason is stored independently between requests.

# Enumerations and value objects

| Type | Values and meaning |
| --- | --- |
| AccountRole | PARENT; TUITION_CENTRE; SYSTEM_ADMIN. Guest Visitor is not stored. |
| AccountStatus | INVITED; ACTIVE; SUSPENDED; REMOVED. Removal is logical and blocks access. |
| RegistrationStatus | PENDING; APPROVED; DENIED. A denied application may be followed by a new PENDING application. |
| RegistrationType | NEW_CENTRE; CLAIM; IDENTITY_CHANGE; OWNERSHIP_TRANSFER. Administrator-initiated transfer review retains the prior owner until approval. |
| TransportMode | CAR; BUS (bus-only plus walking access); PUBLIC_TRANSPORT (bus and/or rail plus walking access); WALKING. Unsupported modes are explicitly unavailable. |
| RankingCriterion | TRAVEL_TIME ascending; RATING descending; MONTHLY_FEE ascending. Ordered lexicographically, unknown values last, centreId final tie-breaker. |
| RouteStatus | AVAILABLE; UNSUPPORTED_MODE; NO_ROUTE; TIMED_OUT; PROVIDER_ERROR. |
| OfferingSource | CURATED; SYNTHETIC; CENTRE_MANAGED. Live provider fields are separately attributed. |
| AuditAction | ACCOUNT_ADDED; ACCOUNT_UPDATED; ACCOUNT_SUSPENDED; ACCOUNT_REACTIVATED; ACCOUNT_REMOVED; ROLE_CHANGED; OWNERSHIP_TRANSFERRED; REGISTRATION_APPROVED; REGISTRATION_DENIED. |
| Level | P1, P2, P3, P4, P5, P6, S1, S2, S3, S4, S5. |
| Subject | ENGLISH, MATHEMATICS, SCIENCE, CHINESE, MALAY, TAMIL, ADDITIONAL_MATHEMATICS, PHYSICS, CHEMISTRY, BIOLOGY, HISTORY, GEOGRAPHY, LITERATURE. |
| Weekday | MONDAY, TUESDAY, WEDNESDAY, THURSDAY, FRIDAY, SATURDAY, SUNDAY. |
| Region | NORTH; SOUTH; EAST; WEST; CENTRAL. |
| FailureCategory | TIME_SLOT_UNAVAILABLE; LEVEL_NOT_OFFERED; SUBJECT_NOT_OFFERED; REGION_NOT_PREFERRED; OVER_BUDGET; TRAVEL_TIME_EXCEEDED; TRAVEL_TIME_UNAVAILABLE, in that order. |
| Coordinate | Latitude/longitude pair resolved to a Singapore location; required for any routing request. |
| CentreProfileData | Structured snapshot of TuitionCentre identity, description, contact, postal/location, region, fee, offered levels/subjects and proposed Session fields. Published and submitted versions satisfy all mandatory fields; private drafts may be incomplete. |

All monetary values use Singapore dollars. Local lesson times use Asia/Singapore; server event timestamps are stored as UTC instants and displayed in local time.

# Derived rules and integrity

effectiveMinutes = providerMinutes + bufferMinutes. A primary-mode estimate passes when effectiveMinutes <= maxTravelMinutes. Missing origin makes travel filtering inapplicable; unsupported or failed primary routing remains unavailable and cannot be replaced silently.

A centre is effectively approved only if its currentApprovedRegistrationId identifies an APPROVED application, its authorised ownership agrees and the managing account is ACTIVE with TUITION_CENTRE role. A later denied identity proposal does not invalidate the prior unchanged approved profile.

Ranking compares criteria in order, using time ascending, provider rating descending and fee ascending. Known values precede unknown values; remaining ties use centreId. Matching verdicts and first failure reasons are unaffected.

A Session must satisfy all applicable conditions itself; conditions may not be combined from different Sessions. Select the representative Session under SRS 7.16 and keep that Session/origin/time context consistent across mode comparisons.

Registration decisions, publication/ownership changes and audit entries are atomic. Logical account removal preserves references and denies access; child deletion removes its preferences/slots. The final production retention schedule is an implementation decision in the SRS TBD list.
