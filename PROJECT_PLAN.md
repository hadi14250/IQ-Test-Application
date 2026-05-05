# Cogniva — Project Plan (Phase 1)

> Status: **Approved 2026-04-30.** All Q1–Q15 resolved (see §1.3 Decisions Log). Implementation begins per §8.

---

## 1. Spec Interpretation & Open Questions

This section captures how I read the brief and the points where I want a decision before code is written. I'd rather burn an hour on questions than a week on a refactor.

### 1.1 What I'm confident about

- Six subtests, fixed order (Matrix → Spatial → Numerical → Verbal → Working Memory → Processing Speed), composite IQ with weights 30/15/15/15/15/10.
- Server-authoritative everything: timing, scoring, answer keys, item selection. Client renders, server adjudicates.
- Procedural generation is the moat. Every session is a fresh test.
- Item snapshots at serve time for reproducibility.
- Honesty over flash: always show 95% CI, never a single integer; prominent "this is a screening, not a clinical assessment" disclaimer.
- Phase 1 ships English only, but the schema and components must carry `locale` from day one.
- Brain training, Arabic content, payments, leaderboards: out of scope.

### 1.2 Ambiguities I want you to resolve

Numbered for easy reply ("on Q3, do X").

**Q1 — Norming data.** You said "until you have real norming data, use theoretical norms based on IRT difficulty parameters and assume a population mean θ of 0." That is honest but produces a fairly flat IQ distribution because raw θ-to-IQ mapping with synthetic norms compresses the tails. Two options:
  - **(a)** Map θ → IQ with a fixed linear transform (`IQ = 100 + 15·θ`), accept that scores will cluster 85–115 and document this. *My default.*
  - **(b)** Pre-seed a synthetic norm table (e.g., 1,000 simulated examinees with abilities drawn from N(0,1), run them through the item bank, build empirical percentiles). More realistic distribution but the "norming" is theatrical.

  Which?

**Q2 — Age norming.** You require age at calibration. Real IQ tests age-norm because raw cognitive performance varies with age. With synthetic norms there is no age data. Do we:
  - **(a)** Collect age, store it, but apply no age adjustment in Phase 1; document this. *My default.*
  - **(b)** Apply a hand-coded age curve (e.g., −1 IQ point per year over 30) — this is folk psychometrics and I'd rather not unless you insist.

**Q3 — One attempt per 30 days.** You said "configurable." For Phase 1 do you want:
  - **(a)** Hard lock for signed-in users, soft warning for guests. *My default.*
  - **(b)** Configurable via env var with default 30 days, lock bypass for admin emails (yours).

**Q4 — Guest → user claim flow.** A guest finishes the test and then signs up. Do we:
  - **(a)** Tie the attempt to their new account if they sign up within 24h on the same device (cookie-based linkage). *My default — minimal friction.*
  - **(b)** Show a one-time "claim this result" screen with a token in the URL.

**Q5 — Anti-cheat strictness for guests.** You said "don't make this draconian for guests." Concretely:
  - Fullscreen, blur, paste, right-click: enforce for both signed-in and guest. *Default yes.*
  - Three-strike invalidation: signed-in only, guests just get a watermark. *Default.*
  - Device fingerprint + IP rate limit for guests: yes, soft (one attempt per 24h per fingerprint, lifted by signing in). *Default.*

  Confirm or adjust.

**Q6 — Mobile policy.** You said "actively discourage on visual subtests." Concretely:
  - Show warning < 768px, but still allow the user to proceed.
  - Block < 480px outright (the 3D rotation and matrix grids are unusable).
  
  OK?

**Q7 — Anthropic API for AI items.** Behind `AI_QUESTION_GENERATION` flag, off by default. Confirmed. Use `claude-opus-4-7`. Cache generated items in `QuestionBankItem` after a Zod-validated round-trip so we never serve a malformed item, and so re-runs are free. Acceptable?

