# Cogniva

An immersive, adaptive cognitive assessment platform. See [`PROJECT_PLAN.md`](./PROJECT_PLAN.md) for the full Phase 1 spec, decisions log, and build order.

## Stack

- Next.js 15 (App Router) · React 19 · TypeScript
- Tailwind CSS v4
- Prisma ORM + PostgreSQL
- Auth.js v5 (Resend magic-link + Google)
- Vitest (unit) · Playwright (E2E)

## Setup

```bash
pnpm install
cp .env.example .env.local            # fill in DATABASE_URL at minimum
pnpm prisma migrate dev               # creates the schema
pnpm dev                              # http://localhost:3000
```

Magic-link auth degrades to a console-logged verification URL when `RESEND_API_KEY` is unset. Google OAuth is skipped when its env vars are unset. Both are optional in dev.

## Scripts

| | |
|---|---|
| `pnpm dev` | Next dev server |
| `pnpm build` | Production build |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | Next/ESLint |
| `pnpm test` | Vitest (unit) |
| `pnpm test:e2e` | Playwright |
| `pnpm db:migrate` | Prisma migrate dev |
| `pnpm db:seed` | Seed question bank |
| `pnpm db:studio` | Prisma Studio |

## Layout

```
src/
  app/                     ← Next App Router routes
  components/              ← UI + assessment + results components
  lib/
    cat/                   ← CAT engine (pure, fully unit-tested)
    generators/            ← Procedural item generators
    scoring/               ← θ → IQ, composite, narrative
  content/questionBank/    ← Hand-authored verbal + paper-folding items
prisma/
  schema.prisma
  seed.ts
tests/e2e/                 ← Playwright happy path
```

## Disclaimer

Cogniva is a cognitive screening, not a clinical IQ test. See [`/methodology`](http://localhost:3000/methodology).
