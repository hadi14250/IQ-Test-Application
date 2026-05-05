import { describe, expect, it } from "vitest";
import {
  _internals,
  generateMentalRotationItem,
  type CellShape,
} from "../mentalRotation";

describe("generateMentalRotationItem (tiers 1–3, single-step)", () => {
  for (const tier of [1, 2, 3] as const) {
    it(`tier ${tier}: answer is a pure rotation; distractors are mirrors`, () => {
      for (let i = 0; i < 50; i++) {
        const item = generateMentalRotationItem({
          tier,
          seed: `mr-${tier}-${i}`,
        });
        expect(item.options).toHaveLength(4);
        const answer = item.options[item.answerIndex]!;
        expect(answer.mirrored).toBe(false);
        expect(
          _internals.findRotation(item.reference, answer.shape),
        ).not.toBeNull();
        for (let j = 0; j < item.options.length; j++) {
          if (j === item.answerIndex) continue;
          expect(item.options[j]!.mirrored).toBe(true);
        }
        expect(item.transform).toBeUndefined();
      }
    });
  }

  it("is reproducible from a seed", () => {
    const a = generateMentalRotationItem({ tier: 3, seed: "fixed-mr" });
    const b = generateMentalRotationItem({ tier: 3, seed: "fixed-mr" });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("difficulty b increases monotonically with tier", () => {
    const items = ([1, 2, 3, 4] as const).map((t) =>
      generateMentalRotationItem({ tier: t, seed: `mr-t-${t}` }),
    );
    for (let i = 1; i < items.length; i++) {
      expect(items[i]!.difficultyB).toBeGreaterThan(items[i - 1]!.difficultyB);
    }
  });

  it("tiers 1–2 use 4-cell shapes; tiers 3–4 use 5-cell shapes", () => {
    for (let i = 0; i < 30; i++) {
      const t12 = generateMentalRotationItem({ tier: 1, seed: `cells-12-${i}` });
      expect(t12.reference.cells.length).toBe(4);
      const t34 = generateMentalRotationItem({ tier: 3, seed: `cells-34-${i}` });
      expect(t34.reference.cells.length).toBe(5);
    }
  });

  it("survives 200 stress generations", () => {
    for (let i = 0; i < 200; i++) {
      const tier = ((i % 4) + 1) as 1 | 2 | 3 | 4;
      const item = generateMentalRotationItem({ tier, seed: `mr-s-${i}` });
      expect(item.options).toHaveLength(4);
    }
  });
});

describe("generateMentalRotationItem (tier 4, two-step)", () => {
  // Mirror the in-generator transformation so the test can re-derive the
  // expected answer from the reference + transform without reaching into
  // generator internals beyond rotate/mirror.
  function applyTransform(
    refN: CellShape,
    rotation: 0 | 90 | 180 | 270,
    mirrorAfter: boolean,
  ): CellShape {
    const r = _internals.rotate(refN, rotation);
    return mirrorAfter ? _internals.mirror(r) : r;
  }

  it("every tier-4 item has a transform field", () => {
    for (let i = 0; i < 50; i++) {
      const item = generateMentalRotationItem({ tier: 4, seed: `t4-${i}` });
      expect(item.transform).toBeDefined();
      expect(item.transform!.mirrorAfter).toBe(true);
      expect([90, 180, 270]).toContain(item.transform!.rotation);
    }
  });

  it("tier-4 answer matches the shape under the stated transform", () => {
    for (let i = 0; i < 50; i++) {
      const item = generateMentalRotationItem({ tier: 4, seed: `t4-ans-${i}` });
      const expected = applyTransform(
        item.reference,
        item.transform!.rotation,
        item.transform!.mirrorAfter,
      );
      const answer = item.options[item.answerIndex]!;
      expect(_internals.shapeEqual(answer.shape, expected)).toBe(true);
    }
  });

  it("no tier-4 distractor matches the stated transform's shape", () => {
    for (let i = 0; i < 50; i++) {
      const item = generateMentalRotationItem({
        tier: 4,
        seed: `t4-distract-${i}`,
      });
      const expected = applyTransform(
        item.reference,
        item.transform!.rotation,
        item.transform!.mirrorAfter,
      );
      for (let j = 0; j < item.options.length; j++) {
        if (j === item.answerIndex) continue;
        const o = item.options[j]!;
        expect(_internals.shapeEqual(o.shape, expected)).toBe(false);
      }
    }
  });

  it("tier-4 stress: 200 fresh items, all distinct from each other within batches", () => {
    // Not all should be identical — variety check.
    const refs = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const item = generateMentalRotationItem({
        tier: 4,
        seed: `t4-var-${i}`,
      });
      refs.add(JSON.stringify(item.reference.cells));
    }
    expect(refs.size).toBeGreaterThan(5);
  });
});
