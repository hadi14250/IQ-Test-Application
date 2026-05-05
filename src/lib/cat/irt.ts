// Rasch (1PL) IRT primitives.
//
// All functions here are total, pure, and finite-safe — no NaN, no Infinity
// for any real-valued inputs in the supported range. Difficulty b and ability
// θ are bounded to [-6, 6] logits in the wider engine; tighter math wouldn't
// add value but would create numerical edge cases.

/**
 * Logistic sigmoid that does not overflow for large negative arguments.
 * Standard implementation: branch on the sign of x.
 */
export function sigmoid(x: number): number {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

/** P(correct | θ, b) under the Rasch model. */
export function pCorrect(theta: number, b: number): number {
  return sigmoid(theta - b);
}

/**
 * Fisher information for a single item at ability θ under Rasch:
 *   I(θ, b) = P(1 - P)
 * Maximal at θ = b, where I = 0.25.
 */
export function itemInformation(theta: number, b: number): number {
  const p = pCorrect(theta, b);
  return p * (1 - p);
}

/**
 * Standard error of θ given a set of administered items, as the inverse
 * square root of the test information function. Returns Infinity if the
 * test provides no information (e.g., before any items).
 */
export function standardError(theta: number, bs: readonly number[]): number {
  if (bs.length === 0) return Number.POSITIVE_INFINITY;
  let info = 0;
  for (const b of bs) info += itemInformation(theta, b);
  if (info <= 0) return Number.POSITIVE_INFINITY;
  return 1 / Math.sqrt(info);
}
