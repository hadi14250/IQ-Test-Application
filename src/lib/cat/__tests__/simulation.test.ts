// End-to-end simulation: the CAT engine should recover a known true ability
// when run against a synthetic examinee that responds according to Rasch.

import { describe, expect, it } from "vitest";
import { selectNextItem } from "../selection";
import { shouldStop } from "../stopping";
import { updateAbility } from "../theta";
import { pCorrect } from "../irt";
import type { ItemRef, Response } from "../types";

function buildPool(size: number): ItemRef<null>[] {
  const items: ItemRef<null>[] = [];
  for (let i = 0; i < size; i++) {
    const b = -3 + (6 * i) / (size - 1);
    items.push({ id: `i${i}`, b, payload: null });
  }
  return items;
}

function simulate(trueTheta: number, seed: number) {
  let s = seed >>> 0;
  const rand = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };

  const pool = buildPool(80);
  const asked = new Set<string>();
  const responses: Response[] = [];
  const criteria = { seThreshold: 0.35, maxItems: 25, minItems: 5 };

  let theta = 0;
  let se = Number.POSITIVE_INFINITY;

  for (let step = 0; step < criteria.maxItems; step++) {
    const decision = shouldStop({
      se,
      itemsAdministered: responses.length,
      itemsRemaining: pool.length - asked.size,
      criteria,
    });
    if (decision.shouldStop) break;

    const next = selectNextItem(theta, pool, asked, {
      epsilon: 0.1,
      kRandom: 3,
      rand,
    });
    if (!next) break;
    asked.add(next.id);

    const u: 0 | 1 = rand() < pCorrect(trueTheta, next.b) ? 1 : 0;
    responses.push({ b: next.b, u });

    const updated = updateAbility(responses);
    theta = updated.theta;
    se = updated.se;
  }

  return { theta, se, n: responses.length };
}

function meanError(trueTheta: number, seeds: number[]): number {
  let total = 0;
  for (const seed of seeds) {
    const r = simulate(trueTheta, seed);
    total += Math.abs(r.theta - trueTheta);
  }
  return total / seeds.length;
}

describe("CAT engine simulation", () => {
  // 25-item test at peak info ≈ 0.25 → expected SE ≈ 1/√(25·0.25) = 0.4
  // logits, so per-seed error can exceed 0.4 by chance. Assert on the *mean*.
  const SEEDS = Array.from({ length: 30 }, (_, i) => 1000 + i * 17);

  it("recovers θ on average for a moderate-ability examinee (θ=1)", () => {
    expect(meanError(1.0, SEEDS)).toBeLessThan(0.4);
  });

  it("recovers θ on average for a low-ability examinee (θ=-1.5)", () => {
    expect(meanError(-1.5, SEEDS)).toBeLessThan(0.45);
  });

  it("recovers θ on average for an average examinee (θ=0)", () => {
    expect(meanError(0, SEEDS)).toBeLessThan(0.4);
  });

  it("never administers more than maxItems", () => {
    const result = simulate(0, 99);
    expect(result.n).toBeLessThanOrEqual(25);
  });

  it("administers at least minItems before stopping", () => {
    // Even an unambiguous true θ shouldn't stop after 1 or 2 items.
    const result = simulate(0, 99);
    expect(result.n).toBeGreaterThanOrEqual(5);
  });
});
