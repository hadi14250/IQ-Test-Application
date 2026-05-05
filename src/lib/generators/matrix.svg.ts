// SVG rendering for matrix items.
//
// Both the 3×3 grid (with bottom-right masked as a question mark) and the
// individual option tiles render through the same `cellSvg` primitive, so
// the visual language is consistent.
//
// Color treatment: each shape kind has a coordinated accent color (see
// `SHAPE_COLORS`). The fill mode (solid / outline / hatched) modulates that
// hue. Strokes always use the shape's hue, never neutral white — this gives
// the puzzles visual weight without sacrificing rule legibility.

import type { CellAttrs } from "./matrix";

const FG_MUTED = "#9ea0a6";
const BG = "transparent";
const STROKE = 2.25;

const SHAPE_COLORS: Record<CellAttrs["shape"], string> = {
  circle: "#6fd3d6",
  square: "#b58df5",
  triangle: "#f0b870",
  diamond: "#82c98a",
  hexagon: "#e07a9d",
};

export interface RenderOptions {
  /** Pixel size of one cell. */
  cellSize?: number;
}

export function renderMatrixGridSVG(
  grid: CellAttrs[][],
  options: RenderOptions = {},
): string {
  const cellSize = options.cellSize ?? 96;
  // Cells share borders inside a single bordered table — no per-cell drop
  // shadows or floating tiles. This makes "row" and "column" obvious at a
  // glance and prevents the user from grouping cells across columns by
  // accident.
  const total = cellSize * 3;
  const OUTER_STROKE = "rgba(245,245,247,0.55)";
  const INNER_STROKE = "rgba(245,245,247,0.18)";
  const MISSING_BG = "rgba(111,211,214,0.06)";
  const MISSING_STROKE = "rgba(111,211,214,0.7)";

  const cells: string[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const isMissing = row === 2 && col === 2;
      const x = col * cellSize;
      const y = row * cellSize;
      const inner = isMissing
        ? questionMarkSvg(cellSize)
        : cellSvgInner(grid[row]![col]!, cellSize);
      // Cells share borders, so we only fill backgrounds for the missing cell.
      const bg = isMissing
        ? `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" fill="${MISSING_BG}"/>`
        : "";
      cells.push(`${bg}<g transform="translate(${x} ${y})">${inner}</g>`);
    }
  }

  // Inner grid lines (two vertical, two horizontal).
  const gridLines = [
    `<line x1="${cellSize}" y1="0" x2="${cellSize}" y2="${total}" stroke="${INNER_STROKE}" stroke-width="1"/>`,
    `<line x1="${cellSize * 2}" y1="0" x2="${cellSize * 2}" y2="${total}" stroke="${INNER_STROKE}" stroke-width="1"/>`,
    `<line x1="0" y1="${cellSize}" x2="${total}" y2="${cellSize}" stroke="${INNER_STROKE}" stroke-width="1"/>`,
    `<line x1="0" y1="${cellSize * 2}" x2="${total}" y2="${cellSize * 2}" stroke="${INNER_STROKE}" stroke-width="1"/>`,
  ].join("");

  // Stronger outline around the missing cell so it visually pops as the
  // "answer goes here" slot.
  const missingHighlight = `<rect x="${cellSize * 2 + 0.5}" y="${cellSize * 2 + 0.5}" width="${cellSize - 1}" height="${cellSize - 1}" fill="none" stroke="${MISSING_STROKE}" stroke-width="1.5"/>`;

  // Outer table border.
  const outer = `<rect x="0.5" y="0.5" width="${total - 1}" height="${total - 1}" rx="4" fill="none" stroke="${OUTER_STROKE}" stroke-width="1.5"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="100%" role="img" aria-label="Matrix reasoning grid; the bottom-right cell is missing.">${inlineHatchDefs()}${cells.join("")}${gridLines}${missingHighlight}${outer}</svg>`;
}

export function renderOptionTileSVG(
  attrs: CellAttrs,
  options: RenderOptions = {},
): string {
  const cellSize = options.cellSize ?? 80;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cellSize} ${cellSize}" width="100%" role="img" aria-label="Answer choice"><rect width="${cellSize}" height="${cellSize}" rx="6" fill="${BG}"/>${inlineHatchDefs()}${cellSvgInner(attrs, cellSize)}</svg>`;
}

