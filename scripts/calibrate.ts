// Synthetic norm table generator (per Q1 = b).
//
// Simulates N examinees with abilities θ ~ N(0, 1) and runs each through the
// same item-serving + grading logic used by the live engine. Records each
// examinee's final θ per subtest plus their composite IQ. Builds empirical
// percentile points (every 1%) and persists them into NormTable.
//
// Run with: pnpm tsx scripts/calibrate.ts [--n 1000]
//
// This script is independent of an HTTP server and the DB-backed code paths
// — it talks directly to generators and the CAT engine. The output is one
// `NormTable` row per subtest plus one composite row.

import { PrismaClient, SubtestType } from "@prisma/client";
import { selectNextItem, shouldStop, updateAbility } from "../src/lib/cat";
import type { ItemRef, Response } from "../src/lib/cat";
import { SUBTEST_CONFIG } from "../src/lib/assessment/config";
import { generateMatrixItem } from "../src/lib/generators/matrix";
import { generateNumericalItem } from "../src/lib/generators/numerical";
import { generatePaperFoldingItem } from "../src/lib/generators/paperFolding";
import { generateMentalRotationItem } from "../src/lib/generators/mentalRotation";
import {
  digitSpanDifficulty,
  generateDigitSpanTrial,
  gradeDigitSpan,
} from "../src/lib/generators/digitSpan";
import {
  generateNBackTrial,
  scoreNBack,
} from "../src/lib/generators/nback";
import {
  generateSymbolMatchingTrial,
  scoreSymbolMatching,
} from "../src/lib/generators/symbolMatching";
import { computeCompositeLinear } from "../src/lib/scoring/composite";
import { thetaToIQ } from "../src/lib/scoring/iq";
import { pCorrect } from "../src/lib/cat/irt";

const N_DEFAULT = 1000;

// ─── Simulated examinee responder ───────────────────────────────────────────

function bernoulli(p: number, rand: () => number): 0 | 1 {
  return rand() < p ? 1 : 0;
}

// xorshift32 deterministic RNG seeded per examinee.
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}