**Q8 — Methodology page audience.** Is `/methodology` written for a curious layperson, or for someone who knows what IRT is? My default: layperson-first, with a "deeper detail" disclosure section for the technical bits. Confirm.

**Q9 — PDF results.** "Option to download results as PDF" — server-side render with `@react-pdf/renderer`, or client-side `html2canvas + jsPDF`? Server-side is cleaner but adds a dependency. *My default: server-side via `@react-pdf/renderer` — the result becomes a real artifact.*

**Q10 — Three.js bundle size.** For 3D rotation, Three.js is ~150KB gzipped. Alternative is pre-rendering rotations as image sequences server-side and just showing the static images. Pros of pre-rendered: tiny client, no WebGL fallback needed, better a11y. Cons: less "immersive." *My default: pre-rendered images. The user shouldn't be able to tell, and we save the bundle and the WebGL edge cases.* Push back if you want true 3D.

**Q11 — N-back length.** You said "~90 seconds." Standard 2-back paradigms run ~20 stimuli at 2.5s SOA = 50s, or 30 stimuli = 75s. I'll use **24 stimuli at 3s SOA = 72s**, which gives clean d-prime estimation. OK?

**Q12 — Symbol matching scoring.** "Correct − incorrect (penalty for guessing)." Standard WAIS-IV Coding does not penalize wrong answers; Symbol Search does. You wrote "correct − incorrect" so I'll honor that. Just confirming.

**Q13 — How "production-grade" is production-grade?** Specifically: do you want CI (GitHub Actions running tests + typecheck on PR), Sentry / error monitoring, structured logging, rate limiting on API routes? My default for Phase 1:
  - CI: yes, GitHub Actions with `pnpm typecheck && pnpm test && pnpm test:e2e`.
  - Sentry: scaffolded, gated behind `SENTRY_DSN` env var, off in dev.
  - Structured logging: `pino` with request IDs.
  - Rate limiting: `@upstash/ratelimit` on the answer-submission endpoint (one of the few abuse vectors).
  
  Approve / trim?

**Q14 — Auth providers.** You said "email + Google." Email = magic link (no password) via Resend, or password-based? *Default: magic link via Resend, no passwords.* Confirm.

**Q15 — Package manager.** `pnpm`. Confirm or override.

### 1.3 Decisions Log (2026-04-30)

| # | Decision | Implication |
|---|---|---|
| Q1 | **(b)** synthetic norm table | `scripts/calibrate.ts` runs 1,000 simulated examinees θ ~ N(0,1) through the bank to build empirical percentiles, persisted as a `NormTable` row used by scoring. Honest disclosure on `/methodology`. |
| Q2 | **(a)** collect age, no adjustment in Phase 1 | Stored on `User.ageYears` and `TestAttempt.ageAtAttempt`; `/methodology` notes age-norming is a Phase 2 item. |
| Q3 | **(a)** hard lock for users, soft warning for guests | `User.lockedUntil` set at finalize; guests get a cookie warning, not a block. |
| Q4 | **(a)** cookie-bound claim within 24h on same device | `TestAttempt.guestSessionId` matches against the post-signup cookie. |
| Q5 | Confirmed | All anti-cheat enforced for both; three-strike invalidation flags signed-in attempts; guest attempts get a watermark. Soft fingerprint+IP rate limit on guests. |
| Q6 | **Phone must be a real, usable target** | See §6.5 Mobile-First Adjustments below. Subtest UIs designed for 360px+; no "use desktop" warning. Touch-first input on every subtest. |
| Q7 | Confirmed | `AI_QUESTION_GENERATION` flag, off in prod, Anthropic SDK with `claude-opus-4-7`, Zod-validated, cached into `QuestionBankItem`. |
| Q8 | Confirmed | `/methodology` is layperson-first with a `<details>` technical section. |
| Q9 | Server-side PDF | `@react-pdf/renderer` at `/api/attempts/[id]/pdf`. |
| Q10 | Pre-rendered images | Image sequences in `public/spatial/`. No Three.js dependency. |
| Q11 | Confirmed | 24 stimuli × 3s SOA = 72s for 2-back. |
| Q12 | Confirmed | Symbol matching scored as correct − incorrect (penalty for guessing). |
| Q13 | Confirmed | GitHub Actions CI, Sentry env-gated, `pino` structured logging, `@upstash/ratelimit` on submission. |
| Q14 | Magic link via Resend | No passwords. |
| Q15 | `pnpm` | Lockfile committed. |

