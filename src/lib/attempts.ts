// Attempt service layer.
//
// All business logic for the assessment lifecycle lives here. API routes are
// thin Zod-validated wrappers around these functions. This is also where
// server-authoritative timing and grading happen — the client never sees the
// answer key, and the server checks every deadline against `Date.now()`.

import { ItemSourceType, Prisma, SubtestType } from "@prisma/client";
import { db } from "@/lib/db";
import {
  ItemSnapshotSchema,
  publicSnapshot,
  type PublicItemSnapshot,
  type ItemSnapshot,
  type MatrixSnapshot,
} from "@/lib/assessment/itemSnapshot";
import { SUBTEST_CONFIG, SUBTEST_ORDER } from "@/lib/assessment/config";
import {
  generateNextMatrixItem,
  gradeMatrixAnswer,
} from "@/lib/assessment/subtests/matrix";
import {
  generateNextNumericalItem,
  gradeNumericalAnswer,
} from "@/lib/assessment/subtests/numerical";
import {
  generateNextWorkingMemoryItem,
  gradeWorkingMemoryAnswer,
  summarizeWorkingMemory,
} from "@/lib/assessment/subtests/workingMemory";
import {
  generateNextSymbolMatchingItem,
  gradeSymbolMatchingAnswer,
} from "@/lib/assessment/subtests/symbolMatching";
import {
  generateNextVerbalItem,
  gradeVerbalAnswer,
} from "@/lib/assessment/subtests/verbal";
import {
  generateNextSpatialItem,
  gradeSpatialAnswer,
} from "@/lib/assessment/subtests/spatial";
import { shouldStop, updateAbility, type Response } from "@/lib/cat";

// ─── Attempt creation ────────────────────────────────────────────────────────

export interface CreateAttemptInput {
  userId: string | null;
  guestSessionId: string | null;
  ageYears?: number | null;
  handedness?: "LEFT" | "RIGHT" | "AMBI" | null;
  locale?: string;
  deviceInfo?: Record<string, unknown> | null;
}

export async function createAttempt(input: CreateAttemptInput) {
  return db.testAttempt.create({
    data: {
      userId: input.userId,
      guestSessionId: input.guestSessionId,
      ageAtAttempt: input.ageYears ?? null,
      handedness: input.handedness ?? null,
      locale: input.locale ?? "en",
      deviceInfo: input.deviceInfo
        ? (input.deviceInfo as Prisma.InputJsonValue)
        : Prisma.JsonNull,
    },
  });
}

// ─── Subtest start ──────────────────────────────────────────────────────────

/**
 * Get the SubtestResult for (attempt, subtestType), creating it on first call.
 * Idempotent — a refresh during a subtest returns the same row.
 */
export async function getOrStartSubtest(attemptId: string, type: SubtestType) {
  const existing = await db.subtestResult.findUnique({
    where: { attemptId_subtestType: { attemptId, subtestType: type } },
  });
  if (existing) return existing;
  return db.subtestResult.create({
    data: { attemptId, subtestType: type },
  });
}

// ─── Item serving ───────────────────────────────────────────────────────────

export interface ServedItem {
  itemResponseId: string;
  snapshot: PublicItemSnapshot;
  deadlineAt: string; // ISO
  itemsAdministered: number;
  maxItems: number;
}

export interface NoMoreItems {
  done: true;
  reason: "se-threshold" | "max-items" | "no-items-left" | "time-expired";
  theta: number | null;
  thetaSE: number | null;
}

export type NextItemResult = ServedItem | NoMoreItems;

/**
 * Serve the next item for a subtest. Computes θ from prior responses, runs
 * the stopping rule, generates a new item, persists an ItemResponse row with
 * the snapshot, and returns the client-safe shape (answer key stripped).
 */
