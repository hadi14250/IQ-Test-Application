// Item snapshot — the audit-grade record of exactly what the user saw.
//
// Persisted as ItemResponse.itemSnapshot. The shape is discriminated by
// `kind` so each subtest stores domain-appropriate content while the
// scoring/serving code can still treat them uniformly where it must.

import { z } from "zod";

// Matrix snapshot: stores the full grid + options as rendered SVG strings,
// plus the generator seed and tier so the item can be reproduced byte-
// identically. The `correctIndex` is server-only — never serialized to the
// client when the item is served. We strip it before send.
export const MatrixExplanationSchema = z.object({
  shape: z.string(),
  count: z.string(),
  fill: z.string(),
  rotation: z.string(),
});

export const MatrixSnapshotSchema = z.object({
  kind: z.literal("MATRIX"),
  seed: z.string(),
  tier: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  difficultyB: z.number(),
  gridSvg: z.string(),
  optionSvgs: z.array(z.string()).length(8),
  correctIndex: z.number().int().min(0).max(7),
  locale: z.string(),
  /** Per-attribute rule explanation. Server-side only; leaked only in dev. */
  explanation: MatrixExplanationSchema.optional(),
});

export type MatrixSnapshot = z.infer<typeof MatrixSnapshotSchema>;

// Numerical snapshot: visible terms + 6 options (text). correctIndex stripped before serving.
export const NumericalSnapshotSchema = z.object({
  kind: z.literal("NUMERICAL"),
  seed: z.string(),
  tier: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  difficultyB: z.number(),
  visible: z.array(z.number()).length(6),
  options: z.array(z.number()).length(6),
  correctIndex: z.number().int().min(0).max(5),
  locale: z.string(),
});

export type NumericalSnapshot = z.infer<typeof NumericalSnapshotSchema>;

// Working memory snapshots: digit span trials and a single n-back trial.
export const DigitSpanSnapshotSchema = z.object({
  kind: z.literal("DIGIT_SPAN"),
  seed: z.string(),
  direction: z.enum(["FORWARD", "BACKWARD"]),
  length: z.number().int().min(3).max(12),
  digits: z.array(z.number().int().min(0).max(9)),
  difficultyB: z.number(),
  locale: z.string(),
});

export type DigitSpanSnapshot = z.infer<typeof DigitSpanSnapshotSchema>;

export const NBackSnapshotSchema = z.object({
  kind: z.literal("NBACK"),
  seed: z.string(),
  level: z.literal(2),
  soaMs: z.number().int(),
  stimuli: z.array(z.string()),
  targets: z.array(z.boolean()),
  difficultyB: z.number(),
  locale: z.string(),
});

export type NBackSnapshot = z.infer<typeof NBackSnapshotSchema>;

// Spatial: paper folding and mental rotation. Both rendered as SVG strings.
export const PaperFoldingSnapshotSchema = z.object({
  kind: z.literal("PAPER_FOLDING"),
  seed: z.string(),
  tier: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  difficultyB: z.number(),
  promptSvg: z.string(),
  optionSvgs: z.array(z.string()).length(4),
  correctIndex: z.number().int().min(0).max(3),
  locale: z.string(),
});

export type PaperFoldingSnapshot = z.infer<typeof PaperFoldingSnapshotSchema>;

export const MentalRotationSnapshotSchema = z.object({
  kind: z.literal("MENTAL_ROTATION"),
  seed: z.string(),
  tier: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  difficultyB: z.number(),
  referenceSvg: z.string(),
  optionSvgs: z.array(z.string()).length(4),
  correctIndex: z.number().int().min(0).max(3),
  locale: z.string(),
  /**
   * Tier-4 items pose a two-step transformation; the client renders this
   * label above the reference shape so the user knows what's being asked.
   * Tiers 1–3 use the default "pick the same shape rotated" instruction.
   */
  prompt: z.string().optional(),
});

