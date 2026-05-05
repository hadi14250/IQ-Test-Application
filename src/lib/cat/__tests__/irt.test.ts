import { describe, expect, it } from "vitest";
import { itemInformation, pCorrect, sigmoid, standardError } from "../irt";

describe("sigmoid", () => {
  it("is 0.5 at zero", () => {
    expect(sigmoid(0)).toBeCloseTo(0.5, 12);
  });

  it("is monotone increasing", () => {
    expect(sigmoid(-2) < sigmoid(0)).toBe(true);
    expect(sigmoid(0) < sigmoid(2)).toBe(true);
  });

  it("does not overflow at large negative arguments", () => {
    expect(sigmoid(-1000)).toBe(0);
    expect(Number.isFinite(sigmoid(-1000))).toBe(true);
  });

  it("does not overflow at large positive arguments", () => {
    expect(sigmoid(1000)).toBe(1);
    expect(Number.isFinite(sigmoid(1000))).toBe(true);
  });
});

describe("pCorrect (Rasch)", () => {
  it("is 0.5 when ability matches difficulty", () => {
    expect(pCorrect(1.5, 1.5)).toBeCloseTo(0.5, 12);
  });

  it("is higher when θ > b", () => {
    expect(pCorrect(2, 0)).toBeGreaterThan(0.85);
  });

  it("is lower when θ < b", () => {
    expect(pCorrect(0, 2)).toBeLessThan(0.15);
  });
});

describe("itemInformation", () => {
  it("peaks at θ = b with value 0.25", () => {
    expect(itemInformation(1, 1)).toBeCloseTo(0.25, 12);
  });

  it("is symmetric about θ = b", () => {
    const lo = itemInformation(0, 1);
    const hi = itemInformation(2, 1);
    expect(lo).toBeCloseTo(hi, 12);
  });

  it("is non-negative", () => {
    for (const theta of [-3, -1, 0, 1, 3]) {
      for (const b of [-3, 0, 3]) {
        expect(itemInformation(theta, b)).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe("standardError", () => {
  it("is Infinity with no items", () => {
    expect(standardError(0, [])).toBe(Number.POSITIVE_INFINITY);
  });

  it("decreases as more items are added at the right difficulty", () => {
    const seFew = standardError(0, [0, 0, 0]);
    const seMany = standardError(0, [0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(seMany).toBeLessThan(seFew);
  });

  it("is minimized when items are matched to ability", () => {
    const seMatched = standardError(1, [1, 1, 1, 1]);
    const seMismatched = standardError(1, [-3, -3, 3, 3]);
    expect(seMatched).toBeLessThan(seMismatched);
  });
});
