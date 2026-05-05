// Mental rotation generator (SVG-based, mobile-friendly).
//
// Tiers 1–2: present a cell-grid shape (4-cell tetromino) as the reference;
// the test-taker picks which of 4 options is a pure rotation of the reference.
// Distractors are the same shape mirrored, then rotated — visually plausible
// but the "wrong handedness." A mental rotator working in 3D cannot produce
// a mirror image by rotation alone.
//
// Tiers 3–4: same task with 5-cell pentominoes (more cells = harder to track
// orientation under rotation).
//
// Tier 4 additionally introduces a *two-step transformation*: the prompt
// asks the user to "rotate by X, then mirror across vertical." The correct
// answer is the shape under that two-step transformation; distractors include
// the rotation-only result (the trap if you forget to mirror) and the
// mirror-only result (the trap if you forget to rotate).

import seedrandom from "seedrandom";

export interface CellShape {
  cells: Array<[number, number]>; // [col, row], 0..3
}

export type Rotation = 0 | 90 | 180 | 270;

/** Tier-4 only: the two-step transformation the user is asked to apply. */
export interface TwoStepTransform {
  /** Apply this rotation first. */
  rotation: Rotation;
  /** Then mirror across the vertical axis (left↔right). */
  mirrorAfter: boolean;
}

export interface MentalRotationItem {
  reference: CellShape;
  options: Array<{ shape: CellShape; rotation: Rotation; mirrored: boolean }>;
  answerIndex: number;
  difficultyB: number;
  tier: 1 | 2 | 3 | 4;
  seed: string;
  /** Tier-4 items pose a two-step transformation; lower tiers are pure rotation. */
  transform?: TwoStepTransform;
}

// All asymmetric tetrominoes (no mirror symmetry → mental rotation has a
// well-defined "correct" answer distinct from any mirror). L, J, S, Z, T.
// (T has rotational symmetry under 90° increments? No — T at 0° points up,
// at 90° points right, etc. — these are all visually distinct.) The square
// (O-tetromino) is excluded because all four rotations look identical.
const TEMPLATES_4: CellShape[] = [
  // L-shape
  { cells: [[0, 0], [0, 1], [0, 2], [1, 2]] },
  // J-shape (mirror of L)
  { cells: [[1, 0], [1, 1], [1, 2], [0, 2]] },
  // T-shape
  { cells: [[0, 0], [1, 0], [2, 0], [1, 1]] },
  // Z-shape
  { cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  // S-shape (mirror of Z)
  { cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
];

// Asymmetric pentominoes. We use the standard pentomino names where
// applicable. The ones with mirror symmetry (I, X, T, U, V, W) are excluded;
// those with rotational symmetry that collapses 4 rotations to 1 or 2 are
// also excluded. That leaves the chiral pentominoes (F, L, N, P, Y, Z).
// Each comes in two enantiomers (F/F', L/J, N/N', P/Q, Y/Y', Z/S),
// so we list both per pair.
const TEMPLATES_5: CellShape[] = [
  // F
  { cells: [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]] },
  // F' (mirror of F)
  { cells: [[0, 0], [1, 0], [1, 1], [2, 1], [1, 2]] },
  // L
  { cells: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]] },
  // J (mirror of L)
  { cells: [[1, 0], [1, 1], [1, 2], [1, 3], [0, 3]] },
  // N
  { cells: [[1, 0], [1, 1], [0, 1], [0, 2], [0, 3]] },
  // N' (mirror of N)
  { cells: [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3]] },
  // P
  { cells: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]] },
  // Q (mirror of P)
  { cells: [[0, 0], [1, 0], [0, 1], [1, 1], [1, 2]] },
  // Y
  { cells: [[1, 0], [0, 1], [1, 1], [1, 2], [1, 3]] },
  // Y' (mirror of Y)
  { cells: [[0, 0], [0, 1], [1, 1], [0, 2], [0, 3]] },
  // Z (5-cell)
  { cells: [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2]] },
  // S (mirror of Z, 5-cell)
  { cells: [[1, 0], [2, 0], [1, 1], [0, 2], [1, 2]] },
];

function tierToB(tier: 1 | 2 | 3 | 4): number {
  return [-1.0, -0.2, 0.6, 1.4][tier - 1]!;
}

function rotate(shape: CellShape, deg: Rotation): CellShape {
  // Rotate around (1.5, 1.5) on a 4×4 grid.
  const cells = shape.cells.map(([x, y]) => {
    switch (deg) {
      case 0:
        return [x, y] as [number, number];
      case 90:
        return [3 - y, x] as [number, number];
      case 180:
        return [3 - x, 3 - y] as [number, number];
      case 270:
        return [y, 3 - x] as [number, number];
    }
  });
  return { cells: normalize(cells) };
}

function mirror(shape: CellShape): CellShape {
  return { cells: normalize(shape.cells.map(([x, y]) => [3 - x, y])) };
}

function normalize(cells: Array<[number, number]>): Array<[number, number]> {
  // Translate so min cell is at (0,0). Sort for stable equality.
  let minX = Infinity;
  let minY = Infinity;
  for (const [x, y] of cells) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
  }
  return cells
    .map(([x, y]) => [x - minX, y - minY] as [number, number])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

function shapeEqual(a: CellShape, b: CellShape): boolean {
  if (a.cells.length !== b.cells.length) return false;
  return a.cells.every((c, i) => c[0] === b.cells[i]![0] && c[1] === b.cells[i]![1]);
}

/**
 * Determine if `candidate` is a pure rotation of `reference` (no mirror).
 * If yes, return the rotation that produces it. Otherwise null.
 */