---

## 2. File / Folder Structure

```
cogniva/
├── .github/
│   └── workflows/
│       └── ci.yml
├── .env.example
├── .gitignore
├── .nvmrc
├── README.md
├── PROJECT_PLAN.md                  ← this file
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
├── next.config.ts
├── postcss.config.mjs
├── tailwind.config.ts               ← v4 inline config supplemented here
├── playwright.config.ts
├── vitest.config.ts
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts                      ← seeds question bank (verbal + paper folding)
├── public/
│   ├── fonts/                       ← self-hosted Inter + a display serif
│   └── spatial/                     ← pre-rendered rotation image sets (see Q10)
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── globals.css
│   │   ├── (marketing)/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx             ← landing
│   │   │   ├── about/page.tsx
│   │   │   └── methodology/page.tsx
│   │   ├── (auth)/
│   │   │   ├── sign-in/page.tsx
│   │   │   └── sign-up/page.tsx
│   │   ├── assessment/
│   │   │   ├── intro/page.tsx       ← calibration & onboarding
│   │   │   └── [attemptId]/
│   │   │       ├── layout.tsx       ← installs anti-cheat shell, fullscreen, blur watcher
│   │   │       ├── [subtestIndex]/
│   │   │       │   ├── page.tsx     ← subtest intro + practice
│   │   │       │   └── run/
│   │   │       │       └── page.tsx ← live subtest
│   │   │       └── results/
│   │   │           └── page.tsx     ← results (or move to /assessment/results/[id])
│   │   ├── results/[attemptId]/
│   │   │   ├── page.tsx             ← public-shareable results
│   │   │   └── card.tsx             ← og-image route for share card
│   │   ├── dashboard/page.tsx
│   │   └── api/
│   │       ├── auth/[...nextauth]/route.ts
│   │       ├── attempts/route.ts                              ← POST create, GET list
│   │       ├── attempts/[id]/route.ts                         ← GET status
│   │       ├── attempts/[id]/items/next/route.ts              ← GET next item from CAT
│   │       ├── attempts/[id]/items/[itemResponseId]/respond/route.ts  ← POST answer
│   │       ├── attempts/[id]/events/route.ts                  ← POST anti-cheat events
│   │       ├── attempts/[id]/finalize/route.ts                ← POST finalize & score
│   │       ├── attempts/[id]/pdf/route.ts                     ← GET PDF results
│   │       └── attempts/[id]/og/route.tsx                     ← share card (next/og)
│   ├── components/
│   │   ├── ui/                      ← primitive components (Button, Card, Modal…)
│   │   ├── assessment/
│   │   │   ├── Timer.tsx
│   │   │   ├── ProgressBar.tsx
│   │   │   ├── FullscreenGate.tsx
│   │   │   ├── AntiCheatProvider.tsx
│   │   │   └── subtests/
│   │   │       ├── MatrixItem.tsx
│   │   │       ├── PaperFoldingItem.tsx
│   │   │       ├── MentalRotationItem.tsx
│   │   │       ├── NumericalItem.tsx
│   │   │       ├── VerbalItem.tsx
│   │   │       ├── DigitSpan.tsx
│   │   │       ├── NBack.tsx
│   │   │       └── SymbolMatching.tsx
│   │   └── results/
│   │       ├── RadarChart.tsx
│   │       ├── ConfidenceInterval.tsx
│   │       ├── NarrativeInterpretation.tsx
│   │       └── ItemTimingChart.tsx
│   ├── lib/
│   │   ├── cat/                     ← CAT engine, pure functions, fully unit-tested
│   │   │   ├── theta.ts             ← MLE θ update
│   │   │   ├── selection.ts         ← next-item selection
│   │   │   ├── stopping.ts          ← SE-based stopping rule
│   │   │   ├── irt.ts               ← Rasch P(correct | θ, b)
│   │   │   ├── types.ts
│   │   │   └── __tests__/
│   │   ├── generators/              ← procedural item generators
│   │   │   ├── matrix.ts
│   │   │   ├── matrix.svg.ts        ← SVG renderer
│   │   │   ├── numerical.ts
│   │   │   ├── digitSpan.ts
│   │   │   ├── nback.ts
│   │   │   ├── symbolMatching.ts
│   │   │   └── __tests__/
│   │   ├── scoring/
│   │   │   ├── composite.ts         ← weighted aggregate
│   │   │   ├── narrative.ts         ← strongest/weakest domain prose
│   │   │   ├── percentile.ts        ← normal-CDF lookup
│   │   │   └── __tests__/
│   │   ├── auth.ts                  ← Auth.js v5 config
│   │   ├── db.ts                    ← Prisma client (singleton)
│   │   ├── session.ts               ← signed-in or guest session resolver
│   │   ├── attempts.ts              ← attempt lifecycle service layer
│   │   ├── locale.ts
│   │   ├── ratelimit.ts
│   │   ├── logger.ts
│   │   ├── ai/                      ← Anthropic client behind feature flag
│   │   │   └── verbalGenerator.ts
│   │   └── flags.ts                 ← feature flags (AI_QUESTION_GENERATION, etc.)
│   ├── content/
│   │   └── questionBank/
│   │       ├── verbal.en.json       ← seeded into DB
│   │       └── paperFolding.en.json
│   ├── styles/
│   │   └── tokens.css               ← design tokens (colors, type scale)
│   └── types/
│       └── index.ts
├── tests/
│   ├── e2e/
│   │   ├── happy-path.spec.ts       ← guest takes full test → results
│   │   ├── anti-cheat.spec.ts
│   │   └── auth.spec.ts
│   └── fixtures/
└── scripts/
    ├── calibrate.ts                 ← future: run synthetic examinees to calibrate b
    └── seed-bank.ts
```

