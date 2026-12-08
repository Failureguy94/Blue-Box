# Blue-Box Features

## Feature Philosophy

Blue-Box should reward users for studying, showing up, and staying reliable.

Features that increase browsing, vanity, social comparison, or endless conversation should be excluded from the MVP.

## MVP Features

### 1. Authentication

Priority: P0

Users can create an account and return securely.

Included:

- Email signup
- Email login
- Password hashing
- Session or token-based auth
- Google auth as optional

### 2. Anonymous Profile

Priority: P0

Users create a profile focused on discipline and goals.

Included:

- Anonymous code
- Age
- Gender
- Timezone
- Study goal
- Study schedule
- Daily study target
- Bio

Excluded:

- Profile photos
- Real names
- Social handles
- Phone numbers

Exam date (optional): a target exam date up to 3 years ahead. The user and their partner see an "Exam in N days" countdown, and matching adds a small bonus (+10, score still capped at 100) when both partners' exams are within 30 days of each other.

### 3. Matching

Priority: P0

Users are paired with one accountability partner.

Included:

- Opposite-gender matching
- Schedule compatibility
- Timezone compatibility
- Goal similarity
- Reliability consideration

Excluded:

- Swiping
- Browsing
- Manual partner selection
- Same-gender matching in first MVP hypothesis

### 4. Pact

Priority: P0

A pact represents the commitment between two matched users.

Included:

- Active pact screen
- Pact start date
- Partner anonymous profile
- Daily accountability status
- Pact history
- Ending a pact with a private reason (not a fit, schedule changed, exam done, safety, other). Leaving is never penalised, only ghosting is. The leaver can rejoin the queue in the same step, and the partner gets a one-tap "Find a new partner" with a kind explanation of how the pact ended.

### 4a. Weekly Review

Priority: P1

Every 7 days from the pact's start, both partners get a summary of the week (days checked in, missed and rested, minutes studied, for each of them), in-app and by email if reminders are on. For 3 days they can keep going or end the pact. Not choosing means the pact continues; the review is never a gate.

### 5. Study Sessions

Priority: P0

Users track focused study time.

Included:

- Start session
- End session
- Planned duration
- Completed duration
- Daily accumulated minutes

### 5a. Today's Plan

Priority: P1

Each day a user may set up to 3 concrete tasks (amount, kind such as questions, chapters, pages, lectures, mock tests or revision, and a subject of up to 30 characters). The partner sees the tasks and the ticks. The plan is editable until the day is checked in; ticking stays open all day. Subjects may not contain contact details (phone numbers, emails, links, @handles or "find me on <app>"); the same filter applies to bios and study goals.

### 5b. Studying Together

Priority: P2

When a focus session completes, Blue-Box records how many of its minutes overlapped the partner's focus sessions (never more than the minutes studied). The pact page shows "Studied together in the last 7 days" and a live timer while the partner is studying; the dashboard invites you to start a session while your partner is in one. This is shown as a figure only and doesn't affect reliability.

### 6. Daily Check-In

Priority: P0

Users prove they showed up each day.

Included:

- Daily check-in status
- Completed day
- Missed day
- Partner-visible progress state

Missed days are closed out by a scheduled job every 15 minutes in each user's own time zone, so a partner who stops opening the app is marked missed, flagged at risk after 2 days and ghost-ended after 5, without having to come back first.

### 6a. Rest Days

Priority: P1

Users may plan up to 4 rest days per calendar month, by the end of the day before and at most 14 days ahead. A rest day is visible to the partner, never counts as missed, doesn't break a streak, and is skipped (neither counted nor breaking the run) by the at-risk and ghost rules. Checking in on a rest day turns it into a completed day and gives the rest day back.

### 7. Reliability Score

Priority: P0

Users build reputation through consistency.

Inputs may include:

- Completed check-ins
- Missed check-ins
- Study session completion
- Ghost events
- Pact completion history

The scoring model should be explainable and not feel arbitrary.

### 8. Streaks

Priority: P0

Users see consistency over time.

Included:

- Current streak
- Longest streak
- Streak reset rules

### 9. Limited Reactions

Priority: P1

Users can support partners without turning the product into chat.

Included:

- Predefined reactions
- Completion encouragement
- Session status reactions

Excluded:

- Free-form chat
- Images
- Links
- Voice notes

### 9a. Reminders and Nudges

Priority: P1

Included:

- One email an hour before the study window ends if today isn't checked in (23:00 for windows that run past midnight)
- One partner nudge a day while the partner still owes today's check-in, shown in-app and by email
- An email opt-out in the profile; reminders are skipped entirely when mail isn't configured

### 10. Identity Reveal

Priority: P1

Users may reveal identity only after trust is built.

Included:

- Reveal eligibility threshold
- Private reveal consent
- Mutual reveal
- Anonymous continuation if either user declines

Excluded:

- Automatic reveal
- One-sided reveal
- Reveal pressure mechanics

### 11. Safety

Priority: P0

- Block: a user can block a current or past pact partner (from the pact page, the report form or pact history). A live pact ends (reason SAFETY, not penalised) and the two are never matched again, in either direction.
- Report review: moderators see open reports with both sides' anonymous profile text, the pact's recent events, reactions and plan subjects, and prior reports. Actions: dismiss, warn (in-app and email), end the pact (MODERATION), or suspend (the account is signed out of everything, leaves the queue and its live pact ends). Each report can be acted on once.
- Contact filter: bios, study goals and plan subjects can't contain phone numbers, emails, links, @handles or "find me on <app>".

## Launch Phases

### Phase 1: Foundation

- Product documentation
- Monorepo configuration
- Web scaffold
- API scaffold
- Database schema draft

### Phase 2: Core MVP

- Authentication
- Anonymous profile
- Matching queue
- Pact creation
- Study sessions
- Daily check-ins
- Reliability and streaks

### Phase 3: Trust Layer

- Limited reactions
- Pact events
- Reveal eligibility
- Mutual reveal consent
- Basic reporting and blocking

### Phase 4: Product Validation

- Retention analytics
- Reliability model tuning
- Opposite-gender matching validation
- Communication limits validation
- Safety and moderation improvements

## Explicitly Not MVP

- Dating-style profiles
- Profile photos
- Social links
- Open-ended chat
- Public feeds
- Likes
- Follower systems
- Leaderboards
- Group communities
