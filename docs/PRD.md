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

Primary users are students aged 18–30 preparing for high-effort academic or career goals. Matching and reveal are adults-only: pairing strangers who may later exchange faces is not safe for minors, and India's DPDP Act requires verifiable parental consent to process a minor's data.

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

Partners must meet every hard rule:

- Both identity-verified
- Opposite gender
- Never paired before, whatever ended the previous pact
- No report between them in either direction, whatever its outcome
- Ages at most 4 years apart (ages are checked at identity verification)
- Time zones at most 3 hours apart
- At least 1 hour of shared study time a day, compared in real time (or the
  whole of the shorter window, if it is under an hour). Windows may run past
  midnight.

Among eligible partners, the matcher ranks by:

- Timezone proximity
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

### Identity Verification

Principle: **verified, not visible.** Blue-Box checks that every user is a real person; partners see only the result (a "Verified" badge) until both choose to reveal.

- Verification is required before joining the matching queue, not at signup, so people can explore first.
- The user takes a **live selfie in the app while doing a gesture chosen at random by the server** (e.g. "touch your nose with one finger"). The challenge expires after 10 minutes, so a downloaded or pre-taken photo cannot satisfy it. There is no file upload.
- A moderator approves the selfie only if it is a live photo of a real person doing the requested gesture who plausibly matches the declared age and gender.
- Age and gender lock once a selfie is submitted, because the reviewer checked them and matching relies on them.
- Selfies are encrypted at rest (AES-256-GCM, key held only by the API). Only moderators can view a pending selfie. A rejected selfie is deleted immediately, with a reason shown to the user. Five attempts are allowed before support is needed.
- What Blue-Box can honestly claim: **"every partner is a verified real person."** It must not claim a "guarantee" of identity.

Planned next layers: verified email and Google sign-in (code exists; needs an email sender and a Google Cloud OAuth client), then automated liveness checks if manual review stops scaling. Government ID (Aadhaar, DigiLocker) is out of scope for the MVP because of the legal and data-handling burden.

### Identity Reveal

Identity reveal is optional and never automatic.

After a trust threshold is met, both users may independently choose whether they want to reveal identity. Reveal happens only if both users consent.

If one user declines, both remain anonymous.

When both consent, each partner sees the other's **verified selfie** and display name. Users cannot upload a different photo for the reveal, so the face a partner earns is the face that was verified.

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
- Manual selfie review does not scale and depends on moderator judgement of age and gender; it must be replaced or supplemented before growth.
- Verification adds friction before the first match and may reduce conversion.

## 10. Phase 1 Deliverables

- Product documentation
- Monorepo structure
- React web scaffold
- NestJS API scaffold
- Initial database schema
- Authentication foundation
- Matching model draft
- Study session and reliability model draft
