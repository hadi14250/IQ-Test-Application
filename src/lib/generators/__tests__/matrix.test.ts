import { describe, expect, it } from "vitest";
import {
  generateMatrixItem,
  rejectionReason,
  type CellAttrs,
} from "../matrix";

const cellEq = (a: CellAttrs, b: CellAttrs) =>
  a.shape === b.shape &&
  a.count === b.count &&
  a.fill === b.fill &&
  a.rotation === b.rotation;

describe("generateMatrixItem", () => {
  for (const tier of [1, 2, 3, 4] as const) {
    it(`produces a 3×3 grid with 8 options for tier ${tier}`, () => {
      const item = generateMatrixItem({ tier, seed: `t${tier}` });
      expect(item.grid).toHaveLength(3);
      for (const row of item.grid) expect(row).toHaveLength(3);
      expect(item.options).toHaveLength(8);
    });

    it(`places the answer at grid[2][2] for tier ${tier}`, () => {
      const item = generateMatrixItem({ tier, seed: `t${tier}b` });
      expect(cellEq(item.answer, item.grid[2]![2]!)).toBe(true);
    });

    it(`includes the answer exactly once in options for tier ${tier}`, () => {
      const item = generateMatrixItem({ tier, seed: `t${tier}c` });
      const matches = item.options.filter((o) => cellEq(o, item.answer));
      expect(matches).toHaveLength(1);
      expect(item.options[item.answerIndex]).toBeDefined();
      expect(cellEq(item.options[item.answerIndex]!, item.answer)).toBe(true);
    });

    it(`has visually-unique options for tier ${tier}`, () => {
      // Two options must never look the same on screen. Since several shapes
      // are rotation-invariant (circle, square, diamond), comparing raw
      // attributes isn't enough — we collapse rotation per shape's visual
      // symmetry before comparing.
      const canonRot = (s: string, r: number) => {
        if (s === "circle" || s === "square" || s === "diamond") return 0;
        if (s === "hexagon") return r === 90 || r === 270 ? 90 : 0;
        return r;
      };
      const item = generateMatrixItem({ tier, seed: `t${tier}d` });
      const seen = new Set<string>();
      for (const o of item.options) {
        const k = `${o.shape}|${o.count}|${o.fill}|${canonRot(o.shape, o.rotation)}`;
        expect(seen.has(k)).toBe(false);
        seen.add(k);
      }
    });
  }

  it("is reproducible from a seed", () => {
    const a = generateMatrixItem({ tier: 3, seed: "fixed-seed-42" });
    const b = generateMatrixItem({ tier: 3, seed: "fixed-seed-42" });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("produces different items for different seeds", () => {
    const a = generateMatrixItem({ tier: 2, seed: "alpha" });
    const b = generateMatrixItem({ tier: 2, seed: "beta" });
    expect(JSON.stringify(a.grid)).not.toBe(JSON.stringify(b.grid));
  });

  it("difficulty b increases monotonically with tier", () => {
    const items = ([1, 2, 3, 4] as const).map((tier) =>
      generateMatrixItem({ tier, seed: `tier-${tier}` }),
    );
    for (let i = 1; i < items.length; i++) {
      expect(items[i]!.difficultyB).toBeGreaterThan(items[i - 1]!.difficultyB);
    }
  });

  it("survives 200 independent generations across tiers", () => {
    for (let i = 0; i < 200; i++) {
      const tier = ((i % 4) + 1) as 1 | 2 | 3 | 4;
      const item = generateMatrixItem({ tier, seed: `stress-${i}` });
      expect(item.options).toHaveLength(8);
    }
  });

  // Ambiguity sweep: we ran into a bug where two options rendered identically.
  // The fix added a visual-uniqueness guard plus a rule-ambiguity guard. This
  // test runs 250 fresh items per tier and asserts that no item survives with
  // either issue, by re-checking the invariants externally.
  for (const tier of [1, 2, 3, 4] as const) {
    it(`tier ${tier}: 250 items have visually-unique options`, () => {
      const canonRot = (s: string, r: number) => {
        if (s === "circle" || s === "square" || s === "diamond") return 0;
        if (s === "hexagon") return r === 90 || r === 270 ? 90 : 0;
        return r;
      };
      for (let i = 0; i < 250; i++) {
        const item = generateMatrixItem({ tier, seed: `vuniq-${tier}-${i}` });
        const seen = new Set<string>();
        for (const o of item.options) {
          const k = `${o.shape}|${o.count}|${o.fill}|${canonRot(o.shape, o.rotation)}`;
          expect(seen.has(k)).toBe(false);
          seen.add(k);
        }
      }
    });
  }

  // Distribution-of-three (setXor) detection: when an attribute follows the
  // setXor rule, every row contains all 3 of the same 3 distinct values. We
  // sweep tier-3 and tier-4 seeds and assert at least *some* items show this
  // pattern in at least one attribute. If this assertion never holds, the
  // setXor family isn't actually being chosen by the generator.
  it("tier 3+ items use setXor distribution somewhere across N seeds", () => {
    let setXorCount = 0;
    for (let i = 0; i < 200; i++) {
      const item = generateMatrixItem({ tier: 4, seed: `setxor-${i}` });
      // Heuristic: an attribute is "setXor-like" when each row has exactly 3
      // distinct values from the same 3-element set.
      for (const attr of ["shape", "count", "fill"] as const) {
        const r0 = new Set(item.grid[0]!.map((c) => c[attr]));
        const r1 = new Set(item.grid[1]!.map((c) => c[attr]));
        const r2 = new Set([
          item.grid[2]![0]![attr],
          item.grid[2]![1]![attr],
          item.answer[attr],
        ]);
        if (
          r0.size === 3 &&
          r1.size === 3 &&
          r2.size === 3 &&
          [...r0].every((v) => r1.has(v as never)) &&
          [...r0].every((v) => r2.has(v as never))
        ) {
          setXorCount++;
          break;
        }
      }
    }
    expect(setXorCount).toBeGreaterThan(10);
  });

  // Arithmetic detection: when count or rotation follows arithmeticAdd or
  // arithmeticDiff, cell(r,2) is the result of an op on cell(r,0) and cell(r,1)
  // for every row r. Sweep tier-4 seeds and assert at least some items show
  // this pattern.
  it("tier 4 items use arithmetic on count/rotation across N seeds", () => {
    const COUNT = [1, 2, 3, 4];
    const ROT = [0, 90, 180, 270];
    const indexOf = (arr: number[], v: number) => arr.indexOf(v);
    const matchesOp = (
      domain: number[],
      a: number,
      b: number,
      c: number,
      op: "add" | "diff",
    ): boolean => {
      const i0 = indexOf(domain, a);
      const i1 = indexOf(domain, b);
      const i2 = indexOf(domain, c);
      if (i0 < 0 || i1 < 0 || i2 < 0) return false;
      const n = domain.length;
      const expected =
        op === "add" ? (i0 + i1) % n : Math.min(n - 1, Math.abs(i0 - i1));
      return expected === i2;
    };
    let arithCount = 0;
    for (let i = 0; i < 200; i++) {
      const item = generateMatrixItem({ tier: 4, seed: `arith-${i}` });
      for (const [attr, dom] of [
        ["count", COUNT],
        ["rotation", ROT],
      ] as const) {
        for (const op of ["add", "diff"] as const) {
          let ok = true;
          for (let r = 0; r < 3 && ok; r++) {
            const a = item.grid[r]![0]![attr] as number;
            const b = item.grid[r]![1]![attr] as number;
            const c = item.grid[r]![2]![attr] as number;
            if (!matchesOp(dom as number[], a, b, c, op)) ok = false;
          }
          if (ok) {
            arithCount++;
            break;
          }
        }
      }
    }
    expect(arithCount).toBeGreaterThan(5);
  });

  // Tier-4 mixed-family property: across a sweep, we expect to see items
  // where one attribute is plainly Latin-square-like (every row has the same
  // value across columns 0, 1, 2 — i.e. rowProgression) and another attribute
  // is *not* (uses arithmetic or setXor). This is the "switch reasoning mid
  // item" structural property tier 4 is supposed to enforce.
  it("tier 4 has items mixing progression with non-progression families", () => {
    const isRowProgression = (
      grid: CellAttrs[][],
      attr: keyof CellAttrs,
    ): boolean => {
      for (let r = 0; r < 3; r++) {
        const row = grid[r]!;
        const v = row[0]![attr];
        if (row[1]![attr] !== v || row[2]![attr] !== v) return false;
      }
      return true;
    };
    let mixedCount = 0;
    for (let i = 0; i < 200; i++) {
      const item = generateMatrixItem({ tier: 4, seed: `mix-${i}` });
      const attrs: Array<keyof CellAttrs> = ["shape", "count", "fill", "rotation"];
      const progAttrs = attrs.filter((a) => isRowProgression(item.grid, a));
      const nonProgActive = attrs.filter((a) => !isRowProgression(item.grid, a));
      // Mixed: at least one progression attr, at least one non-progression
      // attr that *varies* across the grid (i.e. isn't a constant inactive).
      const variedNonProg = nonProgActive.filter((a) => {
        const seen = new Set<unknown>();
        for (let r = 0; r < 3; r++)
          for (let c = 0; c < 3; c++) seen.add(item.grid[r]![c]![a]);
        return seen.size > 1;
      });
      if (progAttrs.length >= 1 && variedNonProg.length >= 1) mixedCount++;
    }
    expect(mixedCount).toBeGreaterThan(20);
  });

  // Reproducibility under the new family system: same seed → identical item.
  it("reproducibility holds under family selection across all tiers", () => {
    for (const tier of [1, 2, 3, 4] as const) {
      for (const seedSuffix of ["repro-a", "repro-b", "repro-c"]) {
        const seed = `repro-${tier}-${seedSuffix}`;
        const a = generateMatrixItem({ tier, seed });
        const b = generateMatrixItem({ tier, seed });
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      }
    }
  });

  // The verifier is the contract: every served item must pass it. If this
  // ever fails, a user is going to see a grid where the rule isn't actually
  // recoverable — exactly the bug class we keep hitting. Sweep tier 3 and 4
  // hard since that's where the new families live.
  it("every generated item passes the rejection-reason verifier", () => {
    for (const tier of [1, 2, 3, 4] as const) {
      for (let i = 0; i < 250; i++) {
        const item = generateMatrixItem({ tier, seed: `verify-${tier}-${i}` });
        const reason = rejectionReason(item.grid, item.options, item.answer);
        if (reason !== null) {
          throw new Error(
            `tier ${tier} seed verify-${tier}-${i} produced an item the verifier rejects with reason="${reason}". ` +
              `grid=${JSON.stringify(item.grid)} answer=${JSON.stringify(item.answer)}`,
          );
        }
        expect(reason).toBeNull();
      }
    }
  });
});
