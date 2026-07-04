# Blue-Box

Blue-Box is an anonymous accountability platform for students who want to study more consistently with a reliable partner.

It is not a dating app, social network, or chat platform. The product is built around one core question:

> Will this increase the user's consistency?

## Core Idea

Users are paired anonymously with an accountability partner. They see discipline-focused signals first: study goal, schedule, streaks, reliability, and completed sessions.

Identity is optional and earned over time. It is revealed only when both partners independently agree.

## MVP Focus

- Anonymous profiles
- Opposite-gender matching as the first product hypothesis
- Daily study goals and check-ins
- Focus sessions and completion tracking
- Reliability score, streaks, and ghost tracking
- Mutual identity reveal after trust is built
- Limited communication through reactions and progress updates

## Docs

- `docs/PRD.md` — product requirements and MVP scope
- `docs/USER_FLOW.md` — onboarding, matching, study, and reveal flows
- `docs/DATABASE.md` — initial domain model and schema direction
- `docs/FEATURES.md` — feature inventory, priority, and launch phases

## Planned Tech Stack

- Frontend: React, Vite, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, React Router
- Backend: NestJS, PostgreSQL, Prisma, Redis, Socket.IO
- Deployment: Vercel, Railway or Fly.io, Neon PostgreSQL
