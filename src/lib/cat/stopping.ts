// Stopping rule for the CAT engine.
//
// Stop when either:
//   • SE(θ) drops below `seThreshold` (default 0.4), provided we've
//     administered at least `minItems` items; or
//   • we've administered `maxItems` items; or
//   • the pool is exhausted (caller signals via itemsRemaining = 0).

import type { StoppingCriteria, StoppingDecision } from "./types";

export function shouldStop({
  se,
  itemsAdministered,
  itemsRemaining,
  criteria,
}: {
  se: number;
  itemsAdministered: number;
  itemsRemaining: number;
  criteria: StoppingCriteria;
}): StoppingDecision {
  const minItems = criteria.minItems ?? 0;

  if (itemsAdministered >= criteria.maxItems) {
    return { shouldStop: true, reason: "max-items" };
  }

  if (itemsRemaining <= 0) {
    return { shouldStop: true, reason: "no-items-left" };
  }

  if (itemsAdministered >= minItems && se <= criteria.seThreshold) {
    return { shouldStop: true, reason: "se-threshold" };
  }

  return { shouldStop: false, reason: null };
}