A few notes on this structure:

- `src/lib/cat/` and `src/lib/generators/` and `src/lib/scoring/` are **pure** — no React, no Prisma, no Next. This is the scientific core. Trivially unit-testable. If you ever want to extract this as an open-source psychometric library, this layout makes that a one-day job.
- `src/lib/attempts.ts` is the service layer. API routes are thin: parse input with Zod, call into `attempts.ts`, return JSON.
- Item snapshots: when an item is served, we store the **rendered content** (e.g., the SVG string for a matrix item, the digit sequence for digit span) in `ItemResponse.itemSnapshot`. Future bank rebalancing never breaks historical results.

---

## 3. Prisma Schema (final form)

```prisma
// prisma/schema.prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ─── Auth.js v5 standard tables ─────────────────────────────────────────────

model User {
  id            String         @id @default(cuid())
  email         String?        @unique
  emailVerified DateTime?
  name          String?
  image         String?
  ageYears      Int?           // collected during calibration; nullable for late-completers
  handedness    Handedness?
  primaryLocale String         @default("en")
  lockedUntil   DateTime?      // anti-retake lock; null means unlocked
  createdAt     DateTime       @default(now())
  updatedAt     DateTime       @updatedAt

  accounts      Account[]
  sessions      Session[]
  attempts      TestAttempt[]
}

model Account {
  id                String  @id @default(cuid())
  userId            String
  type              String
  provider          String
  providerAccountId String
  refresh_token     String? @db.Text
  access_token      String? @db.Text
  expires_at        Int?
  token_type        String?
  scope             String?
  id_token          String? @db.Text
  session_state     String?

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
}

model Session {
  id           String   @id @default(cuid())
  sessionToken String   @unique
  userId       String
  expires      DateTime
  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model VerificationToken {
  identifier String
  token      String   @unique
  expires    DateTime

  @@unique([identifier, token])
}

// ─── Assessment domain ──────────────────────────────────────────────────────

enum Handedness {
  LEFT
  RIGHT
  AMBI
}

enum SubtestType {
  MATRIX
  SPATIAL
  NUMERICAL
  VERBAL
  WORKING_MEMORY
  PROCESSING_SPEED
}

enum AttemptStatus {
  IN_PROGRESS
  COMPLETED
  ABANDONED
  FLAGGED
}

enum ItemSourceType {
  PROCEDURAL    // generated at serve time
  BANK          // pulled from QuestionBankItem
  AI            // Anthropic-generated (feature-flagged)
}

model TestAttempt {
  id              String        @id @default(cuid())
  userId          String?
  user            User?         @relation(fields: [userId], references: [id], onDelete: Cascade)
  guestSessionId  String?       // cookie-bound id for unauthenticated attempts
  locale          String        @default("en")
  ageAtAttempt    Int?
  handedness      Handedness?
  status          AttemptStatus @default(IN_PROGRESS)

  // anti-cheat counters (incremented server-side via /events route)
  fullscreenExits Int           @default(0)
  tabBlurs        Int           @default(0)
  pasteAttempts   Int           @default(0)
  flagged         Boolean       @default(false)
  flagReason      String?

  deviceInfo      Json?         // userAgent, screen size, platform, fingerprint hash

  // final scoring (null until finalize)
  compositeIQ     Float?
  compositeIQLow  Float?
  compositeIQHigh Float?
  percentile      Float?

  startedAt       DateTime      @default(now())
  completedAt     DateTime?

  subtests        SubtestResult[]
  events          AttemptEvent[]

  @@index([userId])
  @@index([guestSessionId])
  @@index([status])
}

model SubtestResult {
  id                 String          @id @default(cuid())
  attemptId          String
  attempt            TestAttempt     @relation(fields: [attemptId], references: [id], onDelete: Cascade)
  subtestType        SubtestType
  startedAt          DateTime        @default(now())
  completedAt        DateTime?
  rawScore           Float?
  standardScore      Float?          // IQ-equivalent (mean 100, SD 15) for this domain
  theta              Float?          // final ability estimate
  thetaSE            Float?          // standard error of theta
  itemsAdministered  Int             @default(0)

  responses          ItemResponse[]

  @@unique([attemptId, subtestType])
  @@index([attemptId])
}

model ItemResponse {
  id               String         @id @default(cuid())
  subtestResultId  String
  subtestResult    SubtestResult  @relation(fields: [subtestResultId], references: [id], onDelete: Cascade)

  // Provenance
  itemSourceType   ItemSourceType
  bankItemId       String?        // FK to QuestionBankItem if BANK
  bankItem         QuestionBankItem? @relation(fields: [bankItemId], references: [id])

  // Frozen content as served — full reproduction of the question shown to the user.
  itemSnapshot     Json           // { content, options, correctAnswerIndex, difficultyB, locale, generatorParams }

  // Timing — server-authoritative
  servedAt         DateTime       @default(now())
  deadlineAt       DateTime?      // server-computed answer deadline (subtest timer based)
  answeredAt       DateTime?

  // Response
  userAnswer       Json?          // could be index, string, array (n-back), or sequence (digit span)
  isCorrect        Boolean?
  timedOut         Boolean        @default(false)

  // Calibration metadata captured at serve time
  difficultyB      Float

  @@index([subtestResultId])
  @@index([bankItemId])
}

model QuestionBankItem {
  id                String       @id @default(cuid())
  domain            SubtestType
  subtype           String       // e.g., "ANALOGY", "ODD_ONE_OUT", "PAPER_FOLDING"
  locale            String       @default("en")
  content           Json         // domain-specific shape; validated with Zod at write time
  correctAnswer     Json
  distractors       Json
  difficultyB       Float        // Rasch difficulty in logits
  timesServed       Int          @default(0)
  timesCorrect      Int          @default(0)
  active            Boolean      @default(true)
  lastCalibratedAt  DateTime?
  createdAt         DateTime     @default(now())
  updatedAt         DateTime     @updatedAt

  itemResponses     ItemResponse[]

  @@index([domain, locale, active])
  @@index([domain, difficultyB])
}

// ─── Anti-cheat audit log ───────────────────────────────────────────────────

enum AttemptEventKind {
  FULLSCREEN_EXIT
  FULLSCREEN_REENTER
  TAB_BLUR
  TAB_FOCUS
  PASTE_BLOCKED
  CONTEXT_MENU_BLOCKED
  DEVTOOLS_HEURISTIC
  HEARTBEAT
}

model AttemptEvent {
  id          String           @id @default(cuid())
  attemptId   String
  attempt     TestAttempt      @relation(fields: [attemptId], references: [id], onDelete: Cascade)
  kind        AttemptEventKind
  occurredAt  DateTime         @default(now())
  meta        Json?

  @@index([attemptId, occurredAt])
}
```

