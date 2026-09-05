# Data Dictionary — TuitionFinder SG

**Course:** SC2006 Software Engineering — Lab #1 Deliverable 2  
**Version:** 1.1 (revised baseline)  
**Companion to:** Software Requirements Specification

---

## 1. Entity Overview

```text
Parent 1 ── 0..* ChildProfile 1 ── 0..1 SearchPreferences
Parent 1 ── 1 Shortlist ── 0..10 ShortlistEntry ── 1 TuitionCentre
TuitionCentre 1 ── 1..* Session
SearchPreferences + ChildProfile + TuitionCentre ── FeasibilityVerdict
```

`PlacesSnapshot`, `FeasibilityVerdict` and `FailureReason` are transient and are not
stored between requests.

---

## 2. Entity Definitions

### 2.1 Parent

An authenticated user linked to an account held by the external Identity Provider.

| Attribute | Type | Constraint | Description | Requirement |
|---|---|---|---|---|
| `parentId` | String | System-generated unique identifier | Local Parent identifier. | FR-1.1 |
| `identityProviderUserId` | String | Unique and non-empty | Identifier returned by the Identity Provider. | FR-1.1 |
| `displayName` | String | 1–64 characters | Name displayed by the application. | FR-1.1 |

**Relationships.** Owns zero or more `ChildProfile` records and one `Shortlist`.

### 2.2 ChildProfile

The minimum academic information needed to search for one child. School, home address,
residence and dismissal times are deliberately excluded; availability and location are
Search Preferences.

| Attribute | Type | Constraint | Description | Requirement |
|---|---|---|---|---|
| `childId` | String | System-generated unique identifier | Child Profile identifier. | FR-6 |
| `parentId` | String | References `Parent.parentId` | Owning Parent. | FR-6 |
| `name` | String | Non-empty | Display name used to distinguish profiles. | FR-6.1 |
| `level` | Enum `Level` | One supported level | Current academic level. | FR-6.1, FR-6.2 |
| `subjects` | Set of `Subject` | At least one value | Subjects for which tuition may be searched. | FR-6.1, FR-6.3 |

**Relationships.** Belongs to one `Parent`. A Parent may own multiple Child Profiles.

### 2.3 SearchPreferences

The filters used for searches involving one Child Profile.

| Attribute | Type | Constraint | Description | Requirement |
|---|---|---|---|---|
| `preferencesId` | String | System-generated unique identifier | Preference-set identifier. | FR-7 |
| `childId` | String | References `ChildProfile.childId`; unique | Child Profile to which the preferences apply. | FR-7 |
| `subject` | Enum `Subject` | Must occur in `ChildProfile.subjects` | Subject for the current search. | FR-7.1 |
| `budget` | Integer | 50–2,000 SGD | Maximum monthly fee. | FR-7.2 |
| `availabilitySlots` | List of `AvailabilitySlot` | At least one valid, non-overlapping slot | Weekly lesson times acceptable to the Parent. | FR-7.3, FR-7.7 |
| `preferredRegions` | Set of `Region` | At least one value | Singapore regions in which centres should be located. | FR-7.4 |
| `originAddress` | String | Optional | Exact starting address entered for travel filtering. | FR-7.5 |
| `originLocation` | Coordinate | Optional; resolved from `originAddress` | Exact journey origin sent to the Routing Provider. | FR-7.5, NFR-2.5 |
| `bufferMinutes` | Integer | 0–60; used only with an exact origin | Allowance added to the estimated journey. | FR-7.6 |
| `maxTravelMinutes` | Integer | 5–120; used only with an exact origin | Longest acceptable journey including the buffer. | FR-7.6 |

**Relationships.** Belongs to one `ChildProfile`. Each Child Profile may have one saved
preference set.

### 2.4 AvailabilitySlot

One recurring weekly interval during which a tuition Session is acceptable.

| Attribute | Type | Constraint | Description | Requirement |
|---|---|---|---|---|
| `day` | Enum `Weekday` | Monday–Sunday | Day of availability. | FR-7.3 |
| `startTime` | Time | Earlier than `endTime` | Earliest acceptable Session start. | FR-7.3, FR-7.7 |
| `endTime` | Time | Later than `startTime` | Latest acceptable Session end. | FR-7.3, FR-7.7 |

### 2.5 TuitionCentre

A centre that may be evaluated against the selected child and preferences.

| Attribute | Type | Constraint | Description | Requirement |
|---|---|---|---|---|
| `placeId` | String | Unique provider identifier | Stable external identifier. | FR-5 |
| `location` | Coordinate | Within Singapore | Centre coordinates. | FR-4.5 |
| `region` | Enum `Region` | One value | Region used by the location filter. | FR-30 (4) |
| `levelsOffered` | Set of `Level` | At least one value | Levels taught. | FR-5.2, FR-30 (2) |
| `subjectsOffered` | Set of `Subject` | At least one value | Subjects taught. | FR-5.3, FR-30 (3) |
| `feePerMonth` | Integer | Non-negative SGD amount | Advertised monthly fee. | FR-5.5, FR-30 (5) |
| `sessions` | List of `Session` | At least one Session | Centre timetable. | FR-5.4 |

### 2.6 Session

