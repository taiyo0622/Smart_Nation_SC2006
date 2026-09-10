# Data Dictionary — TuitionFinder SG

**Version:** 2.0 — expanded multi-role baseline (`lab2_d`)

## 1. Conceptual overview

```text
UserAccount <|-- Parent
UserAccount <|-- CentreApplicant
UserAccount <|-- CentreAdministrator
UserAccount <|-- SystemAdministrator

Parent 1 ── 0..* ChildProfile 1 ── 0..1 SearchPreferences
Parent 1 ── 1 Shortlist ── 0..10 ShortlistEntry ── 1 TuitionCentre
CentreAdministrator * ── * TuitionCentre (through CentreAssignment)
CentreRegistration * ── 1 UserAccount (CentreApplicant when submitted)
TuitionCentre 1 ── 1..* Session
Conversation * ── 1 Parent; * ── 1 TuitionCentre; 1 ── 1..* Message
CentreRegistration 1 ── 0..* Notification
SystemAdministrator 1 ── 0..* VerificationDecision / AdminAuditEntry
```

`PlacesSnapshot`, `TravelEstimate`, `FeasibilityVerdict` and `FailureReason` are transient.

## 2. Accounts and roles

### 2.1 UserAccount

| Attribute | Type | Constraint | Meaning |
|---|---|---|---|
| `accountId` | UUID | Unique | Local application account |
| `identityProviderUserId` | String | Non-empty; unique together with `role` | External identity reference |
| `displayName` | String | 1–64 characters | Name shown in the application |
| `role` | `AccountRole` | One value | Authorised application role |
| `status` | `AccountStatus` | One value | Local access state |
| `createdAt` | DateTime | Immutable | Creation timestamp |
| `updatedAt` | DateTime | Required | Last local account update |

Passwords are not attributes of this entity.

### 2.2 Parent

A `UserAccount` specialising in management of Child Profiles, preferences, shortlist and
parent-side Conversations. A Parent owns zero or more Child Profiles and one Shortlist.

### 2.3 CentreApplicant

A `UserAccount` that has submitted or is preparing a Centre Registration. It becomes a
CentreAdministrator only after approval; pending and rejected applicants cannot maintain a
listing or access centre-side messaging.

### 2.4 CentreAdministrator

An approved `UserAccount` assigned to one or more centre listings. Approval promotes the
existing CentreApplicant account instead of creating a second local account.

| Attribute | Type | Constraint | Meaning |
|---|---|---|---|
| `contactEmail` | String | Valid email | Administrative contact |
| `contactPhone` | String | Non-empty | Administrative contact number |

### 2.5 SystemAdministrator

A privileged `UserAccount` that reviews registrations and manages local accounts. At least
one active System Administrator must remain.

### 2.6 CentreAssignment

| Attribute | Type | Constraint | Meaning |
|---|---|---|---|
| `accountId` | UUID | References CentreAdministrator | Assigned staff account |
| `placeId` | String | References TuitionCentre | Managed centre |
| `assignedAt` | DateTime | Required | Assignment time |
| `assignedBy` | UUID | References SystemAdministrator | Approving administrator |

The pair (`accountId`, `placeId`) is unique.

## 3. Parent-owned search data

### 3.1 ChildProfile

| Attribute | Type | Constraint |
|---|---|---|
| `childId` | UUID | Unique |
| `parentId` | UUID | References Parent |
| `name` | String | Non-empty |
| `level` | `Level` | One supported value |
| `subjects` | Set&lt;`Subject`&gt; | At least one |

### 3.2 SearchPreferences

| Attribute | Type | Constraint | Meaning |
|---|---|---|---|
| `preferencesId` | UUID | Unique | Saved preference set |
| `childId` | UUID | Unique reference to ChildProfile | One set per child |
| `subject` | `Subject` | In `ChildProfile.subjects` | Current search subject |
| `budget` | Integer | SGD 50–2,000 | Maximum monthly fee |
| `availabilitySlots` | List&lt;AvailabilitySlot&gt; | At least one, non-overlapping | Acceptable weekly times |
| `preferredRegions` | Set&lt;Region&gt; | At least one | Accepted centre regions |
| `verificationOnly` | Boolean | Default false | Restrict results to verified centres |
| `originAddress` | String? | Optional | Parent-entered journey origin |
| `originLocation` | Coordinate? | Required with origin address | Resolved routing origin |
| `bufferMinutes` | Integer | 0–60 | Added to preferred-mode time |
| `maxTravelMinutes` | Integer | 5–120 with origin | Preferred-mode limit |
| `transportModes` | Ordered set&lt;TransportMode&gt; | At least one | Modes shown in results/comparison |
| `preferredTransportMode` | TransportMode | In `transportModes` | Mode used for filtering/ranking |
| `rankingPriorities` | Ordered list&lt;RankingCriterion&gt; | Each criterion exactly once | Lexicographic result order |

