// Dev-only review endpoint: returns every ItemResponse for an attempt with
// the FULL snapshot including the answer key. Refuses to serve in production.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ItemSnapshotSchema } from "@/lib/assessment/itemSnapshot";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not available" }, { status: 404 });
  }
  const { id: attemptId } = await params;
  const attempt = await db.testAttempt.findUnique({
    where: { id: attemptId },
    include: {
      subtests: {
        include: {
          responses: { orderBy: { servedAt: "asc" } },
        },
        orderBy: { startedAt: "asc" },
      },
    },
  });
  if (!attempt) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const subtests = attempt.subtests.map((s) => ({
    type: s.subtestType,
    startedAt: s.startedAt.toISOString(),
    completedAt: s.completedAt?.toISOString() ?? null,
    theta: s.theta,
    thetaSE: s.thetaSE,
    responses: s.responses.map((r) => {
      let snapshot: unknown = r.itemSnapshot;
      try {
        snapshot = ItemSnapshotSchema.parse(r.itemSnapshot);
      } catch {
        // leave raw JSON if it fails to parse
      }
      return {
        id: r.id,
        servedAt: r.servedAt.toISOString(),
        answeredAt: r.answeredAt?.toISOString() ?? null,
        difficultyB: r.difficultyB,
        userAnswer: r.userAnswer,
        isCorrect: r.isCorrect,
        timedOut: r.timedOut,
        snapshot,
      };
    }),
  }));

  return NextResponse.json({
    attemptId: attempt.id,
    status: attempt.status,
    subtests,
  });
}
