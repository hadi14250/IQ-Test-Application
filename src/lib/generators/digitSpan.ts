// Digit span generator.
//
// Each "trial" is a sequence of digits (length 3..9) shown one per second.
// The user types the digits back. Forward span: same order. Backward span:
// reverse order. Difficulty parameter b is computed from sequence length.
//
// We administer the trial twice at each length; if the user fails both, the
// subtest moves on. The orchestration of "two-strikes" is done at the
// service-layer level (digitSpan adapter), not inside the generator.

import seedrandom from "seedrandom";

export type DigitSpanDirection = "FORWARD" | "BACKWARD";

export interface DigitSpanTrial {
  digits: number[];
  direction: DigitSpanDirection;
  length: number;
  difficultyB: number;
  seed: string;
}

/**
 * Map sequence length to a Rasch-like difficulty on the logit scale. The
 * mapping is calibrated so that average adults (~5–6 forward, 4–5 backward)
 * have a 50% pass rate near θ ≈ 0. Backward is harder by ~0.5 logits.
 */
export function digitSpanDifficulty(
  length: number,
  direction: DigitSpanDirection,
): number {
  const base = (length - 5) * 0.45; // length 5 → b=0
  const backwardPenalty = direction === "BACKWARD" ? 0.5 : 0;
  return base + backwardPenalty;
}

export function generateDigitSpanTrial(
  length: number,
  direction: DigitSpanDirection,
  seed?: string,
): DigitSpanTrial {
  const rng = seedrandom(seed ?? Math.random().toString(36).slice(2));
  const digits: number[] = [];
  // No two-consecutive-equals (cleaner perceptual stream).
  let prev = -1;
  for (let i = 0; i < length; i++) {
    let d = Math.floor(rng() * 10);
    if (d === prev) d = (d + 1) % 10;
    digits.push(d);
    prev = d;
  }
  return {
    digits,
    direction,
    length,
    difficultyB: digitSpanDifficulty(length, direction),
    seed: seed ?? "",
  };
}

/** Grade a digit-span response. Returns true iff the response matches. */
export function gradeDigitSpan(
  trial: DigitSpanTrial,
  userDigits: number[],
): boolean {
  const expected =
    trial.direction === "FORWARD" ? trial.digits : [...trial.digits].reverse();
  if (expected.length !== userDigits.length) return false;
  for (let i = 0; i < expected.length; i++) {
    if (expected[i] !== userDigits[i]) return false;
  }
  return true;
}