function findRotation(
  reference: CellShape,
  candidate: CellShape,
): Rotation | null {
  const refN: CellShape = { cells: normalize(reference.cells) };
  const candN: CellShape = { cells: normalize(candidate.cells) };
  for (const r of [0, 90, 180, 270] as Rotation[]) {
    if (shapeEqual(rotate(refN, r), candN)) return r;
  }
  return null;
}

export interface MentalRotationOptions {
  tier: 1 | 2 | 3 | 4;
  seed?: string;
}

function templatesForTier(tier: 1 | 2 | 3 | 4): CellShape[] {
  return tier <= 2 ? TEMPLATES_4 : TEMPLATES_5;
}

export function generateMentalRotationItem(
  options: MentalRotationOptions,
  maxAttempts = 32,
): MentalRotationItem {
  const baseSeed = options.seed ?? Math.random().toString(36).slice(2);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const seed = `${baseSeed}:${attempt}`;
    const rng = seedrandom(seed);
    const pool = templatesForTier(options.tier);
    const ref = pool[Math.floor(rng() * pool.length)]!;
    const refN: CellShape = { cells: normalize(ref.cells) };

    // Skip shapes that are mirror-symmetric (would make the task ambiguous).
    if (shapeEqual({ cells: normalize(mirror(refN).cells) }, refN)) continue;

    const item =
      options.tier === 4
        ? buildTwoStepItem(refN, rng, options.tier, seed)
        : buildSingleStepItem(refN, rng, options.tier, seed);
    if (item) return item;
  }
  throw new Error("generateMentalRotationItem: failed to produce a valid item");
}

/**
 * Tiers 1–3: pick a rotation, the correct option is the rotated reference,
 * and the three distractors are the mirror at three different rotations.
 */
function buildSingleStepItem(
  refN: CellShape,
  rng: () => number,
  tier: 1 | 2 | 3 | 4,
  seed: string,
): MentalRotationItem | null {
  const correctRot: Rotation = ([90, 180, 270] as Rotation[])[
    Math.floor(rng() * 3)
  ]!;
  const correct = rotate(refN, correctRot);

  const mirrored = mirror(refN);
  const distractorRotations: Rotation[] = [];
  for (const r of [0, 90, 180, 270] as Rotation[]) {
    if (distractorRotations.length >= 3) break;
    const mr = rotate(mirrored, r);
    if (shapeEqual(mr, correct)) continue;
    distractorRotations.push(r);
  }
  if (distractorRotations.length < 3) return null;

  const opts = [
    { shape: correct, rotation: correctRot, mirrored: false },
    ...distractorRotations.map((r) => ({
      shape: rotate(mirrored, r),
      rotation: r,
      mirrored: true,
    })),
  ];
  shuffle(opts, rng);
  const answerIndex = opts.findIndex(
    (o) => !o.mirrored && findRotation(refN, o.shape) !== null,
  );
  if (answerIndex === -1) return null;

  return {
    reference: refN,
    options: opts,
    answerIndex,
    difficultyB: tierToB(tier),
    tier,
    seed,
  };
}

/**
 * Tier 4: pose a two-step transformation ("rotate by X, then mirror across
 * vertical"). The correct answer is the shape under that *exact* sequence.
 * Distractors:
 *   • rotation-only (forgot to mirror)
 *   • mirror-only (forgot to rotate)
 *   • mirror-then-rotate (got the order wrong — produces a different shape
 *     in general because mirror and rotation don't commute for chiral shapes)
 */
function buildTwoStepItem(
  refN: CellShape,
  rng: () => number,
  tier: 1 | 2 | 3 | 4,
  seed: string,
): MentalRotationItem | null {
  const transformRot: Rotation = ([90, 180, 270] as Rotation[])[
    Math.floor(rng() * 3)
  ]!;
  // mirrorAfter is always true on tier 4 — the whole point is the user has
  // to do the second step. (If we sometimes set it false, the task becomes
  // tier-3-equivalent at random.)
  const mirrorAfter = true;

  // Correct = rotate first, then mirror across vertical.
  const rotated = rotate(refN, transformRot);
  const correct = mirror(rotated);

  // Distractors:
  //   D1: rotate-only — forgot the mirror
  //   D2: mirror-only — forgot the rotation
  //   D3: mirror-first then rotate — wrong order
  const d1 = rotated;
  const d2 = mirror(refN);
  const mirrorFirst = mirror(refN);
  const d3 = rotate(mirrorFirst, transformRot);

  // Every distractor must differ from the correct answer.
  if (
    shapeEqual(correct, d1) ||
    shapeEqual(correct, d2) ||
    shapeEqual(correct, d3)
  ) {
    return null;
  }
  // And distractors must differ from each other.
  if (shapeEqual(d1, d2) || shapeEqual(d1, d3) || shapeEqual(d2, d3)) {
    return null;
  }

  const opts = [
    { shape: correct, rotation: transformRot, mirrored: true },
    { shape: d1, rotation: transformRot, mirrored: false },
    { shape: d2, rotation: 0 as Rotation, mirrored: true },
    { shape: d3, rotation: transformRot, mirrored: true },
  ];
  shuffle(opts, rng);
  const answerIndex = opts.findIndex((o) => shapeEqual(o.shape, correct));
  if (answerIndex === -1) return null;

  return {
    reference: refN,
    options: opts,
    answerIndex,
    difficultyB: tierToB(tier),
    tier,
    seed,
    transform: { rotation: transformRot, mirrorAfter },
  };
}

function shuffle<T>(arr: T[], rng: () => number): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
}

export const _internals = { rotate, mirror, findRotation, shapeEqual };
