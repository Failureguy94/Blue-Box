# Blue-Box Database Design

## 1. Design Goals

The database should support anonymous accountability first. It must separate authentication identity from public anonymous profile data and make reveal consent explicit.

Core requirements:

- Protect private identity
- Track pacts between two users
- Track study sessions and check-ins
- Calculate reliability and streak metrics
- Support mutual identity reveal
- Support moderation and abuse prevention later

## 2. Main Entities

### User

Represents the private account.

Suggested fields:

- `id`
- `email`
- `passwordHash`
- `authProvider`
- `createdAt`
- `updatedAt`

Private user records should never be exposed directly to partners.

### AnonymousProfile

Represents what partners can see before reveal.

Suggested fields:

- `id`
- `userId`
- `anonymousCode`
- `age`
- `gender`
- `timezone`
- `studyGoal`
- `studySchedule`
- `dailyStudyTargetMinutes`
- `bio`
- `createdAt`
- `updatedAt`

### AccountabilityStats

Stores derived accountability metrics.

Suggested fields:

- `id`
- `userId`
- `currentStreak`
- `longestStreak`
- `reliabilityScore`
- `ghostRate`
- `averageStudyMinutes`
- `totalStudyMinutes`
- `completedCheckIns`
- `missedCheckIns`
- `updatedAt`

### MatchQueueEntry

Represents a user waiting for a pact.

Suggested fields:

- `id`
- `userId`
- `status`
- `preferredTimezoneOverlap`
- `createdAt`
- `expiresAt`

### Pact

Represents an active or historical accountability relationship between two users.

Suggested fields:

- `id`
- `userAId`
- `userBId`
- `status`
- `startedAt`
- `endedAt`
- `endReason`
- `revealEligibleAt`
- `createdAt`
- `updatedAt`

Rules:

- A user should have at most one active pact.
- `userAId` and `userBId` must be different.
- Pact visibility should use anonymous profile data unless reveal is complete.

### StudySession

Represents one focus session.

Suggested fields:

- `id`
- `userId`
- `pactId`
- `startedAt`
- `endedAt`
- `plannedMinutes`
- `completedMinutes`
- `status`
- `createdAt`

### DailyCheckIn

Represents whether a user showed up for a specific day.

Suggested fields:

- `id`
- `userId`
- `pactId`
- `date`
- `status`
- `studyMinutes`
- `createdAt`
- `updatedAt`

Rules:

- One check-in per user per date.
- A completed check-in contributes to streak and reliability.

### PactEvent

Records important pact activity.

Suggested fields:

- `id`
- `pactId`
- `actorUserId`
- `type`
- `metadata`
- `createdAt`

Example event types:

- `PACT_CREATED`
- `SESSION_STARTED`
- `SESSION_COMPLETED`
- `CHECK_IN_COMPLETED`
- `CHECK_IN_MISSED`
- `REACTION_SENT`
- `REVEAL_REQUESTED`
- `REVEAL_COMPLETED`
- `PACT_ENDED`

### Reaction

Represents a predefined partner interaction.

Suggested fields:

- `id`
- `pactId`
- `senderUserId`
- `receiverUserId`
- `type`
- `createdAt`

Reaction types should be fixed and safe.

### RevealConsent

Tracks private reveal decisions.

Suggested fields:

- `id`
- `pactId`
- `userId`
- `consent`
- `decidedAt`

Rules:

- Reveal happens only if both users consent.
- A user declining should not expose the other user’s choice.
- Consent should be revocable until reveal completes.

## 3. Suggested Enums

### Gender

- `MALE`
- `FEMALE`

MVP matching uses opposite-gender pairing as a product hypothesis.

### PactStatus

- `ACTIVE`
- `AT_RISK`
- `ENDED`
- `REVEALED`

### CheckInStatus

- `PENDING`
- `COMPLETED`
- `MISSED`

### StudySessionStatus

- `ACTIVE`
- `COMPLETED`
- `CANCELLED`

### MatchQueueStatus

- `WAITING`
- `MATCHED`
- `EXPIRED`
- `CANCELLED`

## 4. MVP Constraints

- No profile photos table in MVP.
- No free-form message table in MVP.
- No social handle fields in MVP.
- Keep private identity separate from anonymous profile.
- Use explicit consent records for reveal.

## 5. Future Tables

Potential post-MVP additions:

- Reports
- Blocks
- Moderation actions
- Notification preferences
- Device sessions
- Achievement history
- Experiment assignments