Notes on schema choices:

- **`ItemResponse.itemSnapshot` is the single source of truth for what the user saw.** Procedural items don't live anywhere else. Bank items live in two places (the bank and the snapshot); this is intentional redundancy for audit.
- **`bankItemId` is nullable**, populated only for `BANK` and `AI` items.
- **`deadlineAt`** lets us implement the per-subtest timer server-side without recomputing from scratch on every request. Subtests have a global timer (e.g., matrix = 25 min from `subtestResult.startedAt`); we set `deadlineAt = startedAt + duration` on the *subtest* and on each item we just check whether `now > deadlineAt`. (Considered also a per-item `deadlineAt`; the spec says "no hard per-item cutoff" for matrix, so per-subtest is the right granularity.)
- **`AttemptEvent`** is append-only, useful for audit and for future analytics (e.g., do users who blur tabs more often score lower — interesting research question for Phase 2+).

---

## 4. Subtest Implementation Order & Rationale

I want to land working end-to-end vertical slices before going wide. Order:

1. **Matrix Reasoning first.** Why: it's the anchor (30% weight), it exercises the full stack (CAT engine, procedural generation, SVG rendering, server-authoritative scoring, item snapshotting, anti-cheat shell), and once it works the others are mostly content variations on the same machinery.
2. **Numerical Reasoning second.** Why: pure procedural, pure text, no rendering complexity. Validates that the CAT engine generalizes beyond matrix and exposes any coupling I accidentally introduced.
3. **Working Memory (digit span first, n-back second).** Why: digit span is the simplest possible item flow (sequence in, sequence out); it validates non-multiple-choice answer shapes early.
4. **Processing Speed (symbol matching).** Why: validates the strict-time, no-CAT subtest flow (pure speed task; there is no adaptive selection here, just a fixed-time stream of items).
5. **Verbal Reasoning.** Why: requires the question bank to be seeded and the bank-pull path through the CAT engine to work. Easier to do once the procedural path is solid.
6. **Spatial Reasoning last.** Why: highest asset-pipeline cost (pre-rendered rotation images, SVG paper folding). Doing this last avoids blocking on art assets while the engine is being validated.

