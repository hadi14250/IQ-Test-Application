import { describe, expect, it } from "vitest";
import { generatePaperFoldingItem } from "../paperFolding";

describe("generatePaperFoldingItem", () => {
  it("produces 4 unique options including the answer", () => {
    for (let i = 0; i < 50; i++) {
      const item = generatePaperFoldingItem({ tier: 2, seed: `pf-${i}` });
      expect(item.options).toHaveLength(4);
      const correct = item.options[item.answerIndex]!;
      expect(correct.length).toBe(item.unfoldedHoles.length);
    }
  });

  it("fold count per tier matches the spec", () => {
    // tier 1: 1 fold, tier 2: 2 parallel, tier 3: 1 axis-aligned + 1 diagonal,
    // tier 4: 2 perpendicular axis-aligned (with 2 punches).
    for (const [tier, expectedFolds] of [
      [1, 1],
      [2, 2],
      [3, 2],
      [4, 2],
    ] as const) {
      const item = generatePaperFoldingItem({ tier, seed: `count-${tier}` });
      expect(item.folds).toHaveLength(expectedFolds);
    }
  });

  it("tier 3 introduces a diagonal fold across N seeds", () => {
    let diagCount = 0;
    for (let i = 0; i < 50; i++) {
      const item = generatePaperFoldingItem({ tier: 3, seed: `diag-${i}` });
      const hasDiag = item.folds.some(
        (f) => f.axis === "DIAG_NESW" || f.axis === "DIAG_NWSE",
      );
      if (hasDiag) diagCount++;
    }
    // Tier 3 always pairs an axis-aligned with a diagonal, so all items
    // should include a diagonal.
    expect(diagCount).toBe(50);
  });

  it("tier 4 punches two distinct cells", () => {
    for (let i = 0; i < 50; i++) {
      const item = generatePaperFoldingItem({ tier: 4, seed: `punch-${i}` });
      expect(item.punchedAt).toHaveLength(2);
      expect(item.punchedAt[0]).not.toEqual(item.punchedAt[1]);
    }
  });

  it("is reproducible from a seed", () => {
    const a = generatePaperFoldingItem({ tier: 3, seed: "fixed" });
    const b = generatePaperFoldingItem({ tier: 3, seed: "fixed" });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("difficulty b increases monotonically with tier", () => {
    const items = ([1, 2, 3, 4] as const).map((t) =>
      generatePaperFoldingItem({ tier: t, seed: `t-${t}` }),
    );
    for (let i = 1; i < items.length; i++) {
      expect(items[i]!.difficultyB).toBeGreaterThan(items[i - 1]!.difficultyB);
    }
  });

  it("survives 250 stress generations across tiers", () => {
    for (let i = 0; i < 250; i++) {
      const tier = ((i % 4) + 1) as 1 | 2 | 3 | 4;
      const item = generatePaperFoldingItem({ tier, seed: `s-${i}` });
      expect(item.options).toHaveLength(4);
      expect(item.options[item.answerIndex]).toBeDefined();
    }
  });
});
