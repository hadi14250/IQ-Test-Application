import { describe, expect, it } from "vitest";
import {
  NBACK_LENGTH,
  generateNBackTrial,
  scoreNBack,
} from "../nback";

describe("generateNBackTrial", () => {
  it("produces a stream of the configured length", () => {
    const t = generateNBackTrial("nb-1");
    expect(t.stimuli).toHaveLength(NBACK_LENGTH);
    expect(t.targets).toHaveLength(NBACK_LENGTH);
  });

  it("places exactly 8 targets", () => {
    const t = generateNBackTrial("nb-2");
    const count = t.targets.filter(Boolean).length;
    expect(count).toBe(8);
  });

  it("targets are valid 2-back matches", () => {
    const t = generateNBackTrial("nb-3");
    for (let i = 0; i < t.stimuli.length; i++) {
      if (t.targets[i]) {
        expect(t.stimuli[i]).toBe(t.stimuli[i - 2]);
      }
    }
  });

  it("non-targets are not 2-back matches (no accidental targets)", () => {
    for (let s = 0; s < 20; s++) {
      const t = generateNBackTrial(`nb-clean-${s}`);
      for (let i = 2; i < t.stimuli.length; i++) {
        if (!t.targets[i]) {
          expect(t.stimuli[i]).not.toBe(t.stimuli[i - 2]);
        }
      }
    }
  });
});

describe("scoreNBack", () => {
  it("perfect performance yields high d'", () => {
    const trial = generateNBackTrial("perf-1");
    const pressed = trial.targets.flatMap((t, i) => (t ? [i] : []));
    const score = scoreNBack(trial, { pressedIndices: pressed });
    expect(score.hits).toBe(8);
    expect(score.falseAlarms).toBe(0);
    expect(score.dPrime).toBeGreaterThan(2);
  });

  it("random pressing yields d' near 0", () => {
    const trial = generateNBackTrial("rand-1");
    // Press exactly half the slots — independent of targets.
    const pressed = Array.from(
      { length: Math.floor(NBACK_LENGTH / 2) },
      (_, i) => i * 2,
    );
    const score = scoreNBack(trial, { pressedIndices: pressed });
    expect(Math.abs(score.dPrime)).toBeLessThan(1.5);
  });

  it("never-press yields d' near zero (no signal detected)", () => {
    // With the Hautus +0.5 correction, never-press doesn't push d' strongly
    // negative — both hit and FA rates collapse to similar near-zero values.
    // What we *do* know is the user detected no signal, so d' must be small.
    const trial = generateNBackTrial("never-1");
    const score = scoreNBack(trial, { pressedIndices: [] });
    expect(Math.abs(score.dPrime)).toBeLessThan(0.5);
    // And critically far below a real responder's d'.
    expect(score.dPrime).toBeLessThan(2);
  });

  it("press-everything yields a d' near zero (no discrimination)", () => {
    const trial = generateNBackTrial("press-all");
    const all = trial.stimuli.map((_, i) => i);
    const score = scoreNBack(trial, { pressedIndices: all });
    expect(Math.abs(score.dPrime)).toBeLessThan(0.5);
  });
});
