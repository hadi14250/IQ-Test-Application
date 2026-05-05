// Spatial subtest renderers.
//
// renderPaperFolded(folds, punchedAt[]) → SVG of the folded paper with holes.
//   Renders the active region (which may be triangular after a diagonal fold)
//   using the same applyFolds() the generator uses, so the visual perfectly
//   reflects the underlying logic.
// renderPaperUnfolded(holes) → SVG of a 4×4 square with N holes.
// renderShape(cells) → SVG of a tetromino-like shape on a 4×4 grid.

import { applyFolds, type Fold } from "./paperFolding";
import type { CellShape } from "./mentalRotation";

const FG = "#f5f5f7";
const FG_MUTED = "#9ea0a6";
const ACCENT = "#6fd3d6";
const SIZE = 120;
const PAD = 6;
const GRID = 4;
const CELL = (SIZE - PAD * 2) / GRID;

function px(x: number) {
  return PAD + x * CELL;
}

export function renderPaperFolded(
  folds: Fold[],
  punchedAt: Array<{ x: number; y: number }>,
): string {
  const { activeCells } = applyFolds(folds);
  const activeKey = (c: { x: number; y: number }) => `${c.x},${c.y}`;
  const activeSet = new Set(activeCells.map(activeKey));

  // Render the active region as a union of filled cells. This handles
  // triangular regions from diagonal folds correctly.
  const activeRects = activeCells
    .map(
      (c) =>
        `<rect x="${px(c.x)}" y="${px(c.y)}" width="${CELL}" height="${CELL}" fill="${FG}" fill-opacity="0.08"/>`,
    )
    .join("");

  // Outline only the *boundary* edges of the active region. For each active
  // cell, draw an edge on each side that faces a non-active neighbor (or the
  // grid boundary).
  const edges: string[] = [];
  for (const c of activeCells) {
    const x = px(c.x);
    const y = px(c.y);
    const has = (dx: number, dy: number) =>
      activeSet.has(activeKey({ x: c.x + dx, y: c.y + dy }));
    if (!has(0, -1))
      edges.push(`<line x1="${x}" y1="${y}" x2="${x + CELL}" y2="${y}" stroke="${FG}" stroke-width="1.5"/>`);
    if (!has(0, 1))
      edges.push(`<line x1="${x}" y1="${y + CELL}" x2="${x + CELL}" y2="${y + CELL}" stroke="${FG}" stroke-width="1.5"/>`);
    if (!has(-1, 0))
      edges.push(`<line x1="${x}" y1="${y}" x2="${x}" y2="${y + CELL}" stroke="${FG}" stroke-width="1.5"/>`);
    if (!has(1, 0))
      edges.push(`<line x1="${x + CELL}" y1="${y}" x2="${x + CELL}" y2="${y + CELL}" stroke="${FG}" stroke-width="1.5"/>`);
  }

  // Holes (one circle per punch).
  const holes = punchedAt
    .map(
      (p) =>
        `<circle cx="${px(p.x) + CELL / 2}" cy="${px(p.y) + CELL / 2}" r="${CELL * 0.18}" fill="${ACCENT}"/>`,
    )
    .join("");

  const punchCount = punchedAt.length;
  const label =
    punchCount === 1
      ? "Folded paper with one hole"
      : `Folded paper with ${punchCount} holes`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="100%" role="img" aria-label="${label}">
  <rect x="${PAD}" y="${PAD}" width="${SIZE - PAD * 2}" height="${SIZE - PAD * 2}" rx="2" fill="none" stroke="${FG_MUTED}" stroke-opacity="0.3" stroke-dasharray="2 4"/>
  ${activeRects}
  ${edges.join("")}
  ${holes}
</svg>`;
}

export function renderPaperUnfolded(
  holes: Array<{ x: number; y: number }>,
): string {
  const dots = holes
    .map(
      (h) =>
        `<circle cx="${px(h.x) + CELL / 2}" cy="${px(h.y) + CELL / 2}" r="${
          CELL * 0.18
        }" fill="${ACCENT}"/>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="100%" role="img" aria-label="Unfolded paper option">
  <rect x="${PAD}" y="${PAD}" width="${SIZE - PAD * 2}" height="${SIZE - PAD * 2}" rx="2" fill="none" stroke="${FG}" stroke-width="1.5"/>
  ${dots}
</svg>`;
}

export function renderShape(shape: CellShape): string {
  // Render each cell as a faux-isometric "block" with three faces. The cells
  // are sorted back-to-front (high y first, low x first within row) so blocks
  // occlude correctly. Cell positions are unchanged — the rotation logic in
  // mentalRotation.ts still operates on the same grid coordinates.
  const FACE_TOP = "#bfe6e7"; // lighter than accent
  const FACE_RIGHT = "#5fb4b7"; // medium
  const FACE_FRONT = "#3f8488"; // darker
  const STROKE = "#0a0a0b";

  const sorted = shape.cells
    .slice()
    .sort((a, b) => b[1] - a[1] || a[0] - b[0]);

  const blocks = sorted
    .map(([gx, gy]) => {
      const x = px(gx);
      const y = px(gy);
      const c = CELL;
      const d = c * 0.28; // depth offset
      // front face
      const front = `<polygon points="${x},${y} ${x + c},${y} ${x + c},${y + c} ${x},${y + c}" fill="${FACE_FRONT}" stroke="${STROKE}" stroke-width="0.6"/>`;
      // top face: shift up-right by (d, -d)
      const top = `<polygon points="${x},${y} ${x + d},${y - d} ${x + c + d},${y - d} ${x + c},${y}" fill="${FACE_TOP}" stroke="${STROKE}" stroke-width="0.6"/>`;
      // right face
      const right = `<polygon points="${x + c},${y} ${x + c + d},${y - d} ${x + c + d},${y + c - d} ${x + c},${y + c}" fill="${FACE_RIGHT}" stroke="${STROKE}" stroke-width="0.6"/>`;
      return top + right + front;
    })
    .join("");

  // Slightly larger viewBox to give the depth offset room without clipping.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -8 ${SIZE + 16} ${SIZE + 16}" width="100%" role="img" aria-label="3D shape">${blocks}</svg>`;
}