export async function serveNextItem(
  attemptId: string,
  subtestType: SubtestType,
): Promise<NextItemResult> {
  const config = SUBTEST_CONFIG[subtestType];
  const subtest = await getOrStartSubtest(attemptId, subtestType);

  // Subtest-level deadline: started + duration.
  const subtestDeadline = new Date(
    subtest.startedAt.getTime() + config.durationSec * 1000,
  );
  if (Date.now() > subtestDeadline.getTime()) {
    const summary = await summarizeSubtest(subtest.id);
    await finalizeSubtestRow(subtest.id, summary);
    return {
      done: true,
      reason: "time-expired",
      theta: summary.theta,
      thetaSE: summary.se,
    };
  }

  // Processing speed: single 90s trial. Done after one answered response.
  if (subtestType === SubtestType.PROCESSING_SPEED) {
    const existing = await db.itemResponse.findFirst({
      where: { subtestResultId: subtest.id },
      orderBy: { servedAt: "desc" },
    });
    if (existing && existing.answeredAt) {
      // Already done.
      const theta = subtest.theta ?? 0;
      const se = subtest.thetaSE ?? 1;
      return { done: true, reason: "max-items", theta, thetaSE: se };
    }
    if (existing && !existing.answeredAt) {
      // Re-serve the in-flight item (idempotent).
      const snap = ItemSnapshotSchema.parse(existing.itemSnapshot);
      return {
        itemResponseId: existing.id,
        snapshot: publicSnapshot(snap),
        deadlineAt: subtestDeadline.toISOString(),
        itemsAdministered: 1,
        maxItems: 1,
      };
    }
    const next = generateNextSymbolMatchingItem("en");
    const validatedPS = ItemSnapshotSchema.parse(next.snapshot);
    const created = await db.itemResponse.create({
      data: {
        subtestResultId: subtest.id,
        itemSourceType: ItemSourceType.PROCEDURAL,
        itemSnapshot: validatedPS as unknown as Prisma.InputJsonValue,
        difficultyB: next.difficultyB,
        deadlineAt: subtestDeadline,
      },
    });
    return {
      itemResponseId: created.id,
      snapshot: publicSnapshot(validatedPS),
      deadlineAt: subtestDeadline.toISOString(),
      itemsAdministered: 1,
      maxItems: 1,
    };
  }

  // Working memory follows its own progression (no CAT stopping).
  if (subtestType === SubtestType.WORKING_MEMORY) {
    const next = await generateNextWorkingMemoryItem(subtest, "en");
    if (!next) {
      const summary = await summarizeWorkingMemory(subtest.id);
      await finalizeSubtestRow(subtest.id, summary);
      return {
        done: true,
        reason: "max-items",
        theta: summary.theta,
        thetaSE: summary.se,
      };
    }
    const validatedWM = ItemSnapshotSchema.parse(next.snapshot);
    const created = await db.itemResponse.create({
      data: {
        subtestResultId: subtest.id,
        itemSourceType: ItemSourceType.PROCEDURAL,
        itemSnapshot: validatedWM as unknown as Prisma.InputJsonValue,
        difficultyB: next.difficultyB,
        deadlineAt: subtestDeadline,
      },
    });
    return {
      itemResponseId: created.id,
      snapshot: publicSnapshot(validatedWM),
      deadlineAt: subtestDeadline.toISOString(),
      itemsAdministered:
        (await db.itemResponse.count({ where: { subtestResultId: subtest.id } })),
      maxItems: config.maxItems,
    };
  }

  // CAT-driven subtests below.
  const priorResponses = await db.itemResponse.findMany({
    where: { subtestResultId: subtest.id, answeredAt: { not: null } },
  });
  const responses: Response[] = priorResponses.map((r) => ({
    b: r.difficultyB,
    u: r.isCorrect ? 1 : 0,
  }));
  const { theta, se } = updateAbility(responses);

  const decision = shouldStop({
    se,
    itemsAdministered: priorResponses.length,
    itemsRemaining: config.maxItems - priorResponses.length,
    criteria: {
      seThreshold: config.seThreshold,
      maxItems: config.maxItems,
      minItems: config.minItems,
    },
  });
  if (decision.shouldStop) {
    await finalizeSubtestRow(subtest.id, { theta, se, raw: rawScore(responses) });
    return {
      done: true,
      reason: decision.reason ?? "max-items",
      theta,
      thetaSE: se,
    };
  }

  let snapshot: ItemSnapshot;
  let difficultyB: number;
  let bankItemId: string | null = null;
  let sourceType: ItemSourceType = ItemSourceType.PROCEDURAL;
  switch (subtestType) {
    case SubtestType.MATRIX: {
      const served = generateNextMatrixItem(theta, "en");
      snapshot = served.snapshot;
      difficultyB = served.difficultyB;
      break;
    }
    case SubtestType.NUMERICAL: {
      const served = generateNextNumericalItem(theta, "en");
      snapshot = served.snapshot;
      difficultyB = served.difficultyB;
      break;
    }
    case SubtestType.SPATIAL: {
      const served = generateNextSpatialItem(theta, "en");
      snapshot = served.snapshot;
      difficultyB = served.difficultyB;
      break;
    }
    case SubtestType.VERBAL: {
      // Build a "no-repeat" set from prior responses' bankItemId.
      const askedIds = new Set<string>();
      for (const r of priorResponses) {
        if (r.bankItemId) askedIds.add(r.bankItemId);
      }
      const served = await generateNextVerbalItem(theta, askedIds, "en");
      if (!served) {
        await finalizeSubtestRow(subtest.id, {
          theta,
          se,
          raw: rawScore(responses),
        });
        return {
          done: true,
          reason: "no-items-left",
          theta,
          thetaSE: se,
        };
      }
      snapshot = served.snapshot;
      difficultyB = served.difficultyB;
      bankItemId = served.bankItemId;
      sourceType = ItemSourceType.BANK;
      break;
    }
    default:
      throw new Error(
        `serveNextItem: subtest ${subtestType} is not yet wired`,
      );
  }

  const validated = ItemSnapshotSchema.parse(snapshot);

  const created = await db.itemResponse.create({
    data: {
      subtestResultId: subtest.id,
      itemSourceType: sourceType,
      bankItemId: bankItemId,
      itemSnapshot: validated as unknown as Prisma.InputJsonValue,
      difficultyB,
      deadlineAt: subtestDeadline,
    },
  });

  return {
    itemResponseId: created.id,
    snapshot: publicSnapshot(validated),
    deadlineAt: subtestDeadline.toISOString(),
    itemsAdministered: priorResponses.length + 1,
    maxItems: config.maxItems,
  };
}

