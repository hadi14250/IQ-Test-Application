// Procedural matrix-reasoning item generator.
//
// A matrix item is a 3×3 grid of "cells." Each cell has four discrete
// attributes:
//   shape:    { circle, square, triangle, diamond, hexagon }
//   count:    1..4   (how many copies are in the cell)
//   fill:     { solid, outline, hatched }
//   rotation: 0 | 90 | 180 | 270  (degrees)
//
// A "rule" assigns the four attributes of cell (row, col) deterministically
// from the row and column indices. Difficulty increases with the number of
// independently-varying attributes (1 = simple, 4 = compound).
//
// Generation algorithm:
//   1. Pick a difficulty tier (1..4) and a corresponding number of "active"
//      attributes; the remaining attributes are constant across the grid.
//   2. For each active attribute, pick a row-pattern and a column-pattern
//      from a fixed set of pattern functions. The cell value is the
//      composition of the two patterns (independent across attributes).
//   3. Render cells (0,0)..(2,2). The correct answer is cell (2,2).
//   4. Generate 7 distractors by perturbing 1..N attributes of the answer.
//   5. Verify uniqueness: only the true answer satisfies the rule. Reject and
//      regenerate the item if any distractor accidentally collides.
//
// Reproducibility: every generator call accepts a `seed` and returns the
// `seed` and `params` in its output so the item can be re-rendered byte-
// identically from the snapshot stored in ItemResponse.itemSnapshot.

import seedrandom from "seedrandom";

export const SHAPES = [
  "circle",
  "square",
  "triangle",
  "diamond",
  "hexagon",
] as const;
export type Shape = (typeof SHAPES)[number];

export const FILLS = ["solid", "outline", "hatched"] as const;
export type Fill = (typeof FILLS)[number];

export const ROTATIONS = [0, 90, 180, 270] as const;
export type Rotation = (typeof ROTATIONS)[number];

export interface CellAttrs {
  shape: Shape;
  count: 1 | 2 | 3 | 4;
  fill: Fill;
  rotation: Rotation;
}

export type AttributeKey = keyof CellAttrs;

export interface MatrixItem {
  /** 3×3 grid; grid[row][col]. Cell (2,2) is the answer. */
  grid: CellAttrs[][];
  /** The correct answer cell, equal to grid[2][2]. */
  answer: CellAttrs;
  /** Eight options including the answer. The answer's index is `answerIndex`. */
  options: CellAttrs[];
  answerIndex: number;
  /** Difficulty parameter b on the logit scale (Rasch). */
  difficultyB: number;
  /** Difficulty tier (1..4) — number of active attributes. */
  tier: 1 | 2 | 3 | 4;
  /** Reproducibility metadata. */
  seed: string;
}

// ─── Pattern primitives ─────────────────────────────────────────────────────

type IndexFn<T> = (i: number) => T;

interface AttributePlan<T> {
  readonly values: readonly T[];
  /** Cell value at (row, col). */
  cell: (row: number, col: number) => T;
}

function constant<T>(value: T): AttributePlan<T> {
  return {
    values: [value],
    cell: () => value,
  };
}

/** Row-only progression: value depends on row index, ignores column. */
function rowProgression<T>(values: readonly T[]): AttributePlan<T> {
  if (values.length < 3) {
    throw new Error("rowProgression requires at least 3 values");
  }
  return {
    values,
    cell: (row) => values[row]!,
  };
}

/** Column-only progression: value depends on column index. */
function colProgression<T>(values: readonly T[]): AttributePlan<T> {
  if (values.length < 3) {
    throw new Error("colProgression requires at least 3 values");
  }
  return {
    values,
    cell: (_row, col) => values[col]!,
  };
}

/**
 * Diagonal pattern: value = values[(row + col) mod n]. Visually feels like a
 * Latin-square — each value appears exactly once per row and once per column.
 */
function diagonalProgression<T>(values: readonly T[]): AttributePlan<T> {
  if (values.length < 3) {
    throw new Error("diagonalProgression requires at least 3 values");
  }
  const n = values.length;
  return {
    values,
    cell: (row, col) => values[(row + col) % n]!,
  };
}

const PROGRESSION_FACTORIES = [
  rowProgression,
  colProgression,
  diagonalProgression,
];

// ─── Distribution-of-three ("set-XOR") family ──────────────────────────────
//
// Each row contains all 3 distinct values from a 3-element value set in some
// permutation. cell(r, 2) is whichever value is missing from cells (r, 0) and
// (r, 1). This is the classic Raven "distribution-of-three" primitive.
//
// We choose a per-row permutation deterministically from the rng so the same
// seed reproduces the same item. Distinct permutations across rows make this
// visibly different from rowProgression.

