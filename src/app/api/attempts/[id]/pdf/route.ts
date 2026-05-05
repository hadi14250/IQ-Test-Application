// PDF results — server-rendered with @react-pdf/renderer.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { computeComposite } from "@/lib/scoring/composite";
import { iqToPercentile } from "@/lib/scoring/iq";
import { generateNarrative } from "@/lib/scoring/narrative";
import { SUBTEST_CONFIG } from "@/lib/assessment/config";
import type { SubtestType } from "@prisma/client";
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  renderToBuffer,
} from "@react-pdf/renderer";
import { createElement } from "react";

const styles = StyleSheet.create({
  page: { padding: 48, fontSize: 11, color: "#1a1a1f", fontFamily: "Helvetica" },
  h1: { fontSize: 22, marginBottom: 8 },
  meta: { fontSize: 11, color: "#5b5d65", marginBottom: 24 },
  sectionTitle: {
    fontSize: 9,
    color: "#5b5d65",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginTop: 18,
    marginBottom: 6,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: "#d8d8de",
  },
  body: { lineHeight: 1.5 },
  disclaimer: {
    marginTop: 24,
    fontSize: 9,
    color: "#5b5d65",
    lineHeight: 1.5,
  },
});

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: attemptId } = await params;
  const attempt = await db.testAttempt.findUnique({
    where: { id: attemptId },
    include: { subtests: true },
  });
  if (!attempt) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const composite = await computeComposite(
    attempt.subtests.map((s) => ({
      type: s.subtestType,
      theta: s.theta,
      thetaSE: s.thetaSE,
    })),
  );
  const narrative = generateNarrative({
    iqLow: composite.iqLow,
    iqHigh: composite.iqHigh,
    perSubtest: composite.perSubtest,
  });
  const percentile = iqToPercentile(composite.iq);

  const doc = createElement(
    Document,
    null,
    createElement(
      Page,
      { size: "A4", style: styles.page },
      createElement(Text, { style: styles.h1 }, `Cogniva — Estimated IQ ${Math.round(composite.iq)}`),
      createElement(
        Text,
        { style: styles.meta },
        `95% confidence interval: ${Math.round(composite.iqLow)}–${Math.round(composite.iqHigh)} · ~${percentile.toFixed(0)}th percentile`,
      ),

      createElement(Text, { style: styles.sectionTitle }, "Domain breakdown"),
      ...(Object.keys(composite.perSubtest) as SubtestType[]).map((t) =>
        createElement(
          View,
          { style: styles.row, key: t },
          createElement(Text, null, SUBTEST_CONFIG[t].label),
          createElement(
            Text,
            null,
            composite.perSubtest[t].iq === null
              ? "—"
              : `${Math.round(composite.perSubtest[t].iq!)}`,
          ),
        ),
      ),

      createElement(Text, { style: styles.sectionTitle }, "Interpretation"),
      createElement(Text, { style: styles.body }, narrative),

      createElement(
        Text,
        { style: styles.disclaimer },
        "Cogniva is a cognitive screening, not a clinical IQ test. Scores are derived from a synthetic norm table and are not norm-referenced against a real population. See cogniva.app/methodology for details.",
      ),
    ),
  );

  const pdf = await renderToBuffer(doc);
  return new NextResponse(pdf as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="cogniva-${attemptId}.pdf"`,
    },
  });
}
