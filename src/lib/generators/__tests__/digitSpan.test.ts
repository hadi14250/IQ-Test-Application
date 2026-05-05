import { describe, expect, it } from "vitest";
import {
  digitSpanDifficulty,
  generateDigitSpanTrial,
  gradeDigitSpan,
} from "../digitSpan";

describe("generateDigitSpanTrial", () => {
  it("produces digits of the requested length", () => {
    const t = generateDigitSpanTrial(6, "FORWARD", "ds-1");
    expect(t.digits).toHaveLength(6);
    expect(t.length).toBe(6);
  });

  it("never repeats a digit consecutively", () => {
    for (let i = 0; i < 50; i++) {
      const t = generateDigitSpanTrial(9, "FORWARD", `ds-${i}`);
      for (let j = 1; j < t.digits.length; j++) {
        expect(t.digits[j]).not.toBe(t.digits[j - 1]);
      }
    }
  });

  it("is reproducible from a seed", () => {
    const a = generateDigitSpanTrial(7, "BACKWARD", "fixed");
    const b = generateDigitSpanTrial(7, "BACKWARD", "fixed");
    expect(a.digits).toEqual(b.digits);
  });
});

describe("digitSpanDifficulty", () => {
  it("is monotonically increasing in length", () => {
    const lengths = [3, 4, 5, 6, 7, 8, 9];
    let prev = -Infinity;
    for (const l of lengths) {
      const b = digitSpanDifficulty(l, "FORWARD");
      expect(b).toBeGreaterThan(prev);
      prev = b;
    }
  });

  it("is harder backward than forward at the same length", () => {
    expect(digitSpanDifficulty(6, "BACKWARD")).toBeGreaterThan(
      digitSpanDifficulty(6, "FORWARD"),
    );
  });
});

describe("gradeDigitSpan", () => {
  it("accepts a correct forward response", () => {
    const trial = generateDigitSpanTrial(5, "FORWARD", "g1");
    expect(gradeDigitSpan(trial, trial.digits)).toBe(true);
  });

  it("rejects a wrong-order forward response", () => {
    const trial = generateDigitSpanTrial(5, "FORWARD", "g2");
    expect(gradeDigitSpan(trial, [...trial.digits].reverse())).toBe(false);
  });

  it("requires reverse order for backward span", () => {
    const trial = generateDigitSpanTrial(5, "BACKWARD", "g3");
    expect(gradeDigitSpan(trial, [...trial.digits].reverse())).toBe(true);
    expect(gradeDigitSpan(trial, trial.digits)).toBe(false);
  });

  it("rejects responses of the wrong length", () => {
    const trial = generateDigitSpanTrial(5, "FORWARD", "g4");
    expect(gradeDigitSpan(trial, trial.digits.slice(0, 4))).toBe(false);
  });
});
