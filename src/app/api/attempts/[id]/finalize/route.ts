// Finalize an attempt: compute composite IQ + CI from per-subtest θ/SE
// and persist to the TestAttempt row.

import { db } from "@/lib/db";
import { json, notFound, serverError } from "@/lib/api";
import { AttemptStatus } from "@prisma/client";
import { computeComposite } from "@/lib/scoring/composite";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: attemptId } = await params;
    const attempt = await db.testAttempt.findUnique({
      where: { id: attemptId },
      include: { subtests: true },
    });
    if (!attempt) return notFound("Attempt not found");

    const composite = await computeComposite(
      attempt.subtests.map((s) => ({
        type: s.subtestType,
        theta: s.theta,
        thetaSE: s.thetaSE,
      })),
    );

    // Three-strike flagging — counts both fullscreen exits and tab blurs.
    // Guests get a UI watermark but no backend flag (Q5).
    const STRIKE_LIMIT = 3;
    const interruptions = attempt.fullscreenExits + attempt.tabBlurs;
    const shouldFlag =
      attempt.userId !== null && interruptions >= STRIKE_LIMIT;

    await db.testAttempt.update({
      where: { id: attemptId },
      data: {
        status: shouldFlag ? AttemptStatus.FLAGGED : AttemptStatus.COMPLETED,
        flagged: shouldFlag,
        flagReason: shouldFlag
          ? `${interruptions} fullscreen exits + tab blurs`
          : null,
        completedAt: new Date(),
        compositeIQ: composite.iq,
        compositeIQLow: composite.iqLow,
        compositeIQHigh: composite.iqHigh,
        percentile: composite.percentile,
      },
    });

    // 30-day retake lock for signed-in users (Q3=a). Guests are unaffected.
    if (attempt.userId && !shouldFlag) {
      const lockedUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await db.user.update({
        where: { id: attempt.userId },
        data: { lockedUntil },
      });
    }

    return json({
      attemptId,
      compositeIQ: composite.iq,
      compositeIQLow: composite.iqLow,
      compositeIQHigh: composite.iqHigh,
      percentile: composite.percentile,
      complete: composite.complete,
      subtests: attempt.subtests.map((s) => ({
        type: s.subtestType,
        theta: s.theta,
        thetaSE: s.thetaSE,
        rawScore: s.rawScore,
        itemsAdministered: s.itemsAdministered,
      })),
    });
  } catch (err) {
    return serverError(err);
  }
}
