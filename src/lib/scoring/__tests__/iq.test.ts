import { describe, expect, it } from "vitest";
import { ciFromSE, iqToPercentile, thetaToIQ } from "../iq";

describe("thetaToIQ", () => {
  it("maps θ=0 to IQ=100", () => {
    expect(thetaToIQ(0)).toBe(100);
  });
  it("maps θ=1 to IQ=115 (one SD)", () => {
    expect(thetaToIQ(1)).toBe(115);
  });
  it("maps θ=-2 to IQ=70", () => {
    expect(thetaToIQ(-2)).toBe(70);
  });
});

describe("ciFromSE", () => {
  it("widens the interval as SE grows", () => {
    const tight = ciFromSE(1, 0.2);
    const wide = ciFromSE(1, 0.5);
    expect(wide.high - wide.low).toBeGreaterThan(tight.high - tight.low);
  });
  it("centers the interval on the IQ", () => {
    const ci = ciFromSE(0.5, 0.3);
    expect(ci.iq).toBeCloseTo((ci.low + ci.high) / 2, 6);
  });
});

describe("iqToPercentile", () => {
  it("returns ~50 at IQ 100", () => {
    expect(iqToPercentile(100)).toBeCloseTo(50, 0);
  });
  it("returns ~84 at IQ 115", () => {
    expect(iqToPercentile(115)).toBeCloseTo(84, 0);
  });
  it("returns ~98 at IQ 130", () => {
    expect(iqToPercentile(130)).toBeCloseTo(97.7, 0);
  });
});