After all six subtests work in isolation, I assemble the full attempt flow (calibration → six subtests in sequence → results) and then write the Playwright happy-path test.

This means there will be a moment where Matrix + Numerical work end-to-end and the others are stubbed. I'll gate stubbed subtests behind a `SUBTEST_ENABLED_*` flag list so we can demo progress.

---

## 5. Libraries Beyond What You Named

I'll add only what earns its place. Each justified:

| Package | Why |
|---|---|
| `@auth/prisma-adapter` | Required to wire Auth.js v5 to Prisma. |
| `resend` | Magic-link email delivery for Auth.js. (Pending Q14.) |
| `@upstash/ratelimit` + `@upstash/redis` | Rate-limit answer submission and attempt creation. Free tier sufficient. (Pending Q13.) |
| `pino` + `pino-pretty` | Structured logging with request IDs. (Pending Q13.) |
| `@sentry/nextjs` | Error monitoring, scaffolded but env-gated. (Pending Q13.) |
| `zustand` | Only if Context turns into prop-drill hell during the assessment flow. Will start without it and add only if needed. |
| `recharts` | You named it for the radar chart. Confirming. |
| `@react-pdf/renderer` | Server-rendered PDF results. (Pending Q9.) |
| `seedrandom` | **Critical for procedural generation.** Each item's generator parameters (and thus the SVG it produces) must be reproducible from a seed stored in `itemSnapshot.generatorParams`. `Math.random()` is non-reproducible across reruns. |
| `nanoid` | Cookie ids for guest sessions. Smaller than crypto.randomUUID and URL-safe. |
| `clsx` + `tailwind-merge` | Standard in any non-trivial Tailwind project. |
| `zod` | Already named. |
| `next-safe-action` | Optional. Type-safe server actions with Zod validation. Reduces API route boilerplate. I'll evaluate during implementation; not committing yet. |
| `@anthropic-ai/sdk` | For AI-generated verbal items behind the flag. (Pending Q7.) |