One recurring lesson slot for a subject and level.

| Attribute | Type | Constraint | Description | Requirement |
|---|---|---|---|---|
| `sessionId` | String | Unique | Session identifier. | FR-5.4 |
| `placeId` | String | References `TuitionCentre.placeId` | Centre running the Session. | FR-5.4 |
| `day` | Enum `Weekday` | One value | Weekly day. | FR-30 (1) |
| `startTime` | Time | Earlier than `endTime` | Session start. | FR-30 (1) |
| `endTime` | Time | Later than `startTime` | Session end. | FR-30 (1) |
| `subject` | Enum `Subject` | One value | Subject taught. | FR-5.4 |
| `level` | Enum `Level` | One value | Level taught. | FR-5.2 |

### 2.7 PlacesSnapshot

Live display information returned by the Places Provider.

| Attribute | Type | Description | Requirement |
|---|---|---|---|
| `placeId` | String | Centre identifier. | FR-5.1 |
| `name` | String | Centre name. | FR-5.1 |
| `address` | String | Centre address. | FR-5.1 |
| `phoneNumber` | String | Contact number. | FR-5.1 |
| `rating` | Decimal | Provider rating. | FR-5.1 |
| `reviewCount` | Integer | Number of reviews. | FR-5.1 |
| `openingHours` | List of String | Opening hours. | FR-5.1 |

### 2.8 FeasibilityVerdict

The transient result of evaluating one centre for one Child Profile and preference set.

| Attribute | Type | Description | Requirement |
|---|---|---|---|
| `childId` | String | Child Profile used. | FR-8 |
| `placeId` | String | Centre evaluated. | FR-8 |
| `sessionId` | String or null | Matching Session, if one exists. | FR-8.3, FR-8.7 |
| `isMatch` | Boolean | True only when FR-30 holds. | FR-8.4 |
| `travelMinutes` | Integer or null | Journey estimate when an exact origin is supplied. | FR-8.2, FR-8.7.1 |
| `failureReason` | `FailureReason` or null | First failed condition when no match exists. | FR-8.5, FR-8.8 |

### 2.9 FailureReason

One plain-language explanation for a non-matching centre.

| Attribute | Type | Description | Requirement |
|---|---|---|---|
| `category` | Enum `FailureCategory` | Category selected by FR-31. | FR-31 |
| `message` | String | Sentence displayed to the Parent. | FR-8.8 |

### 2.10 Shortlist and ShortlistEntry

The Parent's saved centre identifiers.

| Entity and attribute | Type | Description | Requirement |
|---|---|---|---|
| `Shortlist.shortlistId` | String | Unique Shortlist identifier. | FR-10 |
| `Shortlist.parentId` | String | Owning Parent. | FR-10 |
| `Shortlist.entries` | List of `ShortlistEntry` | Zero to 10 saved centres. | FR-10.3, FR-10.6 |
| `ShortlistEntry.placeId` | String | Unique centre within the Shortlist. | FR-10.2 |
| `ShortlistEntry.addedAt` | DateTime | Time the centre was saved. | FR-10.1 |

---

## 3. Enumerations

### 3.1 Level

`P1`, `P2`, `P3`, `P4`, `P5`, `P6`, `S1`, `S2`, `S3`, `S4`, `S5`.

### 3.2 Subject

`ENGLISH`, `MATHEMATICS`, `SCIENCE`, `CHINESE`, `MALAY`, `TAMIL`,
`ADDITIONAL_MATHEMATICS`, `PHYSICS`, `CHEMISTRY`, `BIOLOGY`, `HISTORY`, `GEOGRAPHY`,
`LITERATURE`.

### 3.3 Weekday

`MONDAY`, `TUESDAY`, `WEDNESDAY`, `THURSDAY`, `FRIDAY`, `SATURDAY`, `SUNDAY`.

### 3.4 Region

`NORTH`, `SOUTH`, `EAST`, `WEST`, `CENTRAL`.

### 3.5 FailureCategory

`TIME_SLOT_UNAVAILABLE`, `LEVEL_NOT_OFFERED`, `SUBJECT_NOT_OFFERED`,
`REGION_NOT_PREFERRED`, `OVER_BUDGET`, `TRAVEL_TIME_EXCEEDED`,
`TRAVEL_TIME_UNAVAILABLE`.

---

## 4. Derived Values

When an exact origin is present:

```text
effectiveTravelMinutes = travelMinutes + bufferMinutes
```

A centre passes the travel condition when `effectiveTravelMinutes` is not greater than
`maxTravelMinutes`. If no exact origin is present, the travel condition is not applied
and the preferred-region filter provides the location constraint.

---

## 5. Glossary

| Term | Definition |
|---|---|
| **Identity Provider** | External service that performs registration, authentication and session handling. |
| **Preferred region** | A selected Singapore region in which the Parent is willing to consider a centre. |
| **Exact starting location** | Optional address or map point from which a journey estimate is requested. |
| **Availability slot** | Weekly day and time interval within which a Session must fit. |
| **Candidate** | A centre available in the active map or location-search area and evaluated against the preferred-region filter. |
| **Match** | A candidate satisfying every applicable condition in FR-30. |
| **Transient** | Existing only during a request and not saved to application storage. |