### 3.3 AvailabilitySlot

| Attribute | Type | Constraint |
|---|---|---|
| `day` | `Weekday` | Monday–Sunday |
| `startTime` | Time | Earlier than `endTime` |
| `endTime` | Time | Later than `startTime` |

### 3.4 GuestSearchCriteria

A transient filter with optional location query, level, subject, maximum displayed fee and
verification-only flag. It is not persisted or associated with a Child Profile.

## 4. Centre catalogue and verification

### 4.1 TuitionCentre

| Attribute | Type | Constraint | Meaning |
|---|---|---|---|
| `placeId` | String | Unique provider identifier | Join to live place data |
| `description` | String | 0–1,000 characters | Centre-managed summary |
| `contactEmail` | String? | Valid email when supplied | Centre-managed contact channel |
| `contactPhone` | String? | Non-empty when supplied | Centre-managed contact channel |
| `location` | Coordinate | Singapore | Map/routing destination |
| `region` | Region | One value | Matching region |
| `levelsOffered` | Set&lt;Level&gt; | At least one for active listing | Levels taught |
| `subjectsOffered` | Set&lt;Subject&gt; | At least one for active listing | Subjects taught |
| `feePerMonth` | Integer | Non-negative SGD | Advertised monthly fee |
| `verificationStatus` | VerificationStatus | `UNVERIFIED` or `VERIFIED` | User-facing verification badge state |
| `listingStatus` | ListingStatus | One value | Publication/access state |
| `messagingEnabled` | Boolean | Effective only when verified | Centre accepts messages |
| `updatedAt` | DateTime | Required | Latest catalogue update |
| `updatedBy` | UUID | References CentreAdministrator | Account that made the latest update |

### 4.2 Session

| Attribute | Type | Constraint |
|---|---|---|
| `sessionId` | UUID | Unique |
| `placeId` | String | References TuitionCentre |
| `day` | Weekday | One value |
| `startTime` | Time | Earlier than `endTime` |
| `endTime` | Time | Later than `startTime` |
| `subject` | Subject | In centre subjects |
| `level` | Level | In centre levels |
| `active` | Boolean | Default true |

### 4.3 CentreRegistration

| Attribute | Type | Constraint | Meaning |
|---|---|---|---|
| `registrationId` | UUID | Unique | Application identifier |
| `applicantAccountId` | UUID | References UserAccount; role is CentreApplicant when submitted | Applicant account retained across promotion |
| `placeId` | String | References or proposes TuitionCentre | Claimed centre |
| `legalName` | String | Non-empty | Submitted legal business name |
| `displayName` | String | Non-empty | User-facing centre name |
| `contactPerson` | String | Non-empty | Responsible person |
| `businessEmail` | String | Valid email | Verification contact |
| `businessPhone` | String | Non-empty | Verification contact |
| `evidenceReferences` | List&lt;String&gt; | At least one | Uploaded evidence references |
| `status` | RegistrationStatus | One value | Workflow state |
| `submittedAt` | DateTime | Required | Latest submission time |
| `latestDecisionId` | UUID? | Optional VerificationDecision | Latest review |

### 4.4 VerificationDecision

| Attribute | Type | Constraint |
|---|---|---|
| `decisionId` | UUID | Unique |
| `registrationId` | UUID | References CentreRegistration |
| `reviewerAccountId` | UUID | References SystemAdministrator |
| `outcome` | `APPROVED` or `REJECTED` | Required |
| `reason` | String | Non-empty |
| `decidedAt` | DateTime | Immutable |

### 4.5 PlacesSnapshot

Transient provider fields: `placeId`, name, address, phone number, rating, review count and
opening hours. Provider attribution must accompany displayed values.

## 5. Matching, travel and decision support

### 5.1 TravelEstimate

| Attribute | Type | Meaning |
|---|---|---|
| `placeId` | String | Destination centre |
| `mode` | TransportMode | Requested mode |
| `departureAt` | DateTime | Session-relative departure query |
| `travelMinutes` | Integer? | Provider result, null if unavailable |
| `effectiveMinutes` | Integer? | Travel plus buffer for preferred mode |

### 5.2 FeasibilityVerdict

| Attribute | Type | Meaning |
|---|---|---|
| `childId` | UUID | Evaluated child |
| `placeId` | String | Candidate centre |
| `sessionId` | UUID? | Compatible session when matched |
| `isMatch` | Boolean | FR-30 result |
| `travelEstimates` | List&lt;TravelEstimate&gt; | Per selected mode |
| `failureReason` | FailureReason? | First failed condition |
| `rankPosition` | Integer? | Position among matches |
| `rankExplanation` | String? | Factors deciding the position |

### 5.3 FailureReason

Contains one `FailureCategory` and one plain-language message.

### 5.4 Shortlist and ShortlistEntry