function rowSetXor<T>(
  rng: () => number,
  values: readonly T[],
): AttributePlan<T> {
  if (values.length !== 3) {
    throw new Error("rowSetXor requires exactly 3 values");
  }
  // Pre-shuffle a permutation per row.
  const perms: T[][] = [];
  for (let r = 0; r < 3; r++) {
    perms.push(pickFromShuffle(rng, values, 3));
  }
  return {
    values,
    cell: (row, col) => perms[row]![col]!,
  };
}

// ─── Arithmetic family for ordered numeric domains (count, rotation) ───────
//
// Map the domain to indices 0..(n-1). For each row, treat cell (r, 0) and
// (r, 1) as operands and cell (r, 2) as the result of an arithmetic operation
// modulo |domain|. Two operations:
//   • add:  cell(r, 2) = (i0 + i1) mod n
//   • diff: cell(r, 2) = |i0 − i1|
//
// Operands are picked freely per row, so different rows may produce different
// results — the rule is "the operation," not the values themselves.

type ArithmeticOp = "add" | "diff";

function rowArithmetic<T>(
  rng: () => number,
  domain: readonly T[],
  op: ArithmeticOp,
): AttributePlan<T> {
  const n = domain.length;
  if (n < 3) throw new Error("rowArithmetic requires domain.length >= 3");
  const grid: T[][] = [];
  for (let r = 0; r < 3; r++) {
    const i0 = Math.floor(rng() * n);
    const i1 = Math.floor(rng() * n);
    const i2 =
      op === "add"
        ? (i0 + i1) % n
        : Math.min(n - 1, Math.abs(i0 - i1));
    grid.push([domain[i0]!, domain[i1]!, domain[i2]!]);
  }
  return {
    values: domain,
    cell: (row, col) => grid[row]![col]!,
  };
}

// ─── Family selection ──────────────────────────────────────────────────────
//
// Each attribute exposes which families it supports. "progression" is the
// Latin-square set; "setXor" is distribution-of-three; "arithmetic" is the
// ordered-domain operations. Tier-aware selection in `pickFamily` decides
// which family to draw for a given attribute given the difficulty target.

type FamilyName = "progression" | "setXor" | "arithmeticAdd" | "arithmeticDiff";

const FAMILIES_BY_ATTR: Record<AttributeKey, readonly FamilyName[]> = {
  shape: ["progression", "setXor"],
  fill: ["progression", "setXor"],
  count: ["progression", "arithmeticAdd", "arithmeticDiff"],
  rotation: ["progression", "arithmeticAdd"],
};

/**
 * Group families into reasoning modes. An item that uses two families from
 * different groups requires the test-taker to switch reasoning *kinds*
 * mid-item — not just apply the same kind to two attributes.
 */
function familyGroup(f: FamilyName): "latin" | "distribute" | "arithmetic" {
  if (f === "progression") return "latin";
  if (f === "setXor") return "distribute";
  return "arithmetic";
}

// ─── Attribute domains ──────────────────────────────────────────────────────

function pickFromShuffle<T>(rng: () => number, arr: readonly T[], n: number): T[] {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy.slice(0, n);
}

function planForFamily<T>(
  rng: () => number,
  domain: readonly T[],
  family: FamilyName,
): AttributePlan<T> {
  switch (family) {
    case "progression": {
      const values = pickFromShuffle(rng, domain, 3) as T[];
      const factory =
        PROGRESSION_FACTORIES[
          Math.floor(rng() * PROGRESSION_FACTORIES.length)
        ]!;
      return factory(values);
    }
    case "setXor": {
      const values = pickFromShuffle(rng, domain, 3) as T[];
      return rowSetXor(rng, values);
    }
    case "arithmeticAdd":
      return rowArithmetic(rng, domain, "add");
    case "arithmeticDiff":
      return rowArithmetic(rng, domain, "diff");
  }
}

function planForAttribute<T>(
  rng: () => number,
  domain: readonly T[],
  family: FamilyName | null,
): AttributePlan<T> {
  if (family === null) {
    return constant(domain[Math.floor(rng() * domain.length)]!);
  }
  return planForFamily(rng, domain, family);
}

// ─── Generation ─────────────────────────────────────────────────────────────

export interface MatrixGeneratorOptions {
  /** Difficulty tier (1=easy, 4=compound). */
  tier: 1 | 2 | 3 | 4;
  seed?: string;
}

const COUNT_DOMAIN: readonly (1 | 2 | 3 | 4)[] = [1, 2, 3, 4];

function attrsEqual(a: CellAttrs, b: CellAttrs): boolean {
  return (
    a.shape === b.shape &&
    a.count === b.count &&
    a.fill === b.fill &&
    a.rotation === b.rotation
  );
}

