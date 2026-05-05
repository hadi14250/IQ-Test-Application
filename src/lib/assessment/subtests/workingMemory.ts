// Working memory subtest: digit span (forward then backward) → n-back.
//
// Progression rules:
//   • Forward span starts at length 3, two trials per length.
//   • Length increases when at least one of the two trials at that length
//     passes; subtest moves to backward span when both fail at one length
//     (or length cap of 9 is reached).
//   • Backward span: same rules.
//   • After backward terminates, one n-back trial is administered.
//   • Subtest ends after the n-back trial.
//
// θ is computed from the maximum length passed (forward + backward) plus the
// n-back d' contribution, averaged.

import { ItemSourceType, type SubtestResult, type ItemResponse } from "@prisma/client";
import { db } from "@/lib/db";
import {
  ItemSnapshotSchema,
  type DigitSpanSnapshot,
  type ItemSnapshot,
  type NBackSnapshot,
} from "../itemSnapshot";
import {
  digitSpanDifficulty,
  generateDigitSpanTrial,
  gradeDigitSpan,
} from "@/lib/generators/digitSpan";
import {
  NBACK_LENGTH,
  NBACK_LEVEL,
  NBACK_SOA_MS,
  generateNBackTrial,
  scoreNBack,
} from "@/lib/generators/nback";

const FORWARD_START = 3;
const BACKWARD_START = 3;
const SPAN_CAP = 9;
const TRIALS_PER_LENGTH = 2;

interface SpanState {
  direction: "FORWARD" | "BACKWARD";
  length: number;
  trialsAtLength: number;
  passesAtLength: number;
  done: boolean;
  maxLengthPassed: number;
}

function emptySpanState(direction: "FORWARD" | "BACKWARD"): SpanState {
  return {
    direction,
    length: direction === "FORWARD" ? FORWARD_START : BACKWARD_START,
    trialsAtLength: 0,
    passesAtLength: 0,
    done: false,
    maxLengthPassed: 0,
  };
}

interface WMState {
  forward: SpanState;
  backward: SpanState;
  nbackDone: boolean;
}

async function loadResponses(subtestId: string): Promise<ItemResponse[]> {
  return db.itemResponse.findMany({
    where: { subtestResultId: subtestId },
    orderBy: { servedAt: "asc" },
  });
}

function reduceState(responses: ItemResponse[]): WMState {
  const state: WMState = {
    forward: emptySpanState("FORWARD"),
    backward: emptySpanState("BACKWARD"),
    nbackDone: false,
  };

  for (const r of responses) {
    let snap: ItemSnapshot;
    try {
      snap = ItemSnapshotSchema.parse(r.itemSnapshot);
    } catch {
      continue;
    }
    if (snap.kind === "DIGIT_SPAN") {
      const target = snap.direction === "FORWARD" ? state.forward : state.backward;
      if (target.done) continue;
      target.trialsAtLength += 1;
      // Only count answered trials toward pass/fail.
      if (r.answeredAt) {
        if (r.isCorrect === true) {
          target.passesAtLength += 1;
          target.maxLengthPassed = Math.max(target.maxLengthPassed, snap.length);
        }
      }
      if (target.trialsAtLength >= TRIALS_PER_LENGTH) {
        if (target.passesAtLength === 0) {
          target.done = true;
        } else if (target.length >= SPAN_CAP) {
          target.done = true;
        } else {
          target.length += 1;
          target.trialsAtLength = 0;
          target.passesAtLength = 0;
        }
      }
    } else if (snap.kind === "NBACK") {
      state.nbackDone = true;
    }
  }
  return state;
}

export interface ServedWorkingMemoryItem {
  snapshot: DigitSpanSnapshot | NBackSnapshot;
  difficultyB: number;
}

