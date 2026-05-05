// Paper-folding generator.
//
// A square sheet is folded N times. Folds may be along the vertical/horizontal
// midline OR along a diagonal (introduced at tier 3). One or two holes are
// punched in the folded sheet. The user picks the correct unfolded result
// from 4 candidates.
//
// Modeling: we represent the paper as a 4×4 grid. Each fold halves the active
// area; for diagonal folds the active area is a triangle. A punch at a cell
// inside the active area produces holes at all positions reachable by
// reflecting across the fold axes (in reverse fold order).
//
// Difficulty:
//   tier 1: 1 axis-aligned fold, 1 punch
//   tier 2: 2 parallel axis-aligned folds, 1 punch
//   tier 3: 1 axis-aligned + 1 diagonal fold, 1 punch
//   tier 4: 2 perpendicular axis-aligned folds, 2 punches

import seedrandom from "seedrandom";

export type FoldAxis = "VERTICAL" | "HORIZONTAL" | "DIAG_NESW" | "DIAG_NWSE";
export type FoldSide =
  | "LEFT"
  | "RIGHT"
  | "TOP"
  | "BOTTOM"
  | "UPPER" // for diagonals: side above the diagonal
  | "LOWER";
export type Fold = { axis: FoldAxis; side: FoldSide };

export interface PaperFoldingItem {
  /** Sequence of folds applied. Each fold's side encodes which half stays on top. */
  folds: Fold[];
  /**
   * Hole positions in the *folded* paper. Tiers 1–3 punch a single hole;
   * tier 4 punches two distinct cells.
   */
  punchedAt: Array<{ x: number; y: number }>;
  /** Hole positions on the *unfolded* paper, 4×4 cell coords. */
  unfoldedHoles: Array<{ x: number; y: number }>;
  /** 4 candidate option boards; one is the correct unfolded paper. */
  options: Array<Array<{ x: number; y: number }>>;
  answerIndex: number;
  difficultyB: number;
  tier: 1 | 2 | 3 | 4;
  seed: string;
}

const GRID = 4;

function tierToB(tier: 1 | 2 | 3 | 4): number {
  return [-1.0, -0.1, 0.5, 1.4][tier - 1]!;
}

function tierFolds(rng: () => number, tier: 1 | 2 | 3 | 4): Fold[] {
  switch (tier) {
    case 1:
      return [randomAxisAlignedFold(rng)];
    case 2: {
      // two parallel folds (both vertical or both horizontal)
      const axis: "VERTICAL" | "HORIZONTAL" =
        rng() < 0.5 ? "VERTICAL" : "HORIZONTAL";
      return [randomFoldOnAxis(rng, axis), randomFoldOnAxis(rng, axis)];
    }
    case 3: {
      // 1 axis-aligned + 1 diagonal, in either order.
      const aa = randomAxisAlignedFold(rng);
      const diag = randomFoldOnAxis(rng, rng() < 0.5 ? "DIAG_NESW" : "DIAG_NWSE");
      return rng() < 0.5 ? [aa, diag] : [diag, aa];
    }
    case 4: {
      // Two perpendicular axis-aligned folds (active region is a 2×2 quadrant).
      // The difficulty bump at tier 4 comes from *two* punches, not more folds.
      const first: "VERTICAL" | "HORIZONTAL" =
        rng() < 0.5 ? "VERTICAL" : "HORIZONTAL";
      const second: "VERTICAL" | "HORIZONTAL" =
        first === "VERTICAL" ? "HORIZONTAL" : "VERTICAL";
      return [randomFoldOnAxis(rng, first), randomFoldOnAxis(rng, second)];
    }
  }
}

function randomAxisAlignedFold(rng: () => number): Fold {
  return rng() < 0.5
    ? randomFoldOnAxis(rng, "VERTICAL")
    : randomFoldOnAxis(rng, "HORIZONTAL");
}

function randomFoldOnAxis(rng: () => number, axis: FoldAxis): Fold {
  if (axis === "VERTICAL") {
    return { axis, side: rng() < 0.5 ? "LEFT" : "RIGHT" };
  }
  if (axis === "HORIZONTAL") {
    return { axis, side: rng() < 0.5 ? "TOP" : "BOTTOM" };
  }
  // Diagonal folds use UPPER / LOWER to indicate which side of the diagonal
  // stays visible on top of the stack.
  return { axis, side: rng() < 0.5 ? "UPPER" : "LOWER" };
}

export interface ReflectionAxis {
  kind: FoldAxis;
  /**
   * For VERTICAL/HORIZONTAL: the coordinate of the reflection axis (mid-line).
   * For diagonals: unused (reflection is a fixed transform on the GRID).
   */
  at: number;
}

