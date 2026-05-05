import { z } from "zod";
import { recordResponse } from "@/lib/attempts";
import { json, parseJson, serverError } from "@/lib/api";

const Body = z.object({
  // userAnswer is domain-specific; for matrix it is a number 0..7.
  userAnswer: z.unknown(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string; itemResponseId: string }> },
) {
  try {
    const { id: attemptId, itemResponseId } = await params;
    const parsed = await parseJson(req, Body);
    if (!parsed.ok) return parsed.response;
    const updated = await recordResponse({
      attemptId,
      itemResponseId,
      userAnswer: parsed.data.userAnswer,
    });
    // Echo back accepted-and-graded; the client uses GET /next on its own.
    return json({
      itemResponseId: updated.id,
      isCorrect: updated.isCorrect,
      timedOut: updated.timedOut,
      answeredAt: updated.answeredAt?.toISOString() ?? null,
    });
  } catch (err) {
    return serverError(err);
  }
}