/**
 * Effective rotation under the rendered shape's visual symmetry.
 *
 * The matrix renderer rotates each shape by `attrs.rotation` degrees, but
 * many shapes are visually invariant under rotation:
 *   • circle: any rotation is identical
 *   • square: 4-fold symmetric — 0/90/180/270 all look the same
 *   • diamond: a square rotated 45° in the path; same 4-fold symmetry
 *   • hexagon: 2-fold symmetric at our 90° rotation increments (the path
 *     uses a 30° offset, so 0° and 180° are identical, 90° and 270° are
 *     identical)
 *   • triangle: no symmetry at 90° increments — all four look different
 *
 * Returning a canonical rotation lets us dedupe options by their *visual*
 * appearance rather than raw attribute equality. Without this, e.g.
 * (circle, 1, solid, 0°) and (circle, 1, solid, 90°) appear as two
 * separate options that look pixel-identical on screen.
 */
function canonicalRotation(shape: Shape, rotation: Rotation): Rotation {
  switch (shape) {
    case "circle":
    case "square":
    case "diamond":
      return 0;
    case "hexagon":
      return rotation === 90 || rotation === 270 ? 90 : 0;
    case "triangle":
      return rotation;
  }
}

/** Visual fingerprint: two cells with the same fingerprint render identically. */
function visualKey(a: CellAttrs): string {
  return `${a.shape}|${a.count}|${a.fill}|${canonicalRotation(a.shape, a.rotation)}`;
}

/**
 * For one attribute, return the set of values that legitimately complete the
 * 3×3 pattern given the 8 visible cells. An item is ambiguous on an attribute
 * if more than one value would be a defensible answer. We enumerate all the
 * pattern templates the generator could have used and collect every value at
 * (2,2) that makes the visible cells consistent with at least one template.
 */
function plausibleValuesAt22<T>(
  visible: T[][],
  domain: readonly T[],
): Set<T> {
  // visible[row][col] for (row,col) ∈ all cells except (2,2). We need the
  // 8 known cells to be consistent with *some* assignment that also picks
  // a value for (2,2). Enumerate candidate templates:
  //
  //  • constant(v) — every cell is v
  //  • rowProgression([a,b,c]) — every cell at row r is values[r]
  //  • colProgression([a,b,c]) — every cell at col c is values[c]
  //  • diagonalProgression([a,b,c]) — every cell is values[(row+col)%3]
  //
  // For each template we check it matches the 8 visible cells; if yes, the
  // value it predicts for (2,2) is plausible.

  const out = new Set<T>();

  const at = (row: number, col: number): T | null => {
    if (row === 2 && col === 2) return null;
    return visible[row]![col]!;
  };

  // constant(v)
  for (const v of domain) {
    let ok = true;
    for (let r = 0; r < 3 && ok; r++) {
      for (let c = 0; c < 3 && ok; c++) {
        const cell = at(r, c);
        if (cell !== null && cell !== v) ok = false;
      }
    }
    if (ok) out.add(v);
  }

  // rowProgression([a,b,c]) — value at row r is values[r]; (2,2) → values[2]
  const row0 = at(0, 0);
  const row1 = at(1, 0);
  if (row0 !== null && row1 !== null) {
    for (const vRow2 of domain) {
      const values = [row0, row1, vRow2] as readonly T[];
      let ok = true;
      for (let r = 0; r < 3 && ok; r++) {
        for (let c = 0; c < 3 && ok; c++) {
          const cell = at(r, c);
          if (cell !== null && cell !== values[r]) ok = false;
        }
      }
      if (ok) out.add(vRow2);
    }
  }

  // colProgression([a,b,c])
  const col0 = at(0, 0);
  const col1 = at(0, 1);
  if (col0 !== null && col1 !== null) {
    for (const vCol2 of domain) {
      const values = [col0, col1, vCol2] as readonly T[];
      let ok = true;
      for (let r = 0; r < 3 && ok; r++) {
        for (let c = 0; c < 3 && ok; c++) {
          const cell = at(r, c);
          if (cell !== null && cell !== values[c]) ok = false;
        }
      }
      if (ok) out.add(vCol2);
    }
  }

  // diagonalProgression([a,b,c]) — values[(row+col)%3]
  // (2,2) has (r+c)%3 = 1. Pick three values consistent with the visible
  // cells; the (2,2) value is values[1].
  // Visible diagonal positions: (r+c)%3 == 0 → (0,0),(1,2),(2,1)
  //                             (r+c)%3 == 1 → (0,1),(1,0),(2,2-skipped)
  //                             (r+c)%3 == 2 → (0,2),(1,1),(2,0)
  const d0 = at(0, 0);
  const d0b = at(1, 2);
  const d0c = at(2, 1);
  const d1 = at(0, 1);
  const d1b = at(1, 0);
  const d2 = at(0, 2);
  const d2b = at(1, 1);
  const d2c = at(2, 0);
  const consistentSlot = (xs: Array<T | null>): T | null => {
    let v: T | null = null;
    for (const x of xs) {
      if (x === null) continue;
      if (v === null) v = x;
      else if (x !== v) return null;
    }
    return v;
  };
  const slot0 = consistentSlot([d0, d0b, d0c]);
  const slot1 = consistentSlot([d1, d1b]);
  const slot2 = consistentSlot([d2, d2b, d2c]);
  if (slot0 !== null && slot1 !== null && slot2 !== null) {
    out.add(slot1);
  }

  // setXor: each row contains all 3 distinct values from a 3-element subset;
  // (r, 2) is whichever subset value isn't in (r, 0) and (r, 1). For row 2,
  // (2, 0) and (2, 1) are visible — the missing value is the predicted (2, 2).
  // The 8 visible cells must be consistent with a single 3-element value
  // subset where each row is a permutation of all three elements.
  const r0Cells = [at(0, 0), at(0, 1), at(0, 2)].filter(
    (x): x is T => x !== null,
  );
  const r1Cells = [at(1, 0), at(1, 1), at(1, 2)].filter(
    (x): x is T => x !== null,
  );
  const r2Cells = [at(2, 0), at(2, 1)].filter((x): x is T => x !== null);
  const allRowSetsValid = (subset: Set<T>) => {
    const rows = [r0Cells, r1Cells, r2Cells];
    // every cell in every row is a member of the subset
    for (const row of rows) {
      for (const c of row) if (!subset.has(c)) return false;
    }
    // row 0 and row 1 (fully visible) must be permutations of the subset
    if (new Set(r0Cells).size !== subset.size) return false;
    if (new Set(r1Cells).size !== subset.size) return false;
    // row 2's two visible cells must be distinct
    if (r2Cells.length === 2 && r2Cells[0] === r2Cells[1]) return false;
    return true;
  };
  // Try every 3-element subset of the visible-cell value pool.
  const visiblePool = new Set<T>();
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) {
      const v = at(r, c);
      if (v !== null) visiblePool.add(v);
    }
  if (visiblePool.size === 3) {
    const subset = visiblePool;
    if (allRowSetsValid(subset)) {
      const missing = [...subset].find((v) => !r2Cells.includes(v));
      if (missing !== undefined) out.add(missing);
    }
  }

  return out;
}

