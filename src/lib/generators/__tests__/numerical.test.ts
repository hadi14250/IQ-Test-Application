import { describe, expect, it } from "vitest";
import { generateNumericalItem } from "../numerical";

describe("generateNumericalItem", () => {
  for (const tier of [1, 2, 3, 4] as const) {
    it(`produces 6 visible terms and 6 unique options for tier ${tier}`, () => {
      const item = generateNumericalItem({ tier, seed: `n${tier}` });
      expect(item.visible).toHaveLength(6);
      expect(item.options).toHaveLength(6);
      expect(new Set(item.options).size).toBe(6);
    });

    it(`places the correct answer in options for tier ${tier}`, () => {
      const item = generateNumericalItem({ tier, seed: `n${tier}b` });
      expect(item.options[item.answerIndex]).toBe(item.answer);
    });
  }

  it("is reproducible from a seed", () => {
    const a = generateNumericalItem({ tier: 2, seed: "fixed" });
    const b = generateNumericalItem({ tier: 2, seed: "fixed" });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("produces different items for different seeds", () => {
    const a = generateNumericalItem({ tier: 3, seed: "alpha" });
    const b = generateNumericalItem({ tier: 3, seed: "beta" });
    expect(a.visible).not.toEqual(b.visible);
  });

  it("difficulty b is monotonically increasing across tiers", () => {
    const items = ([1, 2, 3, 4] as const).map((t) =>
      generateNumericalItem({ tier: t, seed: `t${t}` }),
    );
    for (let i = 1; i < items.length; i++) {
      expect(items[i]!.difficultyB).toBeGreaterThan(items[i - 1]!.difficultyB);
    }
  });

  it("survives 200 stress generations", () => {
    for (let i = 0; i < 200; i++) {
      const tier = ((i % 4) + 1) as 1 | 2 | 3 | 4;
      const item = generateNumericalItem({ tier, seed: `stress-${i}` });
      expect(item.options).toHaveLength(6);
    }
  });

  it("arithmetic tier-1 items follow a constant difference", () => {
    const item = generateNumericalItem({ tier: 1, seed: "arith-check" });
    const diffs: number[] = [];
    for (let i = 1; i < item.visible.length; i++) {
      diffs.push(item.visible[i]! - item.visible[i - 1]!);
    }
    const first = diffs[0]!;
    expect(diffs.every((d) => d === first)).toBe(true);
    expect(item.visible[5]! + first).toBe(item.answer);
  });
});
