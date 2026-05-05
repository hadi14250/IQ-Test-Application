// Next-item selection for the CAT engine.
//
// Strategy: maximum Fisher information at the current θ, with optional
// exposure control. Items already administered are excluded.
//
// Exposure control: with probability `epsilon`, draw uniformly from the top
// `kRandom` items by information. This prevents the same handful of items
// from dominating the early stages of every test for similar examinees.
// epsilon = 0 is fully deterministic — used in tests for reproducibility.

import { itemInformation } from "./irt";
import type { ItemRef, SelectionOptions } from "./types";

const DEFAULTS = {
  epsilon: 0.15,
  kRandom: 5,
} as const;

export function selectNextItem<T>(
  theta: number,
  pool: readonly ItemRef<T>[],
  alreadyAsked: ReadonlySet<string>,
  options: SelectionOptions = {},
): ItemRef<T> | null {
  const epsilon = options.epsilon ?? DEFAULTS.epsilon;
  const kRandom = options.kRandom ?? DEFAULTS.kRandom;
  const rand = options.rand ?? Math.random;

  const candidates = pool.filter((item) => !alreadyAsked.has(item.id));
  if (candidates.length === 0) return null;

  const scored = candidates
    .map((item) => ({ item, info: itemInformation(theta, item.b) }))
    .sort((a, b) => b.info - a.info);

  const topK = scored.slice(0, Math.min(kRandom, scored.length));

  if (epsilon > 0 && rand() < epsilon) {
    const picked = topK[Math.floor(rand() * topK.length)];
    return picked ? picked.item : (topK[0]?.item ?? null);
  }

  return topK[0]?.item ?? null;
}
