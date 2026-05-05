// Practice items — unscored, no DB. Two per subtest, low difficulty, with
// feedback shown after each answer. Generated server-side and embedded into
// the intro page so the client can re-render via the same components used
// for the live test.

import { SubtestType } from "@prisma/client";
import { generateMatrixItem } from "@/lib/generators/matrix";
import {
  hatchDefsSVG,
  renderMatrixGridSVG,
  renderOptionTileSVG,
} from "@/lib/generators/matrix.svg";
import { generateNumericalItem } from "@/lib/generators/numerical";
import { generatePaperFoldingItem } from "@/lib/generators/paperFolding";
import { generateMentalRotationItem } from "@/lib/generators/mentalRotation";
import {
  renderPaperFolded,
  renderPaperUnfolded,
  renderShape,
} from "@/lib/generators/spatial.svg";

export interface PracticeMatrix {
  kind: "MATRIX";
  gridSvg: string;
  optionSvgs: string[];
  correctIndex: number;
}
export interface PracticeNumerical {
  kind: "NUMERICAL";
  visible: number[];
  options: number[];
  correctIndex: number;
}
export interface PracticeVerbal {
  kind: "VERBAL";
  subtype: "ANALOGY" | "ODD_ONE_OUT";
  stem: string;
  options: string[];
  correctIndex: number;
}
export interface PracticeSpatial {
  kind: "SPATIAL";
  variant: "PAPER_FOLDING" | "MENTAL_ROTATION";
  promptSvg: string;
  optionSvgs: string[];
  correctIndex: number;
}
export interface PracticeDigitSpan {
  kind: "DIGIT_SPAN";
  digits: number[];
  direction: "FORWARD" | "BACKWARD";
}
export interface PracticeSymbolMatching {
  kind: "SYMBOL_MATCHING";
  keyByDigit: string[];
  pair: { digit: number; symbol: string };
  isMatch: boolean;
}

export type PracticeItem =
  | PracticeMatrix
  | PracticeNumerical
  | PracticeVerbal
  | PracticeSpatial
  | PracticeDigitSpan
  | PracticeSymbolMatching;

export interface SubtestIntro {
  type: SubtestType;
  label: string;
  rules: string[];
  practice: PracticeItem[];
}

const VERBAL_PRACTICE: PracticeVerbal[] = [
  {
    kind: "VERBAL",
    subtype: "ANALOGY",
    stem: "BIRD is to FLY as FISH is to ___",
    options: ["Swim", "Walk", "Crawl", "Jump"],
    correctIndex: 0,
  },
  {
    kind: "VERBAL",
    subtype: "ODD_ONE_OUT",
    stem: "Which word does not belong?",
    options: ["Apple", "Pear", "Carrot", "Banana"],
    correctIndex: 2,
  },
];

export function buildIntro(type: SubtestType): SubtestIntro {
  switch (type) {
    case SubtestType.MATRIX:
      return {
        type,
        label: "Matrix Reasoning",
        rules: [
          "You'll see a 3×3 grid of shapes with the bottom-right cell missing.",
          "Pick the option that completes the pattern.",
          "18 items, ~25 minutes. The test adapts as you go.",
        ],
        practice: [matrixPractice("p1", 1), matrixPractice("p2", 1)],
      };
    case SubtestType.NUMERICAL:
      return {
        type,
        label: "Numerical Reasoning",
        rules: [
          "Continue the number series.",
          "15 items, ~12 minutes.",
        ],
        practice: [numericalPractice("p1", 1), numericalPractice("p2", 1)],
      };
    case SubtestType.VERBAL:
      return {
        type,
        label: "Verbal Reasoning",
        rules: [
          "Two task types: analogies and odd-one-out.",
          "15 items, ~10 minutes.",
        ],
        practice: VERBAL_PRACTICE,
      };
    case SubtestType.SPATIAL:
      return {
        type,
        label: "Spatial Reasoning",
        rules: [
          "Two task types: paper folding and mental rotation.",
          "12 items, ~10 minutes.",
        ],
        practice: [
          paperFoldingPractice("p1", 1),
          mentalRotationPractice("p2", 1),
        ],
      };
    case SubtestType.WORKING_MEMORY:
      return {
        type,
        label: "Working Memory",
        rules: [
          "First task: digit span. Memorize each digit as it appears, then type the sequence back.",
          "Second task: 2-back. Press MATCH when the current letter is the same as the one shown 2 steps earlier.",
        ],
        practice: [
          {
            kind: "DIGIT_SPAN",
            digits: [3, 7, 1],
            direction: "FORWARD",
          },
        ],
      };
    case SubtestType.PROCESSING_SPEED:
      return {
        type,
        label: "Processing Speed",
        rules: [
          "A key maps each digit (1–9) to a symbol.",
          "Decide whether each shown digit-symbol pair matches the key.",
          "90 seconds. Wrong answers subtract from your score, so don't guess.",
        ],
        practice: [
          symbolMatchingPractice("p1", true),
          symbolMatchingPractice("p2", false),
        ],
      };
  }
}

function matrixPractice(seed: string, tier: 1 | 2 | 3 | 4): PracticeMatrix {
  const item = generateMatrixItem({ tier, seed: `practice-matrix-${seed}` });
  return {
    kind: "MATRIX",
    gridSvg: renderMatrixGridSVG(item.grid),
    optionSvgs: item.options.map((o) => renderOptionTileSVG(o)),
    correctIndex: item.answerIndex,
  };
}

function numericalPractice(
  seed: string,
  tier: 1 | 2 | 3 | 4,
): PracticeNumerical {
  const item = generateNumericalItem({
    tier,
    seed: `practice-numerical-${seed}`,
  });
  return {
    kind: "NUMERICAL",
    visible: item.visible,
    options: item.options,
    correctIndex: item.answerIndex,
  };
}

function paperFoldingPractice(
  seed: string,
  tier: 1 | 2 | 3 | 4,
): PracticeSpatial {
  const item = generatePaperFoldingItem({
    tier,
    seed: `practice-pf-${seed}`,
  });
  return {
    kind: "SPATIAL",
    variant: "PAPER_FOLDING",
    promptSvg: renderPaperFolded(item.folds, item.punchedAt),
    optionSvgs: item.options.map((o) => renderPaperUnfolded(o)),
    correctIndex: item.answerIndex,
  };
}

function mentalRotationPractice(
  seed: string,
  tier: 1 | 2 | 3 | 4,
): PracticeSpatial {
  const item = generateMentalRotationItem({
    tier,
    seed: `practice-mr-${seed}`,
  });
  return {
    kind: "SPATIAL",
    variant: "MENTAL_ROTATION",
    promptSvg: renderShape(item.reference),
    optionSvgs: item.options.map((o) => renderShape(o.shape)),
    correctIndex: item.answerIndex,
  };
}

function symbolMatchingPractice(
  _seed: string,
  isMatch: boolean,
): PracticeSymbolMatching {
  // Deterministic key for practice — keeps the rule legible.
  const keyByDigit = ["△", "□", "○", "◇", "✕", "✱", "⌂", "⌒", "▲"];
  const digit = 3;
  const symbol = isMatch ? keyByDigit[digit - 1]! : keyByDigit[5]!;
  return {
    kind: "SYMBOL_MATCHING",
    keyByDigit,
    pair: { digit, symbol },
    isMatch,
  };
}

export { hatchDefsSVG };