**Not adding:** lodash (overkill — use `Array.prototype` and small helpers), date-fns (use native `Date` + `Intl`), framer-motion (CSS transitions are enough for our minimal motion design), shadcn/ui (I'd rather hand-write the 8–10 primitives we need than carry the surface area of a full library — it's a matter of taste; can revisit).

**Three.js: pending Q10.** If you say "use real 3D," I'll add `three` + `@react-three/fiber` + `@react-three/drei`. My default is to skip it.

---

## 6.5 Mobile-First Adjustments (forced by Q6 = "easily usable on phone")

Phone is now a first-class target, not "discouraged." This is the single largest change from the original draft. Concretely:

- **Breakpoint floor: 360px.** Every subtest UI must work cleanly down to a 360×640 viewport (smallest realistic Android). No horizontal scroll, no clipped controls, no hover-only affordances.
- **Touch targets: 44×44pt minimum** (Apple HIG). All answer buttons, the symbol-matching grid cells, and the digit-span keypad respect this.
- **Subtest-specific changes:**
  - **Matrix Reasoning.** SVG grid scales fluidly via `viewBox`; option tiles wrap into a 2×3 or 2×4 grid on narrow screens instead of a single row. Tap-to-select with a clear "Submit" button (no hover-preview).
  - **Spatial — paper folding.** SVG, scales fine. No change.
  - **Spatial — mental rotation.** Pre-rendered images (per Q10) — already mobile-friendly. Use a 2×2 candidate grid below the reference on narrow screens.
  - **Numerical & Verbal.** Text-only. Trivial.
  - **Working Memory — digit span.** Show an on-screen numeric keypad on touch devices (detect via `pointer: coarse` media query). Don't rely on the system keyboard popping up — it covers half the screen and creates dead time. Backward-span affordance: a clear "type in reverse" instruction with a worked example in the practice round.
  - **Working Memory — n-back.** Replace keyboard "press any key" with a single large full-width "MATCH" button. Stimulus presentation timing (3s SOA) unchanged.
  - **Processing Speed — symbol matching.** This is the riskiest mobile subtest. The standard WAIS-IV layout (8-pair grid + key at top) doesn't fit on a phone. Adapted layout: key shown as a horizontally-scrollable strip pinned to the top (always visible), one digit-symbol pair shown at a time below it with two big buttons: "MATCH" and "NO MATCH." This preserves the speed test character while being thumb-friendly. Will explicitly note this layout difference on `/methodology`.
