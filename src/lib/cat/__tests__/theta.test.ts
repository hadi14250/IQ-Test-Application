import { describe, expect, it } from "vitest";
import { MAX_THETA, clampTheta, estimateTheta, updateAbility } from "../theta";
import type { Response } from "../types";

const r = (b: number, u: 0 | 1): Response => ({ b, u });

describe("clampTheta", () => {
  it("clamps to ±MAX_THETA", () => {
    expect(clampTheta(10)).toBe(MAX_THETA);
    expect(clampTheta(-10)).toBe(-MAX_THETA);
    expect(clampTheta(0)).toBe(0);
  });
});

describe("estimateTheta", () => {
  it("returns 0 with no responses", () => {
    expect(estimateTheta([])).toBe(0);
  });

  it("returns +MAX_THETA when every response is correct", () => {
    expect(estimateTheta([r(0, 1), r(1, 1), r(2, 1)])).toBe(MAX_THETA);
  });

  it("returns -MAX_THETA when every response is incorrect", () => {
    expect(estimateTheta([r(0, 0), r(-1, 0), r(-2, 0)])).toBe(-MAX_THETA);
  });

  it("places θ near b for a 50/50 hit rate at difficulty b", () => {
    // Twenty items at b=1: ten correct, ten incorrect → MLE should sit ~1.
    const responses: Response[] = [];
    for (let i = 0; i < 10; i++) responses.push(r(1, 1));
    for (let i = 0; i < 10; i++) responses.push(r(1, 0));
    const theta = estimateTheta(responses);
    expect(theta).toBeGreaterThan(0.9);
    expect(theta).toBeLessThan(1.1);
  });

  it("converges higher when easy items are missed but hard items are passed", () => {
    // Mixed: gets the b=2 right, misses the b=-2 — implausible under Rasch
    // but the MLE still moves rightward because the harder hit dominates.
    const theta = estimateTheta([r(2, 1), r(-2, 0)]);
    expect(theta).toBeGreaterThan(0);
  });

  it("is invariant to response order", () => {
    const responses: Response[] = [r(0.5, 1), r(-0.5, 0), r(1.5, 1), r(-1, 0)];
    const a = estimateTheta(responses);
    const b = estimateTheta([...responses].reverse());
    expect(a).toBeCloseTo(b, 6);
  });
});

describe("updateAbility", () => {
  it("returns a large but finite SE for an unbounded MLE (all-correct)", () => {
    // All-correct → θ pinned to MAX_THETA. Items at b≈0 still carry a
    // *little* information at θ=4, so SE is finite but large (≥1 logit).
    const { theta, se } = updateAbility([r(0, 1), r(1, 1)]);
    expect(theta).toBe(MAX_THETA);
    expect(Number.isFinite(se)).toBe(true);
    expect(se).toBeGreaterThan(1);
  });

  it("returns finite SE once items bracket the ability", () => {
    const responses: Response[] = [];
    // Twelve items roughly centered on θ ≈ 0.5 with mixed outcomes.
    for (let i = 0; i < 6; i++) responses.push(r(0.5, 1));
    for (let i = 0; i < 6; i++) responses.push(r(0.5, 0));
    const { theta, se } = updateAbility(responses);
    expect(theta).toBeCloseTo(0.5, 1);
    expect(se).toBeGreaterThan(0);
    expect(Number.isFinite(se)).toBe(true);
  });
});