// ─── Response recording ─────────────────────────────────────────────────────

export interface RecordResponseInput {
  attemptId: string;
  itemResponseId: string;
  /** Domain-specific answer; for MATRIX this is the option index. */
  userAnswer: unknown;
}

export async function recordResponse(input: RecordResponseInput) {
  const itemResponse = await db.itemResponse.findUnique({
    where: { id: input.itemResponseId },
    include: { subtestResult: true },
  });
  if (!itemResponse) throw new Error("itemResponse not found");
  if (itemResponse.subtestResult.attemptId !== input.attemptId) {
    throw new Error("attemptId mismatch — refusing to record");
  }
  // Idempotency: already-answered items return their existing record.
  if (itemResponse.answeredAt) {
    return itemResponse;
  }

  const now = new Date();
  const timedOut =
    itemResponse.deadlineAt !== null && now > itemResponse.deadlineAt;

  const snapshot = ItemSnapshotSchema.parse(itemResponse.itemSnapshot);
  let isCorrect: 0 | 1;
  switch (snapshot.kind) {
    case "MATRIX": {
      const idx =
        typeof input.userAnswer === "number" ? input.userAnswer : null;
      isCorrect = timedOut ? 0 : gradeMatrixAnswer(snapshot, idx);
      break;
    }
    case "NUMERICAL": {
      const idx =
        typeof input.userAnswer === "number" ? input.userAnswer : null;
      isCorrect = timedOut ? 0 : gradeNumericalAnswer(snapshot, idx);
      break;
    }
    case "DIGIT_SPAN":
    case "NBACK": {
      isCorrect = timedOut ? 0 : gradeWorkingMemoryAnswer(snapshot, input.userAnswer);
      break;
    }
    case "VERBAL": {
      const idx =
        typeof input.userAnswer === "number" ? input.userAnswer : null;
      isCorrect = timedOut ? 0 : gradeVerbalAnswer(snapshot, idx);
      break;
    }
    case "PAPER_FOLDING":
    case "MENTAL_ROTATION": {
      const idx =
        typeof input.userAnswer === "number" ? input.userAnswer : null;
      isCorrect = timedOut ? 0 : gradeSpatialAnswer(snapshot, idx);
      break;
    }
    case "SYMBOL_MATCHING": {
      const graded = gradeSymbolMatchingAnswer(snapshot, input.userAnswer);
      isCorrect = timedOut ? 0 : graded.isCorrect;
      // Persist θ + raw onto the SubtestResult immediately for finalize to read.
      await db.subtestResult.update({
        where: { id: itemResponse.subtestResultId },
        data: {
          theta: graded.theta,
          thetaSE: 0.5, // single-trial heuristic SE
          rawScore: graded.rawScore,
        },
      });
      break;
    }
  }

  return db.itemResponse.update({
    where: { id: input.itemResponseId },
    data: {
      userAnswer: input.userAnswer as Prisma.InputJsonValue,
      isCorrect: isCorrect === 1,
      timedOut,
      answeredAt: now,
    },
  });
}

