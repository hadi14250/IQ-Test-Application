// Number-series generator.
//
// Generates a sequence of 6 visible terms and asks for the 7th. The series is
// produced by one of several rule families:
//
//   1. Arithmetic:           a_{n+1} = a_n + d
//   2. Geometric:            a_{n+1} = a_n × r
//   3. Polynomial offset:    a_n = a·n² + b·n + c
//   4. Alternating two-step: even index uses rule A, odd uses rule B
//   5. Fibonacci-like:       a_{n+1} = a_n + a_{n-1}  (with general seeds)
//
// Difficulty maps to rule complexity:
//   tier 1 → arithmetic only
//   tier 2 → arithmetic + geometric
//   tier 3 → polynomial or fibonacci-like
//   tier 4 → alternating two-step
//
// All sequences keep terms within ±9999 to avoid huge numbers crowding the UI.

import seedrandom from "seedrandom";

export type NumericalTier = 1 | 2 | 3 | 4;
type Rng = () => number;

export interface NumericalItem {
  /** Six visible terms; user provides the 7th. */
  visible: number[];
  /** The correct 7th term. */
  answer: number;
  /** Six options including the answer; one is correct. */
  options: number[];
  answerIndex: number;
  difficultyB: number;
  tier: NumericalTier;
  ruleLabel: string; // for debugging / future analytics
  seed: string;
}

const MAX_ABS = 9999;
const TERM_COUNT = 7; // 6 visible + 1 hidden answer

function tierToB(tier: NumericalTier): number {
  return [-1.4, -0.4, 0.6, 1.6][tier - 1]!;
}

function pickInt(rng: Rng, lo: number, hi: number): number {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

function inRange(arr: number[]): boolean {
  return arr.every((x) => Math.abs(x) <= MAX_ABS && Number.isInteger(x));
}

// ─── Rule families ──────────────────────────────────────────────────────────

function arithmetic(rng: Rng): { terms: number[]; label: string } | null {
  const a0 = pickInt(rng, -10, 20);
  const d = pickInt(rng, 2, 9) * (rng() < 0.2 ? -1 : 1);
  const terms: number[] = [];
  for (let i = 0; i < TERM_COUNT; i++) terms.push(a0 + d * i);
  return inRange(terms) ? { terms, label: `arith d=${d}` } : null;
}

function geometric(rng: Rng): { terms: number[]; label: string } | null {
  const a0 = pickInt(rng, 1, 5);
  const r = pickInt(rng, 2, 4);
  const terms: number[] = [];
  let v = a0;
  for (let i = 0; i < TERM_COUNT; i++) {
    terms.push(v);
    v = v * r;
  }
  return inRange(terms) ? { terms, label: `geo r=${r}` } : null;
}

function polynomial(rng: Rng): { terms: number[]; label: string } | null {
  // a_n = a·n² + b·n + c with small coefficients. n starts at 1.
  const a = pickInt(rng, 1, 3);
  const b = pickInt(rng, -3, 5);
  const c = pickInt(rng, -3, 5);
  const terms: number[] = [];
  for (let n = 1; n <= TERM_COUNT; n++) terms.push(a * n * n + b * n + c);
  return inRange(terms) ? { terms, label: `poly ${a}n²+${b}n+${c}` } : null;
}

function fibonacci(rng: Rng): { terms: number[]; label: string } | null {
  const a = pickInt(rng, 1, 4);
  const b = pickInt(rng, 1, 5);
  const terms = [a, b];
  for (let i = 2; i < TERM_COUNT; i++) {
    terms.push(terms[i - 1]! + terms[i - 2]!);
  }
  return inRange(terms) ? { terms, label: `fib ${a},${b}` } : null;
}

function alternating(rng: Rng): { terms: number[]; label: string } | null {
  // Two interleaved arithmetic progressions.
  const a0 = pickInt(rng, 1, 15);
  const da = pickInt(rng, 2, 7);
  const b0 = pickInt(rng, -5, 12);
  const db = pickInt(rng, 2, 7) * (rng() < 0.4 ? -1 : 1);
  const terms: number[] = [];
  for (let i = 0; i < TERM_COUNT; i++) {
    if (i % 2 === 0) {
      terms.push(a0 + da * (i / 2));
    } else {
      terms.push(b0 + db * Math.floor(i / 2));
    }
  }
  return inRange(terms)
    ? { terms, label: `alt da=${da} db=${db}` }
    : null;
}

const RULES_BY_TIER: Record<
  NumericalTier,
  Array<(rng: Rng) => { terms: number[]; label: string } | null>
> = {
  1: [arithmetic],
  2: [arithmetic, geometric],
  3: [polynomial, fibonacci],
  4: [alternating],
};

// ─── Distractor generation ──────────────────────────────────────────────────

function makeDistractors(rng: Rng, answer: number, terms: number[]): number[] {
  // Strategies: off-by-one continuation, swap last two terms' delta, ±1, ±10%.
  const candidates = new Set<number>();
  candidates.add(answer + 1);
  candidates.add(answer - 1);
  candidates.add(answer + (terms[terms.length - 1]! - terms[terms.length - 2]!));
  candidates.add(answer * 2);
  candidates.add(Math.round(answer / 2));
  candidates.add(answer + pickInt(rng, 2, 12));
  candidates.add(answer - pickInt(rng, 2, 12));
  candidates.delete(answer);

  const arr = [...candidates].filter(
    (x) => Number.isInteger(x) && Math.abs(x) <= MAX_ABS,
  );
  // Shuffle and return up to 5 unique distractors.
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr.slice(0, 5);
}

// ─── Public ─────────────────────────────────────────────────────────────────

export interface NumericalGeneratorOptions {
  tier: NumericalTier;
  seed?: string;
}

export function generateNumericalItem(
  options: NumericalGeneratorOptions,
  maxAttempts = 16,
): NumericalItem {
  const baseSeed = options.seed ?? Math.random().toString(36).slice(2);
  const rules = RULES_BY_TIER[options.tier];

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const seed = `${baseSeed}:${attempt}`;
    const rng = seedrandom(seed);
    const factory = rules[Math.floor(rng() * rules.length)]!;
    const produced = factory(rng);
    if (!produced) continue;
    const { terms, label } = produced;
    const answer = terms[TERM_COUNT - 1]!;
    const visible = terms.slice(0, TERM_COUNT - 1);
    const distractors = makeDistractors(rng, answer, terms);
    if (distractors.length < 5) continue;

    const opts = [answer, ...distractors.slice(0, 5)];
    for (let i = opts.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = opts[i]!;
      opts[i] = opts[j]!;
      opts[j] = tmp;
    }
    const answerIndex = opts.indexOf(answer);

    return {
      visible,
      answer,
      options: opts,
      answerIndex,
      difficultyB: tierToB(options.tier),
      tier: options.tier,
      ruleLabel: label,
      seed,
    };
  }
  throw new Error("generateNumericalItem: no valid item produced");
}
