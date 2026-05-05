// Shared types for the CAT (Computerized Adaptive Testing) engine.
//
// We use the 1-parameter logistic (Rasch) model. The probability that an
// examinee with ability θ answers an item with difficulty b correctly is
//
//     P(correct | θ, b) = 1 / (1 + exp(-(θ - b)))
//
// θ is updated by maximum likelihood after each response. Items are selected
// to maximize Fisher information at the current θ (with mild randomization to
// reduce item exposure). The subtest stops when SE(θ) drops below a threshold
// or the item cap is reached.

export interface Response {
  /** Difficulty of the item the examinee answered, on the logit scale. */
  b: number;
  /** 1 if correct, 0 if incorrect. Timed-out items count as incorrect. */
  u: 0 | 1;
}

export interface ItemRef<T = unknown> {
  /** Stable identifier for de-duplication across selections. */
  id: string;
  /** Difficulty on the logit scale. */
  b: number;
  /** Domain-specific payload — the engine treats this as opaque. */
  payload: T;
}

export interface SelectionOptions {
  /**
   * Random tiebreak / exposure-control epsilon. With probability `epsilon`
   * we pick uniformly from the top `kRandom` items by information rather
   * than the strict argmax. Set to 0 for deterministic selection (tests).
   */
  epsilon?: number;
  /** How many top-information items to draw from when randomizing. */
  kRandom?: number;
  /** PRNG returning [0, 1). Defaults to Math.random for non-deterministic runs. */
  rand?: () => number;
}

export interface StoppingCriteria {
  /** Stop when SE(θ) falls below this. Spec: 0.4. */
  seThreshold: number;
  /** Hard cap on items administered. */
  maxItems: number;
  /** Minimum items before SE-based stopping is allowed. */
  minItems?: number;
}

export interface StoppingDecision {
  shouldStop: boolean;
  reason: "se-threshold" | "max-items" | "no-items-left" | null;
}