/**
 * Like `plausibleValuesAt22` but additionally enumerates arithmetic templates
 * for ordered numeric domains. The arithmetic rule is "the operation," not
 * the values: per row, cell(r, 2) = op(cell(r, 0), cell(r, 1)) where op is
 * either modular addition or absolute difference (clamped to domain length).
 */
function plausibleValuesAt22Numeric<T>(
  visible: T[][],
  domain: readonly T[],
): Set<T> {
  const out = plausibleValuesAt22(visible, domain);

  const at = (row: number, col: number): T | null => {
    if (row === 2 && col === 2) return null;
    return visible[row]![col]!;
  };

  const indexOf = (v: T): number => domain.indexOf(v);
  const n = domain.length;

  // For each operation, check whether the visible cells (rows 0 and 1 fully,
  // row 2 has 2 of 3 visible) are consistent with that operation. If yes, the
  // predicted (2, 2) is op(cell(2, 0), cell(2, 1)).
  const ops: ArithmeticOp[] = ["add", "diff"];
  const apply = (op: ArithmeticOp, i0: number, i1: number): number =>
    op === "add" ? (i0 + i1) % n : Math.min(n - 1, Math.abs(i0 - i1));

  for (const op of ops) {
    let consistent = true;
    for (let r = 0; r < 2 && consistent; r++) {
      const a = at(r, 0);
      const b = at(r, 1);
      const c = at(r, 2);
      if (a === null || b === null || c === null) {
        consistent = false;
        break;
      }
      if (apply(op, indexOf(a), indexOf(b)) !== indexOf(c)) {
        consistent = false;
      }
    }
    if (!consistent) continue;
    // Predict (2, 2) from (2, 0) and (2, 1).
    const a2 = at(2, 0);
    const b2 = at(2, 1);
    if (a2 !== null && b2 !== null) {
      const predicted = domain[apply(op, indexOf(a2), indexOf(b2))];
      if (predicted !== undefined) out.add(predicted);
    }
  }

  return out;
}

/**
 * An item passes solvability iff:
 *   • every attribute has at least one template consistent with the visible
 *     8 cells (otherwise the item is *unsolvable* — the grid encodes no
 *     coherent rule for that attribute, e.g. a fill column that's neither
 *     constant nor a recognized progression);
 *   • the answer's attribute values appear in every per-attribute plausible
 *     set (otherwise the "answer" doesn't actually fit the rule); and
 *   • no non-answer option falls inside the conjunction of plausible sets
 *     (otherwise the item is *ambiguous* — another option also completes
 *     the visible grid under some valid interpretation).
 *
 * Returns the rejection reason or `null` if the item is acceptable.
 */
