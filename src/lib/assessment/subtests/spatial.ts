// Spatial subtest adapter — interleaves paper folding and mental rotation.

import { selectNextItem, type ItemRef } from "@/lib/cat";
import { nanoid } from "nanoid";
import {
  generatePaperFoldingItem,
  type PaperFoldingItem,
} from "@/lib/generators/paperFolding";
import {
  generateMentalRotationItem,
  type MentalRotationItem,
} from "@/lib/generators/mentalRotation";
import {
  renderPaperFolded,
  renderPaperUnfolded,
  renderShape,
} from "@/lib/generators/spatial.svg";
import type {
  MentalRotationSnapshot,
  PaperFoldingSnapshot,
} from "../itemSnapshot";

const TIERS = [1, 2, 3, 4] as const;

interface SpatialCandidate {
  kind: "PAPER_FOLDING" | "MENTAL_ROTATION";
  tier: 1 | 2 | 3 | 4;
  seed: string;
  difficultyB: number;
  pf?: PaperFoldingItem;
  mr?: MentalRotationItem;
}

function buildPool(): ItemRef<SpatialCandidate>[] {
  const pool: ItemRef<SpatialCandidate>[] = [];
  for (const tier of TIERS) {
    const seed = nanoid(16);
    if (Math.random() < 0.5) {
      const pf = generatePaperFoldingItem({ tier, seed });
      pool.push({
        id: `pf:${tier}:${seed}`,
        b: pf.difficultyB,
        payload: { kind: "PAPER_FOLDING", tier, seed, difficultyB: pf.difficultyB, pf },
      });
    } else {
      const mr = generateMentalRotationItem({ tier, seed });
      pool.push({
        id: `mr:${tier}:${seed}`,
        b: mr.difficultyB,
        payload: { kind: "MENTAL_ROTATION", tier, seed, difficultyB: mr.difficultyB, mr },
      });
    }
  }
  return pool;
}

export interface ServedSpatialItem {
  snapshot: PaperFoldingSnapshot | MentalRotationSnapshot;
  difficultyB: number;
}

export function generateNextSpatialItem(
  theta: number,
  locale = "en",
): ServedSpatialItem {
  const pool = buildPool();
  const chosen = selectNextItem(theta, pool, new Set(), {
    epsilon: 0.15,
    kRandom: 2,
  });
  if (!chosen) throw new Error("spatial: empty pool");
  const c = chosen.payload;

  if (c.kind === "PAPER_FOLDING") {
    const pf = c.pf!;
    const snap: PaperFoldingSnapshot = {
      kind: "PAPER_FOLDING",
      seed: c.seed,
      tier: c.tier,
      difficultyB: c.difficultyB,
      promptSvg: renderPaperFolded(pf.folds, pf.punchedAt),
      optionSvgs: pf.options.map((opt) => renderPaperUnfolded(opt)),
      correctIndex: pf.answerIndex,
      locale,
    };
    return { snapshot: snap, difficultyB: c.difficultyB };
  }

  const mr = c.mr!;
  const snap: MentalRotationSnapshot = {
    kind: "MENTAL_ROTATION",
    seed: c.seed,
    tier: c.tier,
    difficultyB: c.difficultyB,
    referenceSvg: renderShape(mr.reference),
    optionSvgs: mr.options.map((o) => renderShape(o.shape)),
    correctIndex: mr.answerIndex,
    locale,
    prompt: mr.transform
      ? `Rotate ${mr.transform.rotation}° clockwise, then mirror left-to-right. Pick the result.`
      : undefined,
  };
  return { snapshot: snap, difficultyB: c.difficultyB };
}

export function gradeSpatialAnswer(
  snapshot: PaperFoldingSnapshot | MentalRotationSnapshot,
  userAnswerIndex: number | null,
): 0 | 1 {
  if (userAnswerIndex === null) return 0;
  return userAnswerIndex === snapshot.correctIndex ? 1 : 0;
}