/**
 * Apply folds incrementally and return:
 *   • activeCells: the set of cells still on top of the stack after all folds
 *   • axes: the reflection axes recorded in fold order (for unfolding)
 */
export function applyFolds(folds: Fold[]): {
  activeCells: Array<{ x: number; y: number }>;
  axes: ReflectionAxis[];
} {
  // Start with all cells active.
  let active: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) active.push({ x, y });

  const axes: ReflectionAxis[] = [];

  for (const f of folds) {
    if (f.axis === "VERTICAL") {
      // Reflection axis is the mid-x of the current active region.
      const xs = active.map((c) => c.x);
      const xMid = (Math.min(...xs) + Math.max(...xs) + 1) / 2;
      axes.push({ kind: "VERTICAL", at: xMid });
      active = active.filter((c) =>
        f.side === "LEFT" ? c.x < xMid : c.x >= xMid,
      );
    } else if (f.axis === "HORIZONTAL") {
      const ys = active.map((c) => c.y);
      const yMid = (Math.min(...ys) + Math.max(...ys) + 1) / 2;
      axes.push({ kind: "HORIZONTAL", at: yMid });
      active = active.filter((c) =>
        f.side === "TOP" ? c.y < yMid : c.y >= yMid,
      );
    } else if (f.axis === "DIAG_NESW") {
      // Axis y = x in cell-center coords. Reflection (x,y) ↔ (y,x).
      // Side UPPER = y < x (below the diagonal in screen coords); LOWER = y > x.
      // Cells exactly on the diagonal (y === x) stay regardless.
      axes.push({ kind: "DIAG_NESW", at: 0 });
      active = active.filter((c) =>
        f.side === "UPPER" ? c.y <= c.x : c.y >= c.x,
      );
    } else {
      // DIAG_NWSE: axis y = (GRID-1) - x. Reflection (x,y) ↔ (GRID-1-y, GRID-1-x).
      axes.push({ kind: "DIAG_NWSE", at: 0 });
      active = active.filter((c) =>
        f.side === "UPPER"
          ? c.y <= GRID - 1 - c.x
          : c.y >= GRID - 1 - c.x,
      );
    }
  }
  return { activeCells: active, axes };
}

/**
 * Apply the closure-under-reflection of the punched cell(s) across all fold
 * axes (in reverse fold order — last fold reflects first, then prior folds
 * reflect that doubled set, and so on). Returns deduplicated cell positions
 * on the unfolded paper.
 */
