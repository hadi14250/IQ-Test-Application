// 2-back generator.
//
// A short stream of 24 letters at a 3s stimulus-onset-asynchrony. The user
// presses a "match" button whenever the current letter matches the one shown
// 2 positions earlier. Target rate ~1/3 (8 of 24 are matches), distractor
// rate ~2/3.
//
// Scoring: d' = z(hit_rate) - z(false_alarm_rate). We bound rates away from
// 0 and 1 to avoid infinite z-scores (Hautus correction).

import seedrandom from "seedrandom";

export const NBACK_LENGTH = 24;
// 2.5s SOA → 24 stimuli ≈ 60s. Tighter than 3s, still well above the 1.5s
// floor where d' starts to degrade for healthy adults. See PROJECT_PLAN §G.
export const NBACK_SOA_MS = 2500;
export const NBACK_LEVEL = 2;
const TARGET_COUNT = 8;
const ALPHABET = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;

export interface NBackTrial {
  stimuli: string[];
  targets: boolean[]; // length NBACK_LENGTH; true → matches stimulus 2 positions earlier
  seed: string;
}

export function generateNBackTrial(seed?: string): NBackTrial {
  const usedSeed = seed ?? Math.random().toString(36).slice(2);
  const rng = seedrandom(usedSeed);
  const stimuli: string[] = [];
  const targets: boolean[] = new Array(NBACK_LENGTH).fill(false);

  // Decide which positions (>=2) will be targets.
  const positions = Array.from(
    { length: NBACK_LENGTH - NBACK_LEVEL },
    (_, i) => i + NBACK_LEVEL,
  );
  // Shuffle positions and take TARGET_COUNT.
  for (let i = positions.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = positions[i]!;
    positions[i] = positions[j]!;
    positions[j] = tmp;
  }
  const targetPositions = new Set(positions.slice(0, TARGET_COUNT));

  for (let i = 0; i < NBACK_LENGTH; i++) {
    if (i < NBACK_LEVEL) {
      stimuli.push(ALPHABET[Math.floor(rng() * ALPHABET.length)]!);
      continue;
    }
    if (targetPositions.has(i)) {
      stimuli.push(stimuli[i - NBACK_LEVEL]!);
      targets[i] = true;
    } else {
      // Pick any letter except the n-back match, to avoid accidental targets.
      const forbidden = stimuli[i - NBACK_LEVEL]!;
      let pick = ALPHABET[Math.floor(rng() * ALPHABET.length)]!;
      if (pick === forbidden) {
        pick = ALPHABET[(ALPHABET.indexOf(pick) + 1) % ALPHABET.length]!;
      }
      stimuli.push(pick);
    }
  }

  return { stimuli, targets, seed: usedSeed };
}

export interface NBackResponse {
  /** Indices the user marked as matches. */
  pressedIndices: number[];
}

export interface NBackScore {
  hits: number;
  misses: number;
  falseAlarms: number;
  correctRejections: number;
  hitRate: number;
  falseAlarmRate: number;
  /** Sensitivity index d'. */
  dPrime: number;
  /** Difficulty parameter b mapping for the IRT pipeline. */
  difficultyB: number;
  /** Ability-equivalent θ derived from d'. */
  theta: number;
}

/** Inverse standard normal CDF (probit) — Beasley-Springer-Moro approximation. */
function probit(p: number): number {
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let q: number;
  let r: number;
  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q +
        c[5]!) /
      ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1)
    );
  }
  if (p <= pHigh) {
    q = p - 0.5;
    r = q * q;
    return (
      ((((((a[0]! * r + a[1]!) * r + a[2]!) * r + a[3]!) * r + a[4]!) * r +
        a[5]!) *
        q) /
      (((((b[0]! * r + b[1]!) * r + b[2]!) * r + b[3]!) * r + b[4]!) * r + 1)
    );
  }
  q = Math.sqrt(-2 * Math.log(1 - p));
  return (
    -(
      ((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q +
      c[5]!
    ) / ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1)
  );
}

export function scoreNBack(
  trial: NBackTrial,
  response: NBackResponse,
): NBackScore {
  const pressed = new Set(response.pressedIndices);
  let hits = 0;
  let misses = 0;
  let falseAlarms = 0;
  let correctRejections = 0;
  for (let i = 0; i < trial.targets.length; i++) {
    if (trial.targets[i]) {
      if (pressed.has(i)) hits++;
      else misses++;
    } else {
      // First two stimuli can't be targets, exclude them from FA tally.
      if (i < NBACK_LEVEL) continue;
      if (pressed.has(i)) falseAlarms++;
      else correctRejections++;
    }
  }
  const targets = hits + misses;
  const nontargets = falseAlarms + correctRejections;

  // Hautus correction: add 0.5 to each cell.
  const hitRate = (hits + 0.5) / (targets + 1);
  const falseAlarmRate = (falseAlarms + 0.5) / (nontargets + 1);
  const dPrime = probit(hitRate) - probit(falseAlarmRate);

  // Map d' (typical range -1..4) to a θ-like scale: θ = (d' - 1.5) / 1.0.
  // Normative d' for healthy adults on 2-back is roughly 1.5; this centers
  // an average performance at θ = 0.
  const theta = dPrime - 1.5;

  return {
    hits,
    misses,
    falseAlarms,
    correctRejections,
    hitRate,
    falseAlarmRate,
    dPrime,
    difficultyB: 0, // 2-back is a single-difficulty task
    theta,
  };
}