export function rejectionReason(
  grid: CellAttrs[][],
  options: CellAttrs[],
  answer: CellAttrs,
): "unsolvable" | "answer-mismatch" | "ambiguous" | null {
  const shapeVisible = grid.map((row) => row.map((c) => c.shape));
  const countVisible = grid.map((row) => row.map((c) => c.count));
  const fillVisible = grid.map((row) => row.map((c) => c.fill));
  const rotVisible = grid.map((row) =>
    row.map((c) => canonicalRotation(c.shape, c.rotation)),
  );

  const plausShape = plausibleValuesAt22(shapeVisible, SHAPES);
  const plausCount = plausibleValuesAt22Numeric(countVisible, COUNT_DOMAIN);
  const plausFill = plausibleValuesAt22(fillVisible, FILLS);
  const plausRot = plausibleValuesAt22Numeric(
    rotVisible,
    [0, 90, 180, 270] as Rotation[],
  );

  // Unsolvable: at least one attribute has no consistent template at all.
  if (
    plausShape.size === 0 ||
    plausCount.size === 0 ||
    plausFill.size === 0 ||
    plausRot.size === 0
  ) {
    return "unsolvable";
  }

  // The answer must itself be a legitimate completion.
  if (
    !plausShape.has(answer.shape) ||
    !plausCount.has(answer.count) ||
    !plausFill.has(answer.fill) ||
    !plausRot.has(canonicalRotation(answer.shape, answer.rotation))
  ) {
    return "answer-mismatch";
  }

  // Ambiguous: any non-answer option also completes the grid.
  for (const o of options) {
    if (attrsEqual(o, answer)) continue;
    if (
      plausShape.has(o.shape) &&
      plausCount.has(o.count) &&
      plausFill.has(o.fill) &&
      plausRot.has(canonicalRotation(o.shape, o.rotation))
    ) {
      return "ambiguous";
    }
  }
  return null;
}

/**
 * Map difficulty tier (1..4) to an IRT-style difficulty `b` on the logit
 * scale. These are *theoretical* values — they will be re-calibrated from
 * real data in Phase 2 (see `scripts/calibrate.ts`).
 */
function tierToB(tier: 1 | 2 | 3 | 4): number {
  return [-1.5, -0.5, 0.7, 1.8][tier - 1]!;
}

// ─── Explanation (dev-only) ────────────────────────────────────────────────

/**
 * Infer the rule the generator used for one attribute by walking the same
 * templates the verifier checks, in priority order. Returns a one-line
 * human-readable description. If no template fits (which would mean the
 * verifier missed an unsolvable item), returns "no consistent rule found".
 */
