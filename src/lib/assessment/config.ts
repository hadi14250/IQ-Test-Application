// Per-subtest configuration: ordering, time limits, item counts, CAT criteria.
//
// The fixed order balances cognitive fatigue: matrix first (heaviest g-load),
// processing speed last (visceral warm-down). See PROJECT_PLAN.md.

import { SubtestType } from "@prisma/client";

export interface SubtestConfig {
  type: SubtestType;
  /** UI label, English. Localized later via locale-aware lookup. */
  label: string;
  /** Total time budget in seconds. */
  durationSec: number;
  /** Maximum items administered. */
  maxItems: number;
  /** Minimum items before SE-based early stop. */
  minItems: number;
  /** SE threshold for early stop. */
  seThreshold: number;
  /** IQ contribution weight in the composite. */
  weight: number;
  /** Whether this subtest uses CAT or has bespoke flow (digit span / n-back / symbol matching). */
  flow: "CAT" | "BESPOKE";
}

export const SUBTEST_ORDER: SubtestType[] = [
  SubtestType.MATRIX,
  SubtestType.SPATIAL,
  SubtestType.NUMERICAL,
  SubtestType.VERBAL,
  SubtestType.WORKING_MEMORY,
  SubtestType.PROCESSING_SPEED,
];

export const SUBTEST_CONFIG: Record<SubtestType, SubtestConfig> = {
  MATRIX: {
    type: SubtestType.MATRIX,
    label: "Matrix Reasoning",
    durationSec: 25 * 60,
    maxItems: 18,
    minItems: 6,
    seThreshold: 0.4,
    weight: 0.3,
    flow: "CAT",
  },
  SPATIAL: {
    type: SubtestType.SPATIAL,
    label: "Spatial Reasoning",
    durationSec: 10 * 60,
    maxItems: 12,
    minItems: 5,
    seThreshold: 0.45,
    weight: 0.15,
    flow: "CAT",
  },
  NUMERICAL: {
    type: SubtestType.NUMERICAL,
    label: "Numerical Reasoning",
    durationSec: 12 * 60,
    maxItems: 15,
    minItems: 5,
    seThreshold: 0.4,
    weight: 0.15,
    flow: "CAT",
  },
  VERBAL: {
    type: SubtestType.VERBAL,
    label: "Verbal Reasoning",
    durationSec: 10 * 60,
    maxItems: 15,
    minItems: 5,
    seThreshold: 0.4,
    weight: 0.15,
    flow: "CAT",
  },
  WORKING_MEMORY: {
    type: SubtestType.WORKING_MEMORY,
    label: "Working Memory",
    durationSec: 8 * 60,
    maxItems: 24, // not used for CAT — handled bespoke
    minItems: 0,
    seThreshold: 0,
    weight: 0.15,
    flow: "BESPOKE",
  },
  PROCESSING_SPEED: {
    type: SubtestType.PROCESSING_SPEED,
    label: "Processing Speed",
    durationSec: 90,
    maxItems: 60, // soft — task is time-bound
    minItems: 0,
    seThreshold: 0,
    weight: 0.1,
    flow: "BESPOKE",
  },
};

export function nextSubtest(current: SubtestType | null): SubtestType | null {
  if (current === null) return SUBTEST_ORDER[0] ?? null;
  const idx = SUBTEST_ORDER.indexOf(current);
  if (idx === -1 || idx === SUBTEST_ORDER.length - 1) return null;
  return SUBTEST_ORDER[idx + 1] ?? null;
}

export function subtestIndex(type: SubtestType): number {
  return SUBTEST_ORDER.indexOf(type);
}
