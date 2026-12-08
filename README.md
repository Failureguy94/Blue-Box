# Blue-Box

Blue-Box is an anonymous study-accountability app for students preparing for JEE, NEET, UPSC, GATE, CAT and placements. It pairs you with one anonymous partner, and every day you both see whether the other showed up. No photos, no chat, no browsing.

**Live:** https://blue-box-web.vercel.app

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

## Tech Stack

- Frontend: React, Vite, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, React Router
- Backend: NestJS, PostgreSQL, Prisma, Redis, Socket.IO
- Deployment: Vercel, Railway or Fly.io, Neon PostgreSQL

## Repository Structure

```txt
Blue-Box/
├── apps/
│   ├── api/
│   │   ├── package.json
│   │   └── src/
│   └── web/
│       ├── package.json
│       └── src/
├── packages/
│   ├── config/
│   │   ├── package.json
│   │   └── typescript/
│   ├── shared/
│   │   ├── package.json
│   │   └── src/
│   └── ui/
│       ├── package.json
│       └── src/
├── docs/
├── .github/
│   └── workflows/
├── .husky/
├── commitlint.config.cjs
├── eslint.config.mjs
├── lint-staged.config.cjs
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── tsconfig.json
```

## Setup

Blue-Box uses pnpm workspaces: `apps/web` (React + Vite) and `apps/api` (NestJS).

```bash
corepack enable
corepack prepare pnpm@11.9.0 --activate
pnpm install
pnpm check
```

Requirements:

- Node.js `>=22.13.0`
- pnpm `>=11.9.0`

## Root Scripts

- `pnpm dev` — runs workspace development scripts when individual apps exist
- `pnpm build` — runs workspace build scripts when packages/apps define them
- `pnpm lint` — runs ESLint across the monorepo
- `pnpm lint:fix` — fixes supported ESLint issues
- `pnpm format` — formats files with Prettier
- `pnpm format:check` — verifies Prettier formatting
- `pnpm typecheck` — runs TypeScript checks without emitting files
- `pnpm check` — runs linting, formatting checks, and type checks
- `pnpm test` — runs workspace test scripts when configured

## Architecture Decisions

- **pnpm workspaces:** keeps apps and shared packages in one install graph with strict dependency boundaries.
- **Root TypeScript config:** provides one strict baseline for all future apps and packages.
- **Shared ESLint config:** uses flat ESLint config so the whole monorepo follows the same rules from day one.
- **Shared Prettier config:** keeps formatting mechanical and consistent across docs, configs, and source.
- **Husky and lint-staged:** run fast checks only on staged files before commits.
- **Commitlint:** enforces Conventional Commits so release history stays machine-readable.
- **CI workflow:** runs `pnpm check` on pushes and pull requests before code is merged.
- **Placeholder workspaces:** reserve the final architecture without prematurely generating React or NestJS code.