function explainAttribute<T>(
  attrName: string,
  visible: T[][],
  domain: readonly T[],
  formatValue: (v: T) => string,
  isNumeric: boolean,
): string {
  const at = (r: number, c: number): T | null =>
    r === 2 && c === 2 ? null : visible[r]![c]!;

  // constant
  const allCells = ([] as T[]).concat(
    ...visible.map((row) => row.filter((_, c) => !(visible.indexOf(row) === 2 && c === 2))),
  );
  if (allCells.every((v) => v === allCells[0])) {
    return `${attrName} is constant: every cell is ${formatValue(allCells[0]!)}.`;
  }

  // rowProgression
  const row0Same = visible[0]!.every((v) => v === visible[0]![0]);
  const row1Same = visible[1]!.every((v) => v === visible[1]![0]);
  const row2Visible = [at(2, 0), at(2, 1)].filter((x): x is T => x !== null);
  const row2Same = row2Visible.every((v) => v === row2Visible[0]);
  if (row0Same && row1Same && row2Same) {
    return `${attrName} progresses by row: row 0 is all ${formatValue(visible[0]![0]!)}, row 1 is all ${formatValue(visible[1]![0]!)}, row 2 is all ${formatValue(row2Visible[0]!)}.`;
  }

  // colProgression
  const col0Same =
    at(0, 0) === at(1, 0) && at(0, 0) === at(2, 0);
  const col1Same =
    at(0, 1) === at(1, 1) && at(0, 1) === at(2, 1);
  const col2VisibleSame = at(0, 2) === at(1, 2);
  if (col0Same && col1Same && col2VisibleSame) {
    return `${attrName} progresses by column: col 0 is all ${formatValue(at(0, 0)!)}, col 1 is all ${formatValue(at(0, 1)!)}, col 2 is all ${formatValue(at(0, 2)!)}.`;
  }

  // diagonalProgression: values[(r+c) mod 3]
  const diagSlot0 = [at(0, 0), at(1, 2), at(2, 1)].filter((x): x is T => x !== null);
  const diagSlot1 = [at(0, 1), at(1, 0)].filter((x): x is T => x !== null);
  const diagSlot2 = [at(0, 2), at(1, 1), at(2, 0)].filter((x): x is T => x !== null);
  const slotSame = (xs: T[]) => xs.every((v) => v === xs[0]);
  if (
    diagSlot0.length > 0 &&
    diagSlot1.length > 0 &&
    diagSlot2.length > 0 &&
    slotSame(diagSlot0) &&
    slotSame(diagSlot1) &&
    slotSame(diagSlot2) &&
    new Set([diagSlot0[0], diagSlot1[0], diagSlot2[0]]).size === 3
  ) {
    return `${attrName} cycles diagonally: ${formatValue(diagSlot0[0]!)} → ${formatValue(diagSlot1[0]!)} → ${formatValue(diagSlot2[0]!)} along the (row+col) diagonals.`;
  }

  // setXor: each row contains all 3 distinct values from the same 3-set
  const r0 = [at(0, 0), at(0, 1), at(0, 2)].filter((x): x is T => x !== null);
  const r1 = [at(1, 0), at(1, 1), at(1, 2)].filter((x): x is T => x !== null);
  const r2 = [at(2, 0), at(2, 1)].filter((x): x is T => x !== null);
  const r0Set = new Set(r0);
  const r1Set = new Set(r1);
  if (
    r0Set.size === 3 &&
    r1Set.size === 3 &&
    [...r0Set].every((v) => r1Set.has(v))
  ) {
    const subset = r0Set;
    if (r2.every((v) => subset.has(v))) {
      const present = new Set(r2);
      const missing = [...subset].find((v) => !present.has(v));
      const subsetStr = [...subset].map(formatValue).join(", ");
      const presentStr = r2.length > 0 ? r2.map(formatValue).join(" and ") : "—";
      return `${attrName} follows distribution-of-three: every row contains exactly {${subsetStr}}. Row 2 already has ${presentStr}, so the missing value is ${formatValue(missing!)}.`;
    }
  }

  // arithmetic (numeric only)
  if (isNumeric) {
    const indexOf = (v: T) => domain.indexOf(v);
    const n = domain.length;
    for (const op of ["add", "diff"] as const) {
      const apply = (i0: number, i1: number) =>
        op === "add" ? (i0 + i1) % n : Math.min(n - 1, Math.abs(i0 - i1));
      let ok = true;
      for (let r = 0; r < 2 && ok; r++) {
        const a = at(r, 0);
        const b = at(r, 1);
        const c = at(r, 2);
        if (a === null || b === null || c === null) {
          ok = false;
          break;
        }
        if (apply(indexOf(a), indexOf(b)) !== indexOf(c)) ok = false;
      }
      if (ok) {
        const a2 = at(2, 0);
        const b2 = at(2, 1);
        if (a2 !== null && b2 !== null) {
          const i2 = apply(indexOf(a2), indexOf(b2));
          const predicted = domain[i2];
          if (op === "add") {
            const i0 = indexOf(a2);
            const i1 = indexOf(b2);
            const sum = i0 + i1;
            const wrapped = sum >= n;
            return (
              `${attrName}: in each row, the third value comes from adding the position indices of the first two ` +
              `(positions are 0..${n - 1}, mod ${n}). Row 2 indices: ${i0} + ${i1} = ${sum}` +
              (wrapped ? `, which wraps to ${i2}` : "") +
              ` → ${formatValue(predicted!)}. ` +
              `Row 0 and row 1 follow the same rule — verify by checking each.`
            );
          }
          return (
            `${attrName}: in each row, the third value is the absolute difference of the first two ` +
            `(by position index, 0..${n - 1}, clamped to ${n - 1}). ` +
            `Row 2: |${indexOf(a2)} − ${indexOf(b2)}| → ${formatValue(predicted!)}.`
          );
        }
      }
    }
  }

  return `${attrName}: no single template fits the visible cells (this should not happen — please report).`;
}

export interface MatrixExplanation {
  shape: string;
  count: string;
  fill: string;
  rotation: string;
}

/**
 * Produce a per-attribute explanation of the rule used to generate this item.
 * Used by the dev panel to surface "why this is the answer" text. Inferred
 * from the grid alone — the generator doesn't store family choices in the
 * item, but the visible cells uniquely determine the rule (because the
 * verifier rejects items where they don't).
 */
export function explainMatrixItem(item: MatrixItem): MatrixExplanation {
  const grid = item.grid;
  return {
    shape: explainAttribute(
      "Shape",
      grid.map((row) => row.map((c) => c.shape)),
      SHAPES,
      (v) => String(v),
      false,
    ),
    count: explainAttribute(
      "Count",
      grid.map((row) => row.map((c) => c.count)),
      COUNT_DOMAIN,
      (v) => String(v),
      true,
    ),
    fill: explainAttribute(
      "Fill",
      grid.map((row) => row.map((c) => c.fill)),
      FILLS,
      (v) => String(v),
      false,
    ),
    rotation: explainAttribute(
      "Rotation",
      grid.map((row) => row.map((c) => canonicalRotation(c.shape, c.rotation))),
      [0, 90, 180, 270] as Rotation[],
      (v) => `${v}°`,
      true,
    ),
  };
}

