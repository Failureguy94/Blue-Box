# Blue-Box Product Requirements Document

## 1. Product Summary

Blue-Box is an anonymous accountability platform that helps students study consistently by pairing them with a stranger who is also trying to stay disciplined.

The product is not designed around attraction, browsing, or messaging. It is designed around repeated proof of effort.

## 2. Problem

Students often struggle to study consistently even when they know what they need to do. Reminders, streaks, and productivity tools can help, but they are easy to ignore when nobody else is affected.

Blue-Box introduces human accountability without turning the experience into social media.

## 3. Core Hypothesis

Students will study more consistently when they are paired with a reliable accountability partner whose effort they can observe, especially when trust and identity are earned gradually.

The first MVP matching hypothesis is opposite-gender pairing. This should be treated as a testable product assumption, not a permanent rule.

## 4. Product Principles

- Discipline over appearance
- Consistency over motivation
- Trust over identity
- Accountability over social media
- Anonymous first, human later

Every MVP feature must answer yes to:

> Will this increase the user's consistency?

## 5. Target Users

Primary users are students aged roughly 16–30 preparing for high-effort academic or career goals.

Examples:

- JEE and NEET aspirants
- GATE, UPSC, CAT, and other competitive exam students
- College students
- Placement preparation students
- Competitive programmers
- Developers building consistency

## 6. MVP Scope

### Authentication

- Email authentication
- Google authentication as an optional addition
- Secure session handling

### Anonymous Profile

- Anonymous user ID
- Age
- Gender
- Timezone
- Study goal or exam
- Study schedule
- Short bio
- Reliability score
- Current and longest streak
- Average study hours

### Matching

The initial matcher should consider:

- Opposite gender
- Timezone compatibility
- Study schedule overlap
- Goal similarity
- Reliability compatibility

Users should not browse profiles or manually choose partners in the MVP.

### Pact

A pact is the accountability relationship between two matched users.

The pact tracks:

- Start date
- Current status
- Daily check-ins
- Study sessions
- Missed days
- Ghost events
- Reveal eligibility

### Study Tracking

- Daily study goal
- Focus timer
- Session completion
- Daily check-in
- Study history

### Accountability

- Reliability score
- Current streak
- Longest streak
- Ghost rate
- Pact history
- Study hour averages

### Communication

Communication must stay intentionally limited in the MVP.

Allowed:

- Predefined reactions
- Progress updates
- Session started/completed notifications
- Encouragement prompts

Not allowed in MVP:

- Open-ended chat
- Profile pictures
- Real names before reveal
- External social links
- Phone numbers

### Identity Reveal

Identity reveal is optional and never automatic.

After a trust threshold is met, both users may independently choose whether they want to reveal identity. Reveal happens only if both users consent.

If one user declines, both remain anonymous.

## 7. Non-Goals

Blue-Box is not:

- A dating app
- A social feed
- A chat app
- A profile browsing platform
- A replacement for Discord, WhatsApp, Reddit, Instagram, or Tinder

## 8. Success Metrics

MVP success should be measured by consistency and retention, not vanity engagement.

Key metrics:

- Daily active study check-ins
- Completed study sessions per user
- Pact continuation rate
- Day 7, day 14, and day 30 retention
- Average reliability score
- Ghost rate
- Reveal eligibility rate
- Mutual reveal opt-in rate

## 9. Risks

- Users may try to use the app as a dating or messaging platform.
- Opposite-gender matching may create safety, expectation, or moderation concerns.
- Limited communication may feel too restrictive.
- Reliability scoring may feel punitive if not explained well.
- Anonymous systems need strong abuse prevention.

## 10. Phase 1 Deliverables

- Product documentation
- Monorepo structure
- React web scaffold
- NestJS API scaffold
- Initial database schema
- Authentication foundation
- Matching model draft
- Study session and reliability model draft
