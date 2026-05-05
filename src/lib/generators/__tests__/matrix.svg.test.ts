import { describe, expect, it } from "vitest";
import { generateMatrixItem } from "../matrix";
import {
  hatchDefsSVG,
  renderMatrixGridSVG,
  renderOptionTileSVG,
} from "../matrix.svg";

describe("renderMatrixGridSVG", () => {
  it("produces well-formed SVG with viewBox and aria-label", () => {
    const item = generateMatrixItem({ tier: 2, seed: "svg-grid-1" });
    const svg = renderMatrixGridSVG(item.grid);
    expect(svg).toMatch(/^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(svg).toMatch(/viewBox="0 0 \d+ \d+"/);
    expect(svg).toMatch(/aria-label=/);
    expect(svg).toMatch(/<\/svg>$/);
  });

  it("masks the bottom-right cell with a question mark", () => {
    const item = generateMatrixItem({ tier: 1, seed: "svg-grid-2" });
    const svg = renderMatrixGridSVG(item.grid);
    expect(svg).toMatch(/>\?</);
  });
});

describe("renderOptionTileSVG", () => {
  it("renders each option as standalone SVG", () => {
    const item = generateMatrixItem({ tier: 3, seed: "svg-opt-1" });
    for (const option of item.options) {
      const svg = renderOptionTileSVG(option);
      expect(svg).toMatch(/^<svg/);
      expect(svg).toMatch(/<\/svg>$/);
    }
  });
});

describe("hatched fill defs are inlined into every item SVG", () => {
  // Hatch defs used to live in a hidden top-of-page SVG, but cross-document
  // url(#hatch-*) refs render unreliably in Safari. The defs are now embedded
  // in every item SVG so the patterns are scoped to that SVG's viewBox.
  it("embeds pattern defs for every shape in the grid SVG", () => {
    const item = generateMatrixItem({ tier: 4, seed: "hatch-1" });
    const svg = renderMatrixGridSVG(item.grid);
    for (const shape of ["circle", "square", "triangle", "diamond", "hexagon"]) {
      expect(svg).toContain(`hatch-${shape}`);
    }
  });

  it("embeds pattern defs in option tiles too", () => {
    const item = generateMatrixItem({ tier: 4, seed: "hatch-2" });
    const svg = renderOptionTileSVG(item.options[0]!);
    for (const shape of ["circle", "square", "triangle", "diamond", "hexagon"]) {
      expect(svg).toContain(`hatch-${shape}`);
    }
  });

  it("hatchDefsSVG is now a no-op (kept for backwards compat)", () => {
    expect(hatchDefsSVG()).toBe("");
  });
});