// Box-Muller transform for sampling N(0, 1).
function gauss(rand: () => number): number {
  const u1 = Math.max(rand(), 1e-9);
  const u2 = rand();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

// ─── Per-subtest CAT simulation ─────────────────────────────────────────────

function simulateCATSubtest(
  trueTheta: number,
  generateItem: () => { difficultyB: number; correctIndex: number; numOptions: number },
  config: { maxItems: number; minItems: number; seThreshold: number },
  rand: () => number,
): { theta: number; se: number } {
  // Build virtual pool of 4 candidate items per "tick" by repeatedly calling
  // generateItem — same as the live engine's per-call pool construction.
  const responses: Response[] = [];
  let theta = 0;
  let se = Infinity;

  while (responses.length < config.maxItems) {
    const decision = shouldStop({
      se,
      itemsAdministered: responses.length,
      itemsRemaining: config.maxItems - responses.length,
      criteria: { ...config },
    });
    if (decision.shouldStop) break;

    // Generate a small pool and let selectNextItem pick.
    const pool: ItemRef<{ correctIndex: number; numOptions: number }>[] = [];
    for (let i = 0; i < 4; i++) {
      const item = generateItem();
      pool.push({
        id: `cand-${responses.length}-${i}`,
        b: item.difficultyB,
        payload: { correctIndex: item.correctIndex, numOptions: item.numOptions },
      });
    }
    const chosen = selectNextItem(theta, pool, new Set(), {
      epsilon: 0.15,
      kRandom: 2,
      rand,
    });
    if (!chosen) break;
    const u = bernoulli(pCorrect(trueTheta, chosen.b), rand);
    responses.push({ b: chosen.b, u });
    const updated = updateAbility(responses);
    theta = updated.theta;
    se = updated.se;
  }
  return { theta, se: Number.isFinite(se) ? se : 1 };
}

function simulateMatrix(trueTheta: number, rand: () => number) {
  const cfg = SUBTEST_CONFIG.MATRIX;
  return simulateCATSubtest(
    trueTheta,
    () => {
      const tier = (1 + Math.floor(rand() * 4)) as 1 | 2 | 3 | 4;
      const it = generateMatrixItem({
        tier,
        seed: `cal-${rand().toString().slice(2, 10)}`,
      });
      return {
        difficultyB: it.difficultyB,
        correctIndex: it.answerIndex,
        numOptions: 8,
      };
    },
    cfg,
    rand,
  );
}

function simulateNumerical(trueTheta: number, rand: () => number) {
  const cfg = SUBTEST_CONFIG.NUMERICAL;
  return simulateCATSubtest(
    trueTheta,
    () => {
      const tier = (1 + Math.floor(rand() * 4)) as 1 | 2 | 3 | 4;
      const it = generateNumericalItem({
        tier,
        seed: `cal-${rand().toString().slice(2, 10)}`,
      });
      return {
        difficultyB: it.difficultyB,
        correctIndex: it.answerIndex,
        numOptions: 6,
      };
    },
    cfg,
    rand,
  );
}

function simulateSpatial(trueTheta: number, rand: () => number) {
  const cfg = SUBTEST_CONFIG.SPATIAL;
  return simulateCATSubtest(
    trueTheta,
    () => {
      const tier = (1 + Math.floor(rand() * 4)) as 1 | 2 | 3 | 4;
      if (rand() < 0.5) {
        const it = generatePaperFoldingItem({
          tier,
          seed: `cal-${rand().toString().slice(2, 10)}`,
        });
        return {
          difficultyB: it.difficultyB,
          correctIndex: it.answerIndex,
          numOptions: 4,
        };
      }
      const it = generateMentalRotationItem({
        tier,
        seed: `cal-${rand().toString().slice(2, 10)}`,
      });
      return {
        difficultyB: it.difficultyB,
        correctIndex: it.answerIndex,
        numOptions: 4,
      };
    },
    cfg,
    rand,
  );
}

async function simulateVerbal(
  trueTheta: number,
  bank: Array<{ id: string; b: number }>,
  rand: () => number,
) {
  const cfg = SUBTEST_CONFIG.VERBAL;
  const responses: Response[] = [];
  let theta = 0;
  let se = Infinity;
  const asked = new Set<string>();
  while (responses.length < cfg.maxItems) {
    const decision = shouldStop({
      se,
      itemsAdministered: responses.length,
      itemsRemaining: cfg.maxItems - responses.length,
      criteria: { ...cfg },
    });
    if (decision.shouldStop) break;
    const pool: ItemRef<{ id: string }>[] = bank
      .filter((b) => !asked.has(b.id))
      .map((b) => ({ id: b.id, b: b.b, payload: { id: b.id } }));
    const chosen = selectNextItem(theta, pool, new Set(), {
      epsilon: 0.15,
      kRandom: 4,
      rand,
    });
    if (!chosen) break;
    asked.add(chosen.id);
    const u = bernoulli(pCorrect(trueTheta, chosen.b), rand);
    responses.push({ b: chosen.b, u });
    const updated = updateAbility(responses);
    theta = updated.theta;
    se = updated.se;
  }
  return { theta, se: Number.isFinite(se) ? se : 1 };
}

function simulateWorkingMemory(trueTheta: number, rand: () => number) {
  // Forward span until two consecutive failures.
  const responder = (b: number) => bernoulli(pCorrect(trueTheta, b), rand);
  function maxSpan(direction: "FORWARD" | "BACKWARD"): number {
    let length = 3;
    let maxPassed = 0;
    while (length <= 9) {
      let passes = 0;
      for (let trial = 0; trial < 2; trial++) {
        const t = generateDigitSpanTrial(length, direction);
        const u = responder(t.difficultyB);
        const expected =
          direction === "FORWARD" ? t.digits : [...t.digits].reverse();
        // Synthetic responder: if "u=1" simulate correct, else random shuffle.
        const response =
          u === 1
            ? expected
            : (() => {
                const shuf = expected.slice();
                for (let i = shuf.length - 1; i > 0; i--) {
                  const j = Math.floor(rand() * (i + 1));
                  const tmp = shuf[i]!;
                  shuf[i] = shuf[j]!;
                  shuf[j] = tmp;
                }
                return shuf;
              })();
        if (gradeDigitSpan(t, response)) passes++;
      }
      if (passes === 0) break;
      maxPassed = length;
      length++;
    }
    return maxPassed;
  }
  const fwd = maxSpan("FORWARD");
  const bwd = maxSpan("BACKWARD");
  const fwdTheta = digitSpanDifficulty(fwd || 3, "FORWARD");
  const bwdTheta = digitSpanDifficulty(bwd || 3, "BACKWARD");

  // N-back: synthetic examinee responds with hit_rate ≈ Φ(trueTheta + 1.5)
  // (calibrated so θ=0 → d' ≈ 1.5).
  const trial = generateNBackTrial();
  const hitProb = Math.min(0.99, Math.max(0.01, 0.5 + trueTheta * 0.2));
  const faProb = Math.min(0.99, Math.max(0.01, 0.5 - trueTheta * 0.2));
  const pressed: number[] = [];
  for (let i = 0; i < trial.targets.length; i++) {
    const isTarget = trial.targets[i]!;
    const p = isTarget ? hitProb : faProb;
    if (rand() < p) pressed.push(i);
  }
  const score = scoreNBack(trial, { pressedIndices: pressed });

  const theta = (fwdTheta + bwdTheta + score.theta) / 3;
  const se = 1 / Math.sqrt(6);
  return { theta, se };
}

function simulateProcessingSpeed(trueTheta: number, rand: () => number) {
  const trial = generateSymbolMatchingTrial();
  // Synthetic responder: attempts ~ 25 + 6·θ pairs; correctness ~ 0.92.
  const attempts = Math.max(
    5,
    Math.min(trial.pairs.length, Math.round(25 + 6 * trueTheta + gauss(rand) * 3)),
  );
  const decisions: Array<true | false | null> = new Array(trial.pairs.length).fill(null);
  for (let i = 0; i < attempts; i++) {
    const correct = trial.pairs[i]!.isMatch;
    decisions[i] = rand() < 0.92 ? correct : !correct;
  }
  const score = scoreSymbolMatching(trial, { decisions });
  return { theta: score.theta, se: 0.5 };
}

// ─── Norm table assembly ────────────────────────────────────────────────────

function percentilePoints(values: number[]): Array<{ percentile: number; theta: number; iq: number }> {
  const sorted = values.slice().sort((a, b) => a - b);
  const points: Array<{ percentile: number; theta: number; iq: number }> = [];
  for (let p = 1; p <= 99; p++) {
    const rank = Math.floor((p / 100) * (sorted.length - 1));
    const theta = sorted[rank]!;
    points.push({ percentile: p, theta, iq: thetaToIQ(theta) });
  }
  return points;
}

async function main() {
  const args = process.argv.slice(2);
  const nIdx = args.indexOf("--n");
  const N = nIdx >= 0 ? Number.parseInt(args[nIdx + 1] ?? "", 10) : N_DEFAULT;
  if (!Number.isFinite(N) || N < 100) {
    throw new Error(`Invalid --n ${N}. Use --n 1000 or higher.`);
  }
  console.log(`Cogniva calibrate: simulating ${N} examinees…`);

  const db = new PrismaClient();
  try {
    const verbalBank = await db.questionBankItem.findMany({
      where: { domain: SubtestType.VERBAL, locale: "en", active: true },
      select: { id: true, difficultyB: true },
    });
    if (verbalBank.length === 0) {
      console.warn(
        "Warning: VERBAL bank is empty. Run `pnpm db:seed` before calibrating, or VERBAL norms will be skipped.",
      );
    }

    const thetas: Record<SubtestType, number[]> = {
      MATRIX: [],
      SPATIAL: [],
      NUMERICAL: [],
      VERBAL: [],
      WORKING_MEMORY: [],
      PROCESSING_SPEED: [],
    };
    const composites: number[] = [];

    for (let i = 0; i < N; i++) {
      const rand = makeRng(0xc0ffee + i);
      const trueTheta = gauss(rand);

      const matrix = simulateMatrix(trueTheta, rand);
      const spatial = simulateSpatial(trueTheta, rand);
      const numerical = simulateNumerical(trueTheta, rand);
      const verbal =
        verbalBank.length > 0
          ? await simulateVerbal(
              trueTheta,
              verbalBank.map((b) => ({ id: b.id, b: b.difficultyB })),
              rand,
            )
          : { theta: trueTheta, se: 1 };
      const wm = simulateWorkingMemory(trueTheta, rand);
      const ps = simulateProcessingSpeed(trueTheta, rand);

      thetas.MATRIX.push(matrix.theta);
      thetas.SPATIAL.push(spatial.theta);
      thetas.NUMERICAL.push(numerical.theta);
      thetas.VERBAL.push(verbal.theta);
      thetas.WORKING_MEMORY.push(wm.theta);
      thetas.PROCESSING_SPEED.push(ps.theta);

      const c = computeCompositeLinear([
        { type: SubtestType.MATRIX, theta: matrix.theta, thetaSE: matrix.se },
        { type: SubtestType.SPATIAL, theta: spatial.theta, thetaSE: spatial.se },
        { type: SubtestType.NUMERICAL, theta: numerical.theta, thetaSE: numerical.se },
        { type: SubtestType.VERBAL, theta: verbal.theta, thetaSE: verbal.se },
        { type: SubtestType.WORKING_MEMORY, theta: wm.theta, thetaSE: wm.se },
        { type: SubtestType.PROCESSING_SPEED, theta: ps.theta, thetaSE: ps.se },
      ]);
      composites.push((c.iq - 100) / 15); // back to θ scale for the table

      if ((i + 1) % 100 === 0) {
        console.log(`  …${i + 1}/${N}`);
      }
    }

    const version = "v1-synthetic";

    // Persist per-subtest tables.
    for (const t of Object.keys(thetas) as SubtestType[]) {
      if (thetas[t].length === 0) continue;
      const points = percentilePoints(thetas[t]);
      await db.normTable.upsert({
        where: {
          domain_version_isComposite: {
            domain: t,
            version,
            isComposite: false,
          },
        },
        create: {
          domain: t,
          version,
          isComposite: false,
          points: points as unknown as object,
        },
        update: {
          points: points as unknown as object,
          generatedAt: new Date(),
        },
      });
      console.log(`  Wrote norm table for ${t}.`);
    }

    // Composite. Postgres treats NULL as distinct in unique constraints, so
    // upsert by composite key doesn't apply. Use find-or-create.
    const compositePoints = percentilePoints(composites);
    const existing = await db.normTable.findFirst({
      where: { isComposite: true, version, domain: null },
    });
    if (existing) {
      await db.normTable.update({
        where: { id: existing.id },
        data: {
          points: compositePoints as unknown as object,
          generatedAt: new Date(),
        },
      });
    } else {
      await db.normTable.create({
        data: {
          version,
          isComposite: true,
          points: compositePoints as unknown as object,
        },
      });
    }
    console.log("  Wrote composite norm table.");
    console.log("Done.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
