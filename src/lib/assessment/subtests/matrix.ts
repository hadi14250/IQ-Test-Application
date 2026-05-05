// Matrix subtest server adapter.
//
// Responsibilities:
//   • generateNextItem(theta, askedSeeds): pick a difficulty tier near θ,
//     generate a unique item, build the snapshot.
//   • grade(snapshot, userAnswer): compare to correctIndex.
//
// The CAT engine wants `ItemRef` objects to choose from. Procedural items
// don't form a fixed pool — but we can synthesize a "virtual pool" by
// generating one candidate per tier and letting selection.ts pick by
// information. This keeps the engine generic without hard-coding matrix.

import {
  explainMatrixItem,
  generateMatrixItem,
  type MatrixItem,
} from "@/lib/generators/matrix";
import {
  hatchDefsSVG,
  renderMatrixGridSVG,
  renderOptionTileSVG,
} from "@/lib/generators/matrix.svg";
import type { MatrixSnapshot } from "../itemSnapshot";
import { selectNextItem, type ItemRef } from "@/lib/cat";
import { nanoid } from "nanoid";

const TIERS = [1, 2, 3, 4] as const;

interface VirtualMatrixCandidate {
  tier: 1 | 2 | 3 | 4;
  difficultyB: number;
  seed: string;
  item: MatrixItem;
}

function buildCandidatePool(theta: number): ItemRef<VirtualMatrixCandidate>[] {
  // Generate one candidate per tier with a fresh seed each call. Selection
  // picks the tier whose b is closest to θ; the seed becomes part of the
  // ItemRef.id so the engine treats every fresh candidate as a new item.
  const pool: ItemRef<VirtualMatrixCandidate>[] = [];
  for (const tier of TIERS) {
    const seed = nanoid(16);
    const item = generateMatrixItem({ tier, seed });
    pool.push({
      id: `matrix:${tier}:${seed}`,
      b: item.difficultyB,
      payload: { tier, difficultyB: item.difficultyB, seed, item },
    });
  }
  // theta is unused here directly — kept in signature so the surface mirrors
  // future bank-pull adapters that may pre-filter by theta.
  void theta;
  return pool;
}

export interface ServedMatrixItem {
  snapshot: MatrixSnapshot;
  difficultyB: number;
}

/** Synthesize a matrix item near the current θ and snapshot it. */
export function generateNextMatrixItem(
  theta: number,
  locale = "en",
): ServedMatrixItem {
  const pool = buildCandidatePool(theta);
  const chosen = selectNextItem(theta, pool, new Set(), {
    epsilon: 0.15,
    kRandom: 2,
  });
  if (!chosen) {
    // Pool of 4 is never empty — but guard anyway.
    throw new Error("matrix: candidate pool empty");
  }
  const { item, tier, seed } = chosen.payload;

  const snapshot: MatrixSnapshot = {
    kind: "MATRIX",
    seed,
    tier,
    difficultyB: item.difficultyB,
    gridSvg: renderMatrixGridSVG(item.grid),
    optionSvgs: item.options.map((o) => renderOptionTileSVG(o)),
    correctIndex: item.answerIndex,
    locale,
    // Always compute the explanation; publicSnapshot strips it in production.
    explanation: explainMatrixItem(item),
  };

  return { snapshot, difficultyB: item.difficultyB };
}

/** Grade an answer against the snapshot. Returns 1 (correct) or 0. */
export function gradeMatrixAnswer(
  snapshot: MatrixSnapshot,
  userAnswerIndex: number | null,
): 0 | 1 {
  if (userAnswerIndex === null) return 0;
  return userAnswerIndex === snapshot.correctIndex ? 1 : 0;
}

/** Re-export for the runner to ensure the page injects defs. */
export { hatchDefsSVG };