// ─── Subtest finalize ───────────────────────────────────────────────────────

interface SubtestSummary {
  theta: number;
  se: number;
  raw: number;
}

async function summarizeSubtest(subtestId: string): Promise<SubtestSummary> {
  const responses = await db.itemResponse.findMany({
    where: { subtestResultId: subtestId, answeredAt: { not: null } },
  });
  const rs: Response[] = responses.map((r) => ({
    b: r.difficultyB,
    u: r.isCorrect ? 1 : 0,
  }));
  const { theta, se } = updateAbility(rs);
  return { theta, se, raw: rawScore(rs) };
}

function rawScore(rs: Response[]): number {
  // Difficulty-weighted raw score: sum of b for items answered correctly,
  // shifted to be non-negative for easier UI display.
  let s = 0;
  for (const r of rs) if (r.u === 1) s += r.b + 3; // +3 ≈ tier-1 floor
  return s;
}

async function finalizeSubtestRow(
  subtestId: string,
  summary: SubtestSummary,
): Promise<void> {
  await db.subtestResult.update({
    where: { id: subtestId },
    data: {
      theta: summary.theta,
      thetaSE: Number.isFinite(summary.se) ? summary.se : null,
      rawScore: summary.raw,
      itemsAdministered: await db.itemResponse.count({
        where: { subtestResultId: subtestId, answeredAt: { not: null } },
      }),
      completedAt: new Date(),
    },
  });
}

// ─── Attempt finalize ───────────────────────────────────────────────────────
// Stub: composite scoring lives in lib/scoring/composite.ts (next milestone).

export async function getAttemptStatus(attemptId: string) {
  const attempt = await db.testAttempt.findUnique({
    where: { id: attemptId },
    include: {
      subtests: { include: { responses: false } },
    },
  });
  if (!attempt) return null;
  const completed = SUBTEST_ORDER.filter((t) =>
    attempt.subtests.find((s) => s.subtestType === t && s.completedAt),
  );
  return {
    attempt,
    completedSubtests: completed,
    nextSubtest: SUBTEST_ORDER.find(
      (t) => !attempt.subtests.find((s) => s.subtestType === t && s.completedAt),
    ),
  };
}

// Re-export for callers that want the snapshot type.
export type { MatrixSnapshot };