interface FamilyAssignment {
  shape: FamilyName | null;
  count: FamilyName | null;
  fill: FamilyName | null;
  rotation: FamilyName | null;
}

/**
 * Pick a rule family per attribute given the tier and active keys.
 * Inactive attributes get `null` (constant). Implements the per-tier
 * difficulty curve described in `generateOnce`.
 */
function assignFamilies(
  rng: () => number,
  activeKeys: ReadonlySet<AttributeKey>,
  tier: 1 | 2 | 3 | 4,
): FamilyAssignment {
  const out: FamilyAssignment = {
    shape: null,
    count: null,
    fill: null,
    rotation: null,
  };
  const active = (["shape", "count", "fill", "rotation"] as AttributeKey[]).filter(
    (k) => activeKeys.has(k),
  );

  if (tier <= 2) {
    for (const k of active) out[k] = "progression";
    return out;
  }

  if (tier === 3) {
    // One active attribute uses a non-progression family if any are eligible.
    const upgradeIdx = Math.floor(rng() * active.length);
    for (let i = 0; i < active.length; i++) {
      const k = active[i]!;
      if (i === upgradeIdx) {
        const nonProg = FAMILIES_BY_ATTR[k].filter((f) => f !== "progression");
        out[k] = nonProg.length > 0
          ? nonProg[Math.floor(rng() * nonProg.length)]!
          : "progression";
      } else {
        out[k] = "progression";
      }
    }
    return out;
  }

  // Tier 4: assign families freely from each attribute's full set, then
  // *enforce* that at least two attributes draw from distinct family groups.
  // Retry the assignment up to a small bound; very rarely fails.
  for (let attempt = 0; attempt < 8; attempt++) {
    const trial: FamilyAssignment = {
      shape: null,
      count: null,
      fill: null,
      rotation: null,
    };
    for (const k of active) {
      const fams = FAMILIES_BY_ATTR[k];
      trial[k] = fams[Math.floor(rng() * fams.length)]!;
    }
    const groups = new Set(
      active.map((k) => familyGroup(trial[k] as FamilyName)),
    );
    if (groups.size >= 2) return trial;
  }
  // Fallback: deterministically place an arithmetic-like family if available.
  for (const k of active) {
    const fams = FAMILIES_BY_ATTR[k].filter((f) => f !== "progression");
    out[k] = fams.length > 0 ? fams[0]! : "progression";
  }
  // Ensure at least one is progression to guarantee mixed groups when possible.
  if (active.length > 1) out[active[0]!] = "progression";
  return out;
}

function generateOnce(
  options: MatrixGeneratorOptions,
  seed: string,
): MatrixItem | null {
  const rng = seedrandom(seed);
  const { tier } = options;

  // Pick which `tier` attributes are active.
  const allKeys: AttributeKey[] = ["shape", "count", "fill", "rotation"];
  const activeKeys = new Set<AttributeKey>(pickFromShuffle(rng, allKeys, tier));

  // Assign a rule family per active attribute.
  //   • tiers 1–2: every active attribute uses the Latin-square "progression"
  //     family (preserves the original easy/medium feel).
  //   • tier 3: one randomly-chosen active attribute uses a non-progression
  //     family (setXor or arithmetic), the rest stay on progression. This
  //     introduces "distribution-of-three" / arithmetic reasoning at the
  //     middle difficulty.
  //   • tier 4: at least two active attributes must use families from *two
  //     different family groups* (e.g. one progression, one arithmetic; or one
  //     setXor, one arithmetic). This forces the test-taker to switch
  //     reasoning *kinds* mid-item — the difference between "wide" and
  //     "deep" difficulty.
  const families = assignFamilies(rng, activeKeys, tier);

  const shapePlan = planForAttribute(rng, SHAPES, families.shape);
  const countPlan = planForAttribute(rng, COUNT_DOMAIN, families.count);
  const fillPlan = planForAttribute(rng, FILLS, families.fill);
  const rotationPlan = planForAttribute(rng, ROTATIONS, families.rotation);

  const grid: CellAttrs[][] = [];
  for (let row = 0; row < 3; row++) {
    const r: CellAttrs[] = [];
    for (let col = 0; col < 3; col++) {
      r.push({
        shape: shapePlan.cell(row, col),
        count: countPlan.cell(row, col),
        fill: fillPlan.cell(row, col),
        rotation: rotationPlan.cell(row, col),
      });
    }
    grid.push(r);
  }

  const answer = grid[2]![2]!;

  // Distractor pool: perturb 1..tier attributes of the answer. The "active"
  // attributes are the ones the rule cares about, so flipping them gives the
  // strongest distractors. We also include some completely-other-cell tricks.
  const distractors = buildDistractors(rng, answer, activeKeys);
  if (distractors.length < 7) return null;

  const options8: CellAttrs[] = [answer, ...distractors.slice(0, 7)];

  // Final visual-uniqueness guard: if any distractor would render the same
  // as the answer or another distractor, reject the item and let the caller
  // retry with a new seed. buildDistractors already dedupes by visualKey,
  // but defense-in-depth is cheap here.
  const visualSeen = new Set<string>();
  for (const o of options8) {
    const k = visualKey(o);
    if (visualSeen.has(k)) return null;
    visualSeen.add(k);
  }

  // Rule-solvability guard: reject items that are unsolvable, where the
  // answer doesn't fit the inferred rule, or where another option also fits.
  if (rejectionReason(grid, options8, answer) !== null) return null;

  // Shuffle the answer position.
  for (let i = options8.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = options8[i]!;
    options8[i] = options8[j]!;
    options8[j] = tmp;
  }
  const answerIndex = options8.findIndex((o) => attrsEqual(o, answer));

  return {
    grid,
    answer,
    options: options8,
    answerIndex,
    difficultyB: tierToB(tier),
    tier,
    seed,
  };
}

