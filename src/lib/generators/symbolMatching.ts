// Symbol-matching (processing speed) generator.
//
// At session start we pick a random bijection between 9 symbols and the
// digits 1..9. The user is then shown a stream of (digit, symbol) pairs and
// must judge whether each pair matches the key. Strict 90-second window.
//
// Symbols are unicode glyphs that read consistently across platforms; we
// avoid emoji because they render in colored variants on some platforms.

import seedrandom from "seedrandom";

export const SYMBOLS = [
  "△",
  "□",
  "○",
  "◇",
  "✕",
  "✱",
  "⌂",
  "⌒",
  "▲",
] as const;

export type Symbol = (typeof SYMBOLS)[number];

export interface SymbolKey {
  /** keyByDigit[i] returns the symbol assigned to digit i+1 (digits are 1..9). */
  keyByDigit: Symbol[];
}

export interface SymbolPair {
  digit: number; // 1..9
  symbol: Symbol;
  /** True if the pair matches the key. */
  isMatch: boolean;
}

export interface SymbolMatchingTrial {
  key: SymbolKey;
  pairs: SymbolPair[];
  /** Time budget in milliseconds. */
  durationMs: number;
  seed: string;
}

const PAIR_COUNT = 60; // generous; user usually answers 25-40 in 90s
const DURATION_MS = 90_000;
const MATCH_RATE = 0.5;

export function generateSymbolMatchingTrial(seed?: string): SymbolMatchingTrial {
  const usedSeed = seed ?? Math.random().toString(36).slice(2);
  const rng = seedrandom(usedSeed);

  // Random bijection: shuffle SYMBOLS and assign to digits 1..9 in order.
  const shuffled: Symbol[] = SYMBOLS.slice() as Symbol[];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffled[i]!;
    shuffled[i] = shuffled[j]!;
    shuffled[j] = tmp;
  }
  const key: SymbolKey = { keyByDigit: shuffled };

  const pairs: SymbolPair[] = [];
  for (let i = 0; i < PAIR_COUNT; i++) {
    const digit = 1 + Math.floor(rng() * 9);
    const correctSymbol = key.keyByDigit[digit - 1]!;
    const isMatch = rng() < MATCH_RATE;
    let symbol: Symbol;
    if (isMatch) {
      symbol = correctSymbol;
    } else {
      // Pick any symbol other than the correct one.
      let s = SYMBOLS[Math.floor(rng() * SYMBOLS.length)]!;
      if (s === correctSymbol) {
        s = SYMBOLS[(SYMBOLS.indexOf(s) + 1) % SYMBOLS.length]!;
      }
      symbol = s;
    }
    pairs.push({ digit, symbol, isMatch });
  }

  return { key, pairs, durationMs: DURATION_MS, seed: usedSeed };
}

export interface SymbolMatchingResponse {
  /** User's match/no-match decisions; index aligns with pairs[]. */
  decisions: Array<true | false | null>;
}

export interface SymbolMatchingScore {
  attempted: number;
  correct: number;
  incorrect: number;
  /** correct − incorrect (penalty for guessing per Q12 confirmation). */
  rawScore: number;
  /** Theta mapping: standardize raw vs population mean ~25, SD ~6. */
  theta: number;
  difficultyB: number;
}

export function scoreSymbolMatching(
  trial: SymbolMatchingTrial,
  response: SymbolMatchingResponse,
): SymbolMatchingScore {
  let attempted = 0;
  let correct = 0;
  let incorrect = 0;
  for (let i = 0; i < trial.pairs.length; i++) {
    const decision = response.decisions[i];
    if (decision === null || decision === undefined) continue;
    attempted++;
    if (decision === trial.pairs[i]!.isMatch) correct++;
    else incorrect++;
  }
  const raw = correct - incorrect;
  // Population mean ≈ 25, SD ≈ 6 — folk norms based on WAIS-IV Symbol Search.
  const theta = (raw - 25) / 6;
  return {
    attempted,
    correct,
    incorrect,
    rawScore: raw,
    theta,
    difficultyB: 0,
  };
}

export const SYMBOL_MATCHING_CONST = {
  PAIR_COUNT,
  DURATION_MS,
};