- **Anti-cheat on mobile.** Fullscreen API on iOS Safari is unreliable; we rely on `visibilitychange` and `pagehide` instead, which *are* reliable. The fullscreen requirement degrades gracefully: if `requestFullscreen` rejects (iOS Safari), we don't penalize. We log the platform and adjust thresholds: mobile attempts get one extra "free" tab-blur because phones interrupt more (incoming notifications, etc.).
- **Calibration screen tweaks.** Drop the "screen size verification" step on phones — it's redundant. Add a "silence notifications" prompt instead.
- **Network resilience.** Phones drop connections. Every answer submission has a retry-with-backoff client wrapper, and the server idempotently accepts the same `(itemResponseId, userAnswer)` more than once. The DB unique constraint on `ItemResponse.id` prevents double-scoring.

This adds work but no architectural changes — the schema and server contracts already support it. The brunt is in the subtest components and the design system.

## 7. Risks and Things I'm Watching

- **Procedural matrix quality.** The hardest part of this project is making procedurally generated matrix items that are (a) actually solvable, (b) actually have a unique answer, and (c) feel "Raven's-quality." I will solve this by: writing a generator that produces (rule, grid) pairs, then a *verifier* that confirms exactly one of the candidate distractors satisfies the rule. Items that fail verification are rejected and regenerated. Plan to spend disproportionate time on this.
- **IRT calibration cold-start.** Without real users, my `difficultyB` values for procedural items are derived analytically (number of rules, depth of recursion) rather than empirically. The composite IQ scale will therefore be approximate. I'll surface this honestly in `/methodology` and in code comments, and `scripts/calibrate.ts` is scaffolded to run real calibration once data exists.
- **Anti-cheat false positives.** Browser fullscreen APIs are flaky on Safari and on multi-monitor Mac setups (which Hadi may be using). I'll log, not punish, on the first warning, and only flag attempts after explicit thresholds.
- **Server-authoritative timer + serverless.** On Vercel, every API call is a fresh function invocation. The timer must be derived from DB timestamps (`startedAt + duration`), not held in memory. The schema reflects this.

---

## 8. Definition of Done for Phase 1

A reasonable adult, on a desktop, can:

1. Land on the marketing page, click "Take the test," see the methodology disclaimer.
2. Optionally sign up, or proceed as a guest.
3. Complete a 60-second calibration (age, handedness, locale, screen check, quiet-space prompt).
4. Take all six subtests in sequence, with timing enforced server-side, anti-cheat active, item snapshots recorded.
5. See a results page with composite IQ + 95% CI, radar chart, narrative interpretation, percentile, time-per-item chart.
6. Download a PDF of the results.
7. Share an OG image card (no leaderboard).
8. If they were a guest, claim the result by signing up afterward.

Plus:

- Playwright happy-path passing in CI.
- Unit tests for `lib/cat`, `lib/generators`, `lib/scoring` ≥ 90% coverage.
- `/methodology` page written for a layperson with technical disclosure.
- README documenting setup and the seeded test account.

---

## 9. What I'll Do Next

1. ✅ Q1–Q15 answered (see §1.3). Q6 forced new §6.5 (mobile-first).
2. Scaffold Next.js 15 + TS + Tailwind v4 + Prisma + Auth.js v5 + Vitest + Playwright + ESLint config.
3. Commit the Prisma schema from §3 and run an initial migration.
4. Stop and confirm the scaffold compiles, lints, and passes a smoke test before building the CAT engine.

In progress now.
