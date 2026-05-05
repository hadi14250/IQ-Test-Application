// Maximum-likelihood estimation of ability θ under the Rasch model.
//
// The log-likelihood for n responses is
//
//     ℓ(θ) = Σ uᵢ·(θ − bᵢ) − log(1 + exp(θ − bᵢ))
//
// Score (first derivative):    ℓ'(θ) = Σ (uᵢ − Pᵢ)
// Information (−ℓ''):           I(θ)  = Σ Pᵢ(1 − Pᵢ)
//
// Newton-Raphson update:        θ ← θ + ℓ'(θ) / I(θ)
//
// Edge cases:
//   • All-correct or all-incorrect responses give an unbounded MLE.
//     We clamp to ±MAX_THETA and let SE reflect the low precision.
//   • If I(θ) ≈ 0 we step using a small fallback to avoid division blow-up.

import { itemInformation, pCorrect } from "./irt";
import type { Response } from "./types";

export const MAX_THETA = 4; // ±4 logits ≈ ±60 IQ on a 15-point SD scale
const NEWTON_TOL = 1e-4;
const NEWTON_MAX_ITER = 50;
const INFO_FLOOR = 1e-6;

/** Clamp θ to a sane range to keep downstream math finite. */
export function clampTheta(theta: number): number {
  if (theta > MAX_THETA) return MAX_THETA;
  if (theta < -MAX_THETA) return -MAX_THETA;
  return theta;
}

/**
 * MLE θ given a list of responses. Returns the population mean (0) when there
 * are no responses. Newton-Raphson with light damping; converges in <10 iters
 * for any realistic input.
 */
export function estimateTheta(responses: readonly Response[]): number {
  if (responses.length === 0) return 0;

  const allCorrect = responses.every((r) => r.u === 1);
  const allWrong = responses.every((r) => r.u === 0);
  if (allCorrect) return MAX_THETA;
  if (allWrong) return -MAX_THETA;

  let theta = 0;
  for (let iter = 0; iter < NEWTON_MAX_ITER; iter++) {
    let score = 0;
    let info = 0;
    for (const r of responses) {
      const p = pCorrect(theta, r.b);
      score += r.u - p;
      info += itemInformation(theta, r.b);
    }
    const denom = info < INFO_FLOOR ? INFO_FLOOR : info;
    const step = score / denom;
    theta = clampTheta(theta + step);
    if (Math.abs(step) < NEWTON_TOL) break;
  }
  return theta;
}

/**
 * Combined θ + SE update for convenience at API call sites.
 */
export function updateAbility(
  responses: readonly Response[],
): { theta: number; se: number } {
  const theta = estimateTheta(responses);
  let info = 0;
  for (const r of responses) info += itemInformation(theta, r.b);
  const se = info > 0 ? 1 / Math.sqrt(info) : Number.POSITIVE_INFINITY;
  return { theta, se };
}
