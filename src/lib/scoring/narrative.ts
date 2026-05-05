// Narrative generation for the results page.
//
// Produces a paragraph that references the user's strongest and weakest
// domains by name, plus a band descriptor for the composite IQ. We avoid
// false precision: phrasing emphasizes the *range*, not the point estimate.

import { SubtestType } from "@prisma/client";
import { SUBTEST_CONFIG } from "@/lib/assessment/config";

export interface NarrativeInput {
  iqLow: number;
  iqHigh: number;
  perSubtest: Record<SubtestType, { iq: number | null }>;
}

export function bandLabel(iqLow: number, iqHigh: number): string {
  // Use the *midpoint* of the CI for the band, but call out the range.
  const mid = (iqLow + iqHigh) / 2;
  if (mid < 70) return "well below average";
  if (mid < 85) return "below average";
  if (mid < 100) return "low average";
  if (mid < 115) return "average to high average";
  if (mid < 130) return "above average";
  return "very high";
}

export function generateNarrative({
  iqLow,
  iqHigh,
  perSubtest,
}: NarrativeInput): string {
  const named = Object.entries(perSubtest)
    .filter(([, v]) => v.iq !== null)
    .map(([k, v]) => ({
      type: k as SubtestType,
      label: SUBTEST_CONFIG[k as SubtestType].label,
      iq: v.iq as number,
    }))
    .sort((a, b) => b.iq - a.iq);

  if (named.length < 2) {
    return "Not enough subtests completed to produce a domain breakdown.";
  }

  const strongest = named[0]!;
  const weakest = named[named.length - 1]!;
  const span = strongest.iq - weakest.iq;
  const band = bandLabel(iqLow, iqHigh);

  const parts: string[] = [];
  parts.push(
    `Your composite score sits in the ${band} range (95% CI: ${Math.round(iqLow)}–${Math.round(iqHigh)}).`,
  );
  if (span >= 18) {
    parts.push(
      `There's a meaningful gap between your strongest domain — ${strongest.label.toLowerCase()} — and your weakest — ${weakest.label.toLowerCase()}. That kind of profile is normal and often reflects how you've trained your attention rather than fixed limits.`,
    );
  } else if (span <= 6) {
    parts.push(
      `Your domain scores are unusually consistent. The composite is a fair summary of how you performed across the board.`,
    );
  } else {
    parts.push(
      `Your strongest domain is ${strongest.label.toLowerCase()}; your weakest is ${weakest.label.toLowerCase()}. The spread is moderate and within the range expected for any single test session.`,
    );
  }
  parts.push(
    "Remember: confidence intervals exist because no short test pins ability down to a single integer. Two more attempts on different days would likely shift your composite by several points in either direction.",
  );
  return parts.join(" ");
}