/** Returns the next trial to serve, or null if the subtest is exhausted. */
export async function generateNextWorkingMemoryItem(
  subtest: SubtestResult,
  locale = "en",
): Promise<ServedWorkingMemoryItem | null> {
  const responses = await loadResponses(subtest.id);
  const state = reduceState(responses);

  if (!state.forward.done) {
    const trial = generateDigitSpanTrial(state.forward.length, "FORWARD");
    const snap: DigitSpanSnapshot = {
      kind: "DIGIT_SPAN",
      seed: trial.seed || "",
      direction: "FORWARD",
      length: trial.length,
      digits: trial.digits,
      difficultyB: trial.difficultyB,
      locale,
    };
    return { snapshot: snap, difficultyB: trial.difficultyB };
  }

  if (!state.backward.done) {
    const trial = generateDigitSpanTrial(state.backward.length, "BACKWARD");
    const snap: DigitSpanSnapshot = {
      kind: "DIGIT_SPAN",
      seed: trial.seed || "",
      direction: "BACKWARD",
      length: trial.length,
      digits: trial.digits,
      difficultyB: trial.difficultyB,
      locale,
    };
    return { snapshot: snap, difficultyB: trial.difficultyB };
  }

  if (!state.nbackDone) {
    const trial = generateNBackTrial();
    const snap: NBackSnapshot = {
      kind: "NBACK",
      seed: trial.seed,
      level: NBACK_LEVEL as 2,
      soaMs: NBACK_SOA_MS,
      stimuli: trial.stimuli,
      targets: trial.targets,
      difficultyB: 0,
      locale,
    };
    return { snapshot: snap, difficultyB: 0 };
  }

  return null;
}

/** Grade a working-memory response. Returns 1 = pass, 0 = fail. */
export function gradeWorkingMemoryAnswer(
  snapshot: DigitSpanSnapshot | NBackSnapshot,
  userAnswer: unknown,
): 0 | 1 {
  if (snapshot.kind === "DIGIT_SPAN") {
    if (!Array.isArray(userAnswer)) return 0;
    const ints: number[] = [];
    for (const x of userAnswer) {
      if (typeof x !== "number" || !Number.isInteger(x)) return 0;
      ints.push(x);
    }
    const trial = {
      digits: snapshot.digits,
      direction: snapshot.direction,
      length: snapshot.length,
      difficultyB: snapshot.difficultyB,
      seed: snapshot.seed,
    };
    return gradeDigitSpan(trial, ints) ? 1 : 0;
  }

  // NBACK: pass = d' >= 1 (chance ≈ 0; healthy adults ~1.5).
  if (typeof userAnswer !== "object" || userAnswer === null) return 0;
  const obj = userAnswer as { pressedIndices?: unknown };
  if (!Array.isArray(obj.pressedIndices)) return 0;
  const indices: number[] = [];
  for (const x of obj.pressedIndices) {
    if (typeof x === "number" && Number.isInteger(x)) indices.push(x);
  }
  const score = scoreNBack(
    {
      stimuli: snapshot.stimuli,
      targets: snapshot.targets,
      seed: snapshot.seed,
    },
    { pressedIndices: indices },
  );
  return score.dPrime >= 1 ? 1 : 0;
}

/** Final per-subtest summary: max-span theta blended with n-back theta. */
export async function summarizeWorkingMemory(subtestId: string): Promise<{
  theta: number;
  se: number;
  raw: number;
}> {
  const responses = await loadResponses(subtestId);
  const state = reduceState(responses);

  // Forward and backward span → theta via difficulty mapping.
  const fwdTheta = digitSpanDifficulty(state.forward.maxLengthPassed, "FORWARD");
  const bwdTheta = digitSpanDifficulty(state.backward.maxLengthPassed, "BACKWARD");

  // N-back theta from d'.
  let nbackTheta = 0;
  let nbackPresent = false;
  for (const r of responses) {
    let snap: ItemSnapshot;
    try {
      snap = ItemSnapshotSchema.parse(r.itemSnapshot);
    } catch {
      continue;
    }
    if (snap.kind === "NBACK" && r.answeredAt) {
      nbackPresent = true;
      // userAnswer should be { pressedIndices: number[] }
      const ans = r.userAnswer as { pressedIndices?: number[] } | null;
      const indices = ans?.pressedIndices ?? [];
      const score = scoreNBack(
        { stimuli: snap.stimuli, targets: snap.targets, seed: snap.seed },
        { pressedIndices: indices },
      );
      nbackTheta = score.theta;
    }
  }

  const components: number[] = [fwdTheta, bwdTheta];
  if (nbackPresent) components.push(nbackTheta);
  const theta = components.reduce((a, b) => a + b, 0) / components.length;

  // Heuristic SE: number of components and trials. Span trials are ~2× per
  // length on average; we approximate SE as 1/√n_components·n_trials_per.
  const se = 1 / Math.sqrt(components.length * 2);

  return { theta, se, raw: state.forward.maxLengthPassed + state.backward.maxLengthPassed };
}

export const WM_CONST = {
  FORWARD_START,
  BACKWARD_START,
  SPAN_CAP,
  TRIALS_PER_LENGTH,
  NBACK_LENGTH,
  NBACK_SOA_MS,
};