export type MentalRotationSnapshot = z.infer<typeof MentalRotationSnapshotSchema>;

// Verbal: bank-backed item, locale-aware. correctIndex is server-only.
export const VerbalSnapshotSchema = z.object({
  kind: z.literal("VERBAL"),
  bankItemId: z.string(),
  subtype: z.enum(["ANALOGY", "ODD_ONE_OUT"]),
  stem: z.string(),
  options: z.array(z.string()),
  correctIndex: z.number().int().min(0),
  difficultyB: z.number(),
  locale: z.string(),
});

export type VerbalSnapshot = z.infer<typeof VerbalSnapshotSchema>;

// Symbol matching: 9-symbol key + a stream of pre-generated pairs. Strict
// 90-second window. The client times the session and posts a single response.
export const SymbolMatchingSnapshotSchema = z.object({
  kind: z.literal("SYMBOL_MATCHING"),
  seed: z.string(),
  keyByDigit: z.array(z.string()).length(9),
  pairs: z.array(
    z.object({
      digit: z.number().int().min(1).max(9),
      symbol: z.string(),
      isMatch: z.boolean(),
    }),
  ),
  durationMs: z.number().int(),
  difficultyB: z.number(),
  locale: z.string(),
});

export type SymbolMatchingSnapshot = z.infer<typeof SymbolMatchingSnapshotSchema>;

export const ItemSnapshotSchema = z.discriminatedUnion("kind", [
  MatrixSnapshotSchema,
  NumericalSnapshotSchema,
  DigitSpanSnapshotSchema,
  NBackSnapshotSchema,
  SymbolMatchingSnapshotSchema,
  VerbalSnapshotSchema,
  PaperFoldingSnapshotSchema,
  MentalRotationSnapshotSchema,
]);

export type ItemSnapshot = z.infer<typeof ItemSnapshotSchema>;

/**
 * Server-only → client-safe shape: strip the answer key.
 *
 * In development we leave the answer fields in place so the dev panel can
 * highlight the correct option in-place. This branch never executes in
 * production builds because Next inlines `process.env.NODE_ENV` at build
 * time and the literal "production" check is dead-code-eliminated.
 */
export function publicSnapshot(snap: ItemSnapshot) {
  const devLeak = process.env.NODE_ENV === "development";
  switch (snap.kind) {
    case "MATRIX": {
      if (devLeak) return snap;
      const { correctIndex: _hidden, explanation: _exp, ...rest } = snap;
      void _hidden;
      void _exp;
      return rest;
    }
    case "NUMERICAL": {
      if (devLeak) return snap;
      const { correctIndex: _hidden, ...rest } = snap;
      void _hidden;
      return rest;
    }
    case "DIGIT_SPAN":
      // The whole trial (digits) must reach the client to be displayed.
      // No answer key to strip — the user types the digits back.
      return snap;
    case "NBACK": {
      if (devLeak) return snap;
      const { targets: _hidden, ...rest } = snap;
      void _hidden;
      return rest;
    }
    case "SYMBOL_MATCHING": {
      if (devLeak) return snap;
      const publicPairs = snap.pairs.map((p) => ({
        digit: p.digit,
        symbol: p.symbol,
      }));
      return { ...snap, pairs: publicPairs };
    }
    case "VERBAL": {
      if (devLeak) return snap;
      const { correctIndex: _hidden, ...rest } = snap;
      void _hidden;
      return rest;
    }
    case "PAPER_FOLDING": {
      if (devLeak) return snap;
      const { correctIndex: _hidden, ...rest } = snap;
      void _hidden;
      return rest;
    }
    case "MENTAL_ROTATION": {
      if (devLeak) return snap;
      const { correctIndex: _hidden, ...rest } = snap;
      void _hidden;
      return rest;
    }
  }
}

export type PublicItemSnapshot = ReturnType<typeof publicSnapshot>;
