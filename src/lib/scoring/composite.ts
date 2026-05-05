// Composite IQ from per-subtest θ/SE.
//
// Weighted average of θ across subtests, with weights from SUBTEST_CONFIG.
// SE of the composite is the SE of a weighted sum of independent estimators:
//
//     SE(θ_composite) = sqrt( Σ wᵢ² · SEᵢ² )
//
// Subtests with no completed result are skipped and the remaining weights
// are renormalized so partial assessments still yield a defensible score
// (the results page surfaces "incomplete" status when applicable).
//
// IQ standardization: when a NormTable row exists for the (sub)domain we
// use it; otherwise we fall back to the linear IQ = 100 + 15·θ transform
// documented on /methodology. The result tracks `usedNormTable` so the UI
// can disclose which mode was used.

import { SubtestType } from "@prisma/client";
import { SUBTEST_CONFIG } from "@/lib/assessment/config";
import { ciFromSE, iqToPercentile, thetaToIQ } from "./iq";
import { hasNormTable, thetaToIqViaNorm } from "./norm";

export interface SubtestScoreInput {
  type: SubtestType;
  theta: number | null;
  thetaSE: number | null;
}

export interface CompositeScore {
  /** Per-subtest standardized IQ (mean 100, SD 15), null if missing. */
  perSubtest: Record<SubtestType, { iq: number | null; weight: number }>;
  iq: number;
  iqLow: number;
  iqHigh: number;
  percentile: number;
  /** Number of subtests that contributed. */
  contributing: number;
  /** True if every subtest in SUBTEST_CONFIG contributed. */
  complete: boolean;
  /** True when the composite IQ central value used the synthetic norm table. */
  usedNormTable: boolean;
}

const ALL_SUBTESTS: SubtestType[] = [
  SubtestType.MATRIX,
  SubtestType.SPATIAL,
  SubtestType.NUMERICAL,
  SubtestType.VERBAL,
  SubtestType.WORKING_MEMORY,
  SubtestType.PROCESSING_SPEED,
];

const DEFAULT_SE = 0.5;

export async function computeComposite(
  inputs: readonly SubtestScoreInput[],
): Promise<CompositeScore> {
  const byType = new Map(inputs.map((i) => [i.type, i]));

  const perSubtest = {} as Record<SubtestType, { iq: number | null; weight: number }>;
  let weightSum = 0;
  for (const t of ALL_SUBTESTS) {
    const rec = byType.get(t);
    const cfg = SUBTEST_CONFIG[t];
    if (rec && rec.theta !== null) {
      const iq = await thetaToIqViaNorm(rec.theta, t);
      perSubtest[t] = { iq, weight: cfg.weight };
      weightSum += cfg.weight;
    } else {
      perSubtest[t] = { iq: null, weight: cfg.weight };
    }
  }

  if (weightSum === 0) {
    return {
      perSubtest,
      iq: 0,
      iqLow: 0,
      iqHigh: 0,
      percentile: 0,
      contributing: 0,
      complete: false,
      usedNormTable: false,
    };
  }

  let weightedTheta = 0;
  let varianceAccum = 0;
  let contributing = 0;
  for (const t of ALL_SUBTESTS) {
    const rec = byType.get(t);
    if (!rec || rec.theta === null) continue;
    const w = SUBTEST_CONFIG[t].weight / weightSum;
    weightedTheta += w * rec.theta;
    const se = rec.thetaSE ?? DEFAULT_SE;
    const seVal = Number.isFinite(se) ? se : 1;
    varianceAccum += w * w * seVal * seVal;
    contributing += 1;
  }

  const compositeSE = Math.sqrt(varianceAccum);
  const compositeIQ = await thetaToIqViaNorm(weightedTheta, "COMPOSITE");
  const usedNormTable = await hasNormTable("COMPOSITE");

  // CI half-width is on the θ scale × IQ SD, independent of the central-
  // tendency mapping (the SE captures uncertainty, not the score's location).
  const ciLinear = ciFromSE(weightedTheta, compositeSE);
  const halfLow = ciLinear.iq - ciLinear.low;
  const halfHigh = ciLinear.high - ciLinear.iq;

  return {
    perSubtest,
    iq: compositeIQ,
    iqLow: compositeIQ - halfLow,
    iqHigh: compositeIQ + halfHigh,
    percentile: iqToPercentile(compositeIQ),
    contributing,
    complete: contributing === ALL_SUBTESTS.length,
    usedNormTable,
  };
}

/** Pure-synchronous variant for unit tests / DB-less call sites. */
export function computeCompositeLinear(
  inputs: readonly SubtestScoreInput[],
): CompositeScore {
  const byType = new Map(inputs.map((i) => [i.type, i]));
  const perSubtest = {} as Record<SubtestType, { iq: number | null; weight: number }>;
  let weightSum = 0;
  for (const t of ALL_SUBTESTS) {
    const rec = byType.get(t);
    const cfg = SUBTEST_CONFIG[t];
    if (rec && rec.theta !== null) {
      perSubtest[t] = { iq: thetaToIQ(rec.theta), weight: cfg.weight };
      weightSum += cfg.weight;
    } else {
      perSubtest[t] = { iq: null, weight: cfg.weight };
    }
  }
  if (weightSum === 0) {
    return {
      perSubtest,
      iq: 0,
      iqLow: 0,
      iqHigh: 0,
      percentile: 0,
      contributing: 0,
      complete: false,
      usedNormTable: false,
    };
  }
  let weightedTheta = 0;
  let varianceAccum = 0;
  let contributing = 0;
  for (const t of ALL_SUBTESTS) {
    const rec = byType.get(t);
    if (!rec || rec.theta === null) continue;
    const w = SUBTEST_CONFIG[t].weight / weightSum;
    weightedTheta += w * rec.theta;
    const se = rec.thetaSE ?? DEFAULT_SE;
    const seVal = Number.isFinite(se) ? se : 1;
    varianceAccum += w * w * seVal * seVal;
    contributing += 1;
  }
  const compositeSE = Math.sqrt(varianceAccum);
  const ci = ciFromSE(weightedTheta, compositeSE);
  return {
    perSubtest,
    iq: ci.iq,
    iqLow: ci.low,
    iqHigh: ci.high,
    percentile: iqToPercentile(ci.iq),
    contributing,
    complete: contributing === ALL_SUBTESTS.length,
    usedNormTable: false,
  };
}