function buildDistractors(
  rng: () => number,
  answer: CellAttrs,
  activeKeys: ReadonlySet<AttributeKey>,
): CellAttrs[] {
  const out: CellAttrs[] = [];
  // Dedupe by *visual* fingerprint, not raw attribute equality, so we never
  // emit two options that look identical on screen.
  const seen = new Set<string>();
  seen.add(visualKey(answer));

  const candidates: CellAttrs[] = [];

  // Single-attribute flips on every attribute.
  for (const key of ["shape", "count", "fill", "rotation"] as AttributeKey[]) {
    const alts = altValues(answer, key);
    for (const alt of alts) {
      candidates.push({ ...answer, [key]: alt });
    }
  }

  // Two-attribute flips (active keys preferred, harder distractors).
  const activeArr = [...activeKeys];
  for (let i = 0; i < activeArr.length; i++) {
    for (let j = i + 1; j < activeArr.length; j++) {
      const k1 = activeArr[i]!;
      const k2 = activeArr[j]!;
      const alts1 = altValues(answer, k1);
      const alts2 = altValues(answer, k2);
      for (const a of alts1) {
        for (const b of alts2) {
          candidates.push({ ...answer, [k1]: a, [k2]: b });
        }
      }
    }
  }

  // Off-by-one neighbors on numeric attributes — particularly tempting wrong
  // answers when the rule is arithmetic (answer = op(operands), and a tester
  // gets the operation right but miscounts by one).
  for (const off of [-1, 1]) {
    const cIdx = COUNT_DOMAIN.indexOf(answer.count);
    const cNew = COUNT_DOMAIN[(cIdx + off + COUNT_DOMAIN.length) % COUNT_DOMAIN.length];
    if (cNew !== undefined && cNew !== answer.count) {
      candidates.push({ ...answer, count: cNew });
    }
    const rIdx = ROTATIONS.indexOf(answer.rotation);
    const rNew = ROTATIONS[(rIdx + off + ROTATIONS.length) % ROTATIONS.length];
    if (rNew !== undefined && rNew !== answer.rotation) {
      candidates.push({ ...answer, rotation: rNew });
    }
  }

  // Shuffle and take 7 visually-unique candidates.
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = candidates[i]!;
    candidates[i] = candidates[j]!;
    candidates[j] = tmp;
  }

  for (const c of candidates) {
    const key = visualKey(c);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
    if (out.length >= 7) break;
  }
  return out;
}

function altValues(answer: CellAttrs, key: AttributeKey): CellAttrs[AttributeKey][] {
  if (key === "shape") return SHAPES.filter((s) => s !== answer.shape);
  if (key === "count") return COUNT_DOMAIN.filter((c) => c !== answer.count);
  if (key === "fill") return FILLS.filter((f) => f !== answer.fill);
  return ROTATIONS.filter((r) => r !== answer.rotation);
}

// ─── Public entry point ─────────────────────────────────────────────────────

/**
 * Generate a matrix item. Always returns a verified-unique item; retries
 * internally up to `maxAttempts` times with derived seeds.
 */
export function generateMatrixItem(
  options: MatrixGeneratorOptions,
  maxAttempts = 64,
): MatrixItem {
  const baseSeed = options.seed ?? Math.random().toString(36).slice(2);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const seed = `${baseSeed}:${attempt}`;
    const item = generateOnce(options, seed);
    if (item) return item;
  }
  throw new Error(
    `generateMatrixItem: failed to produce a valid item after ${maxAttempts} attempts`,
  );
}
