// Processing speed adapter — single trial, single submission.

import {
  generateSymbolMatchingTrial,
  scoreSymbolMatching,
  type SymbolMatchingResponse,
} from "@/lib/generators/symbolMatching";
import type { SymbolMatchingSnapshot } from "../itemSnapshot";

export interface ServedSymbolMatchingItem {
  snapshot: SymbolMatchingSnapshot;
  difficultyB: number;
}

export function generateNextSymbolMatchingItem(
  locale = "en",
): ServedSymbolMatchingItem {
  const trial = generateSymbolMatchingTrial();
  const snapshot: SymbolMatchingSnapshot = {
    kind: "SYMBOL_MATCHING",
    seed: trial.seed,
    keyByDigit: trial.key.keyByDigit as unknown as string[],
    pairs: trial.pairs,
    durationMs: trial.durationMs,
    difficultyB: 0,
    locale,
  };
  return { snapshot, difficultyB: 0 };
}

export function gradeSymbolMatchingAnswer(
  snapshot: SymbolMatchingSnapshot,
  userAnswer: unknown,
): { isCorrect: 0 | 1; theta: number; rawScore: number } {
  if (typeof userAnswer !== "object" || userAnswer === null) {
    return { isCorrect: 0, theta: -2, rawScore: 0 };
  }
  const obj = userAnswer as { decisions?: unknown };
  if (!Array.isArray(obj.decisions)) {
    return { isCorrect: 0, theta: -2, rawScore: 0 };
  }
  const decisions: Array<true | false | null> = obj.decisions.map((d) => {
    if (d === true || d === false) return d;
    return null;
  });
  const trial = {
    key: { keyByDigit: snapshot.keyByDigit as unknown as never },
    pairs: snapshot.pairs as never,
    durationMs: snapshot.durationMs,
    seed: snapshot.seed,
  };
  const score = scoreSymbolMatching(
    trial as Parameters<typeof scoreSymbolMatching>[0],
    { decisions } satisfies SymbolMatchingResponse,
  );
  // "isCorrect" maps to attempted-the-task: any positive score → 1.
  return {
    isCorrect: score.rawScore > 0 ? 1 : 0,
    theta: score.theta,
    rawScore: score.rawScore,
  };
}