// ─── Internals ──────────────────────────────────────────────────────────────

function questionMarkSvg(size: number): string {
  const cx = size / 2;
  return `<text x="${cx}" y="${cx + 14}" text-anchor="middle" font-size="42" font-weight="300" fill="rgba(111,211,214,0.7)" font-family="ui-sans-serif,system-ui">?</text>`;
}

function cellSvgInner(attrs: CellAttrs, size: number): string {
  // Layout count copies in a row with consistent padding.
  const pad = size * 0.12;
  const inner = size - pad * 2;
  const slot = inner / attrs.count;
  const shapeSize = Math.min(slot * 0.85, size * 0.5);

  const parts: string[] = [];
  for (let i = 0; i < attrs.count; i++) {
    const slotCx = pad + slot * (i + 0.5);
    const cy = size / 2;
    parts.push(
      `<g transform="translate(${slotCx} ${cy}) rotate(${attrs.rotation})">${shapePath(attrs, shapeSize)}</g>`,
    );
  }
  return parts.join("");
}

function shapePath(attrs: CellAttrs, s: number): string {
  const color = SHAPE_COLORS[attrs.shape];
  const fillStr = fillAttr(attrs.fill, attrs.shape, color);
  const strokeStr = `stroke="${color}" stroke-width="${STROKE}" stroke-linejoin="round"`;

  switch (attrs.shape) {
    case "circle":
      return `<circle r="${s / 2}" ${fillStr} ${strokeStr}/>`;
    case "square":
      return `<rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" rx="3" ${fillStr} ${strokeStr}/>`;
    case "triangle": {
      const h = (s * Math.sqrt(3)) / 2;
      const pts = `0,${-h / 2} ${s / 2},${h / 2} ${-s / 2},${h / 2}`;
      return `<polygon points="${pts}" ${fillStr} ${strokeStr}/>`;
    }
    case "diamond": {
      const pts = `0,${-s / 2} ${s / 2},0 0,${s / 2} ${-s / 2},0`;
      return `<polygon points="${pts}" ${fillStr} ${strokeStr}/>`;
    }
    case "hexagon": {
      const pts: string[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i + Math.PI / 6;
        pts.push(`${(Math.cos(a) * s) / 2},${(Math.sin(a) * s) / 2}`);
      }
      return `<polygon points="${pts.join(" ")}" ${fillStr} ${strokeStr}/>`;
    }
  }
}

function fillAttr(
  fill: CellAttrs["fill"],
  shape: CellAttrs["shape"],
  color: string,
): string {
  switch (fill) {
    case "solid":
      // Slight transparency so the colored stroke still reads against the fill.
      return `fill="${color}" fill-opacity="0.85"`;
    case "outline":
      return `fill="none"`;
    case "hatched":
      return `fill="url(#hatch-${shape})"`;
  }
}

/**
 * Inline `<defs>` for hatched fills, embedded in every item SVG so the
 * patterns are local to that SVG's viewBox. Cross-document fill references
 * (`url(#hatch-*)` pointing at a separate hidden SVG) are unreliable across
 * browsers — Safari + some Chrome versions fail to resolve them, and even
 * when they do, `userSpaceOnUse` coords get applied at the *root* SVG's
 * scale, which makes the hatch invisible at item-tile sizes.
 *
 * The legacy `hatchDefsSVG()` export is kept as a no-op for any caller still
 * wiring it into the page layout.
 */
function inlineHatchDefs(): string {
  // Tile size 3 (was 6) produces enough stripes inside small shapes (triangles,
  // diamonds, hexagons) to read as a hatched pattern rather than a single line.
  // Stroke width 1 keeps it from looking solid on large square fills.
  const defs = (Object.keys(SHAPE_COLORS) as Array<CellAttrs["shape"]>)
    .map((s) => {
      const c = SHAPE_COLORS[s];
      return `<pattern id="hatch-${s}" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="3" stroke="${c}" stroke-width="1"/></pattern>`;
    })
    .join("");
  return `<defs>${defs}</defs>`;
}

/** Kept for backwards compatibility — no longer required, but harmless. */
export function hatchDefsSVG(): string {
  return "";
}
