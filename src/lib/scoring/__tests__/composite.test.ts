import { describe, expect, it, vi } from "vitest";
import { SubtestType } from "@prisma/client";
import {
  computeComposite,
  computeCompositeLinear,
} from "../composite";

// The async computeComposite path consults the DB for norm tables. In unit
// tests we mock norm.ts to force the linear fallback so the math is stable
// and DB-free.
vi.mock("../norm", () => ({
  hasNormTable: async () => false,
  thetaToIqViaNorm: async (theta: number) => 100 + 15 * theta,
}));

describe("computeCompositeLinear (pure sync)", () => {
  it("returns sentinel when no subtests have data", () => {
    const r = computeCompositeLinear([]);
    expect(r.contributing).toBe(0);
    expect(r.complete).toBe(false);
    expect(r.usedNormTable).toBe(false);
  });

  it("computes a weighted average across all subtests", () => {
    const r = computeCompositeLinear([
      { type: SubtestType.MATRIX, theta: 1, thetaSE: 0.3 },
      { type: SubtestType.SPATIAL, theta: 0, thetaSE: 0.4 },
      { type: SubtestType.NUMERICAL, theta: 0, thetaSE: 0.4 },
      { type: SubtestType.VERBAL, theta: 0, thetaSE: 0.4 },
      { type: SubtestType.WORKING_MEMORY, theta: 0, thetaSE: 0.4 },
      { type: SubtestType.PROCESSING_SPEED, theta: 0, thetaSE: 0.4 },
    ]);
    expect(r.complete).toBe(true);
    expect(r.iq).toBeCloseTo(100 + 15 * 0.3, 1);
  });

  it("renormalizes weights when subtests are missing", () => {
    const r = computeCompositeLinear([
      { type: SubtestType.MATRIX, theta: 1, thetaSE: 0.3 },
      { type: SubtestType.NUMERICAL, theta: -1, thetaSE: 0.3 },
    ]);
    expect(r.iq).toBeCloseTo(100 + 15 / 3, 1);
    expect(r.contributing).toBe(2);
    expect(r.complete).toBe(false);
  });

  it("composite SE shrinks as more equal subtests contribute", () => {
    const one = computeCompositeLinear([
      { type: SubtestType.MATRIX, theta: 0.5, thetaSE: 0.4 },
    ]);
    const two = computeCompositeLinear([
      { type: SubtestType.MATRIX, theta: 0.5, thetaSE: 0.4 },
      { type: SubtestType.NUMERICAL, theta: 0.5, thetaSE: 0.4 },
    ]);
    expect(two.iqHigh - two.iqLow).toBeLessThan(one.iqHigh - one.iqLow);
  });
});

describe("computeComposite (async; norm table mocked off)", () => {
  it("matches the linear variant when no norm table is present", async () => {
    const inputs = [
      { type: SubtestType.MATRIX, theta: 1, thetaSE: 0.3 },
      { type: SubtestType.NUMERICAL, theta: -1, thetaSE: 0.3 },
    ];
    const linear = computeCompositeLinear(inputs);
    const async_ = await computeComposite(inputs);
    expect(async_.iq).toBeCloseTo(linear.iq, 4);
    expect(async_.iqLow).toBeCloseTo(linear.iqLow, 4);
    expect(async_.iqHigh).toBeCloseTo(linear.iqHigh, 4);
    expect(async_.usedNormTable).toBe(false);
  });
});