`Shortlist` contains `shortlistId`, owning `parentId` and zero to ten unique entries.
`ShortlistEntry` contains `placeId` and immutable `addedAt`.

## 6. Messaging

### 6.1 Conversation

| Attribute | Type | Constraint |
|---|---|---|
| `conversationId` | UUID | Unique |
| `parentId` | UUID | References Parent |
| `placeId` | String | References verified TuitionCentre |
| `childId` | UUID | Owned by Parent |
| `subject` | Subject | Required |
| `sessionId` | UUID? | Optional requested Session |
| `status` | ConversationStatus | One value |
| `createdAt` | DateTime | Immutable |
| `updatedAt` | DateTime | Required |

### 6.2 Message

| Attribute | Type | Constraint |
|---|---|---|
| `messageId` | UUID | Unique |
| `conversationId` | UUID | References Conversation |
| `senderAccountId` | UUID | Authorised participant |
| `body` | String | 1–2,000 characters |
| `sentAt` | DateTime | Immutable |
| `readAt` | DateTime? | Optional |
| `deliveryStatus` | `DeliveryStatus` | `PENDING`, `DELIVERED`, `FAILED` or `UNAVAILABLE` |

Messages are append-only; sender role is derived from the sender account. Delivery status is
provider-dependent and must not be presented as delivered when no delivery receipt exists.

## 7. Notifications and administration audit

### 7.1 Notification

| Attribute | Type | Constraint |
|---|---|---|
| `notificationId` | UUID | Unique |
| `recipientAccountId` | UUID | References CentreApplicant or CentreAdministrator |
| `registrationId` | UUID? | Optional CentreRegistration context |
| `type` | `NotificationType` | `REGISTRATION_APPROVED` or `REGISTRATION_REJECTED` |
| `message` | String | Non-empty |
| `createdAt` | DateTime | Immutable |
| `readAt` | DateTime? | Optional |

A decision creates one notification for the applicant. Notifications do not grant access;
role/status and assignment checks remain authoritative.

### 7.2 AdminAuditEntry

| Attribute | Type | Constraint |
|---|---|---|
| `auditId` | UUID | Unique |
| `administratorId` | UUID | References SystemAdministrator |
| `targetType` | `AuditTargetType` | Account, registration, centre or message policy |
| `targetId` | UUID or String | Identifier for the target type |
| `action` | AdminAction | One value |
| `reason` | String | Non-empty |
| `occurredAt` | DateTime | Immutable |

Every registration decision and successful account mutation creates an immutable audit entry.

## 8. Enumerations

- `AccountRole`: `PARENT`, `CENTRE_APPLICANT`, `CENTRE_ADMINISTRATOR`, `SYSTEM_ADMINISTRATOR`.
- `AccountStatus`: `ACTIVE`, `PENDING_VERIFICATION`, `REJECTED`, `SUSPENDED`, `REMOVED`.
- `RegistrationStatus`: `DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `RESUBMITTED`.
- `VerificationStatus`: `UNVERIFIED`, `VERIFIED`.
- `ListingStatus`: `UNCLAIMED`, `ACTIVE`, `SUSPENDED`, `ARCHIVED`.
- `TransportMode`: `DRIVING`, `PUBLIC_TRANSIT`, `WALKING`, `CYCLING`.
- `RankingCriterion`: `TRAVEL_TIME`, `RATING`, `FEE`.
- `ConversationStatus`: `OPEN`, `CLOSED`, `BLOCKED`.
- `AdminAction`: `INVITE`, `UPDATE`, `SUSPEND`, `REACTIVATE`, `REMOVE`, `APPROVE_REGISTRATION`, `REJECT_REGISTRATION`.
- `NotificationType`: `REGISTRATION_APPROVED`, `REGISTRATION_REJECTED`.
- `DeliveryStatus`: `PENDING`, `DELIVERED`, `FAILED`, `UNAVAILABLE`.
- `AuditTargetType`: `ACCOUNT`, `REGISTRATION`, `CENTRE`, `MESSAGE_POLICY`.
- `FailureCategory`: `TIME_SLOT_UNAVAILABLE`, `LEVEL_NOT_OFFERED`,
  `SUBJECT_NOT_OFFERED`, `REGION_NOT_PREFERRED`, `OVER_BUDGET`, `CENTRE_NOT_VERIFIED`,
  `PREFERRED_MODE_TRAVEL_UNAVAILABLE`, `TRAVEL_TIME_EXCEEDED`.
- `Level`: `P1`–`P6`, `S1`–`S5`.
- `Region`: `NORTH`, `SOUTH`, `EAST`, `WEST`, `CENTRAL`.
- `Weekday`: Monday–Sunday.
- `Subject`: English, Mathematics, Science, Chinese, Malay, Tamil, Additional Mathematics,
  Physics, Chemistry, Biology, History, Geography and Literature.