function unfoldHoles(
  punches: Array<{ x: number; y: number }>,
  axes: ReflectionAxis[],
): Array<{ x: number; y: number }> {
  // Cell-center coords (x + 0.5, y + 0.5) so reflection arithmetic doesn't
  // round-trip through grid integers and lose precision.
  let points = punches.map((p) => ({ x: p.x + 0.5, y: p.y + 0.5 }));

  for (let i = axes.length - 1; i >= 0; i--) {
    const axis = axes[i]!;
    const next: Array<{ x: number; y: number }> = [];
    for (const p of points) {
      next.push(p);
      if (axis.kind === "VERTICAL") {
        next.push({ x: 2 * axis.at - p.x, y: p.y });
      } else if (axis.kind === "HORIZONTAL") {
        next.push({ x: p.x, y: 2 * axis.at - p.y });
      } else if (axis.kind === "DIAG_NESW") {
        // Reflection across y = x.
        next.push({ x: p.y, y: p.x });
      } else {
        // DIAG_NWSE: reflection across y = GRID - x.
        next.push({ x: GRID - p.y, y: GRID - p.x });
      }
    }
    points = next;
  }

  const seen = new Set<string>();
  const out: Array<{ x: number; y: number }> = [];
  for (const p of points) {
    const cx = Math.floor(p.x);
    const cy = Math.floor(p.y);
    if (cx < 0 || cx >= GRID || cy < 0 || cy >= GRID) continue;
    const key = `${cx},${cy}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ x: cx, y: cy });
  }
  return out;
}

function holesEqual(
  a: Array<{ x: number; y: number }>,
  b: Array<{ x: number; y: number }>,
): boolean {
  if (a.length !== b.length) return false;
  const sa = a.map((p) => `${p.x},${p.y}`).sort();
  const sb = b.map((p) => `${p.x},${p.y}`).sort();
  return sa.every((s, i) => s === sb[i]);
}

function holeKey(h: Array<{ x: number; y: number }>): string {
  return JSON.stringify(h.map((p) => `${p.x},${p.y}`).sort());
}

function makeDistractors(
  rng: () => number,
  correct: Array<{ x: number; y: number }>,
  punches: Array<{ x: number; y: number }>,
  axes: ReflectionAxis[],
): Array<Array<{ x: number; y: number }>> {
  const candidates: Array<Array<{ x: number; y: number }>> = [];

  // Drop-one strategies (one per index).
  if (correct.length > 1) {
    for (let i = 0; i < correct.length; i++) {
      candidates.push(correct.filter((_, j) => j !== i));
    }
  }
  // Add-one strategies (one per non-correct cell).
  const ex = new Set(correct.map((p) => `${p.x},${p.y}`));
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (ex.has(`${x},${y}`)) continue;
      candidates.push([...correct, { x, y }]);
    }
  }
  // Reflections.
  candidates.push(correct.map((p) => ({ x: GRID - 1 - p.x, y: p.y })));
  candidates.push(correct.map((p) => ({ x: p.x, y: GRID - 1 - p.y })));
  candidates.push(correct.map((p) => ({ x: GRID - 1 - p.x, y: GRID - 1 - p.y })));
  // Single-cell shift.
  if (correct.length > 0) {
    for (let i = 0; i < correct.length; i++) {
      const moved = correct.slice();
      const c = moved[i]!;
      const nx = (c.x + 1) % GRID;
      moved[i] = { x: nx, y: c.y };
      candidates.push(moved);
    }
  }

  // "Wrong-axis unfolding" distractor: re-apply the closure but with one
  // axis swapped (vertical↔horizontal, or NESW↔NWSE). This is the trap real
  // testers fall for — they did the unfolding but along the wrong line.
  for (let i = 0; i < axes.length; i++) {
    const swapped: ReflectionAxis[] = axes.map((a, j) => {
      if (j !== i) return a;
      if (a.kind === "VERTICAL")
        return { kind: "HORIZONTAL", at: a.at };
      if (a.kind === "HORIZONTAL")
        return { kind: "VERTICAL", at: a.at };
      if (a.kind === "DIAG_NESW") return { kind: "DIAG_NWSE", at: a.at };
      return { kind: "DIAG_NESW", at: a.at };
    });
    const wrong = unfoldHoles(punches, swapped);
    if (wrong.length >= 1) candidates.push(wrong);
  }

  // Shuffle deterministically.
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = candidates[i]!;
    candidates[i] = candidates[j]!;
    candidates[j] = tmp;
  }

  const out: Array<Array<{ x: number; y: number }>> = [];
  const seen = new Set<string>();
  seen.add(holeKey(correct));
  for (const d of candidates) {
    if (d.length === 0) continue;
    const key = holeKey(d);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(d);
    if (out.length >= 3) break;
  }
  return out;
}

export interface PaperFoldingOptions {
  tier: 1 | 2 | 3 | 4;
  seed?: string;
}

export function generatePaperFoldingItem(
  options: PaperFoldingOptions,
  maxAttempts = 32,
): PaperFoldingItem {
  const baseSeed = options.seed ?? Math.random().toString(36).slice(2);
  const numPunches = options.tier === 4 ? 2 : 1;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const seed = `${baseSeed}:${attempt}`;
    const rng = seedrandom(seed);
    const folds = tierFolds(rng, options.tier);
    const { activeCells, axes } = applyFolds(folds);
    if (activeCells.length < numPunches) continue;

    // Pick `numPunches` distinct cells from the active region.
    const punches: Array<{ x: number; y: number }> = [];
    const remaining = activeCells.slice();
    for (let i = 0; i < numPunches; i++) {
      if (remaining.length === 0) break;
      const idx = Math.floor(rng() * remaining.length);
      punches.push(remaining[idx]!);
      remaining.splice(idx, 1);
    }
    if (punches.length < numPunches) continue;

    const correct = unfoldHoles(punches, axes);
    if (correct.length < numPunches) continue;

    const distractors = makeDistractors(rng, correct, punches, axes);
    if (distractors.length < 3) continue;

    const optionsArr = [correct, ...distractors.slice(0, 3)];
    for (let i = optionsArr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = optionsArr[i]!;
      optionsArr[i] = optionsArr[j]!;
      optionsArr[j] = tmp;
    }
    const answerIndex = optionsArr.findIndex((o) => holesEqual(o, correct));
    if (answerIndex === -1) continue;

    return {
      folds,
      punchedAt: punches,
      unfoldedHoles: correct,
      options: optionsArr,
      answerIndex,
      difficultyB: tierToB(options.tier),
      tier: options.tier,
      seed,
    };
  }
  throw new Error("generatePaperFoldingItem: failed to produce a valid item");
}
