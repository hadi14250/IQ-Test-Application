// Numerical subtest server adapter.

import { generateNumericalItem, type NumericalItem } from "@/lib/generators/numerical";
import { selectNextItem, type ItemRef } from "@/lib/cat";
import { nanoid } from "nanoid";
import type { NumericalSnapshot } from "../itemSnapshot";

const TIERS = [1, 2, 3, 4] as const;

interface Candidate {
  tier: 1 | 2 | 3 | 4;
  difficultyB: number;
  seed: string;
  item: NumericalItem;
}

function buildPool(theta: number): ItemRef<Candidate>[] {
  const pool: ItemRef<Candidate>[] = [];
  for (const tier of TIERS) {
    const seed = nanoid(16);
    const item = generateNumericalItem({ tier, seed });
    pool.push({
      id: `numerical:${tier}:${seed}`,
      b: item.difficultyB,
      payload: { tier, difficultyB: item.difficultyB, seed, item },
    });
  }
  void theta;
  return pool;
}

export interface ServedNumericalItem {
  snapshot: NumericalSnapshot;
  difficultyB: number;
}

export function generateNextNumericalItem(
  theta: number,
  locale = "en",
): ServedNumericalItem {
  const pool = buildPool(theta);
  const chosen = selectNextItem(theta, pool, new Set(), {
    epsilon: 0.15,
    kRandom: 2,
  });
  if (!chosen) throw new Error("numerical: empty pool");
  const { item, tier, seed } = chosen.payload;
  const snapshot: NumericalSnapshot = {
    kind: "NUMERICAL",
    seed,
    tier,
    difficultyB: item.difficultyB,
    visible: item.visible,
    options: item.options,
    correctIndex: item.answerIndex,
    locale,
  };
  return { snapshot, difficultyB: item.difficultyB };
}

export function gradeNumericalAnswer(
  snapshot: NumericalSnapshot,
  userAnswerIndex: number | null,
): 0 | 1 {
  if (userAnswerIndex === null) return 0;
  return userAnswerIndex === snapshot.correctIndex ? 1 : 0;
}
