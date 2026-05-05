import { describe, expect, it } from "vitest";
import {
  SYMBOL_MATCHING_CONST,
  SYMBOLS,
  generateSymbolMatchingTrial,
  scoreSymbolMatching,
} from "../symbolMatching";

describe("generateSymbolMatchingTrial", () => {
  it("produces a 9-digit key with all distinct symbols", () => {
    const t = generateSymbolMatchingTrial("sm-1");
    expect(t.key.keyByDigit).toHaveLength(9);
    expect(new Set(t.key.keyByDigit).size).toBe(9);
    for (const s of t.key.keyByDigit) {
      expect(SYMBOLS).toContain(s);
    }
  });

  it("produces the configured number of pairs", () => {
    const t = generateSymbolMatchingTrial("sm-2");
    expect(t.pairs).toHaveLength(SYMBOL_MATCHING_CONST.PAIR_COUNT);
  });

  it("isMatch flag is consistent with key + symbol", () => {
    const t = generateSymbolMatchingTrial("sm-3");
    for (const p of t.pairs) {
      const expected = t.key.keyByDigit[p.digit - 1] === p.symbol;
      expect(p.isMatch).toBe(expected);
    }
  });

  it("approximately balances match / no-match rate", () => {
    const t = generateSymbolMatchingTrial("sm-4");
    const matches = t.pairs.filter((p) => p.isMatch).length;
    expect(matches).toBeGreaterThan(15);
    expect(matches).toBeLessThan(45);
  });

  it("is reproducible from a seed", () => {
    const a = generateSymbolMatchingTrial("fixed");
    const b = generateSymbolMatchingTrial("fixed");
    expect(a.key.keyByDigit).toEqual(b.key.keyByDigit);
    expect(a.pairs).toEqual(b.pairs);
  });
});

describe("scoreSymbolMatching", () => {
  it("perfect attempts → raw = correct count", () => {
    const t = generateSymbolMatchingTrial("perf");
    const decisions = t.pairs.map((p) => p.isMatch);
    const s = scoreSymbolMatching(t, { decisions });
    expect(s.correct).toBe(t.pairs.length);
    expect(s.incorrect).toBe(0);
    expect(s.rawScore).toBe(t.pairs.length);
  });

  it("all-wrong attempts → raw is strongly negative", () => {
    const t = generateSymbolMatchingTrial("wrong");
    const decisions = t.pairs.map((p) => !p.isMatch);
    const s = scoreSymbolMatching(t, { decisions });
    expect(s.rawScore).toBe(-t.pairs.length);
  });

  it("nulls do not count as attempts", () => {
    const t = generateSymbolMatchingTrial("nulls");
    const decisions = t.pairs.map(() => null);
    const s = scoreSymbolMatching(t, { decisions });
    expect(s.attempted).toBe(0);
    expect(s.rawScore).toBe(0);
  });
});
