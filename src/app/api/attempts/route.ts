import { z } from "zod";
import { NextResponse } from "next/server";
import { ensureActor } from "@/lib/session";
import { createAttempt } from "@/lib/attempts";
import { db } from "@/lib/db";
import { json, parseJson, serverError } from "@/lib/api";

const Body = z.object({
  ageYears: z.number().int().min(8).max(120).optional(),
  handedness: z.enum(["LEFT", "RIGHT", "AMBI"]).optional(),
  locale: z.string().min(2).max(8).optional(),
  deviceInfo: z.record(z.unknown()).optional(),
});

export async function POST(req: Request) {
  try {
    const parsed = await parseJson(req, Body);
    if (!parsed.ok) return parsed.response;
    const actor = await ensureActor();

    // Retake lock: signed-in users can't start a new attempt while locked.
    // Guests aren't affected (Q5).
    if (actor.userId) {
      const user = await db.user.findUnique({
        where: { id: actor.userId },
        select: { lockedUntil: true },
      });
      if (user?.lockedUntil && user.lockedUntil > new Date()) {
        const days = Math.ceil(
          (user.lockedUntil.getTime() - Date.now()) / (24 * 60 * 60 * 1000),
        );
        return NextResponse.json(
          {
            error: "Retake lock active",
            message: `You can take another assessment in ${days} day${days === 1 ? "" : "s"}.`,
            lockedUntil: user.lockedUntil.toISOString(),
          },
          { status: 429 },
        );
      }
    }

    const attempt = await createAttempt({
      userId: actor.userId,
      guestSessionId: actor.guestSessionId,
      ageYears: parsed.data.ageYears,
      handedness: parsed.data.handedness,
      locale: parsed.data.locale ?? "en",
      deviceInfo: parsed.data.deviceInfo ?? null,
    });
    return json({ attemptId: attempt.id });
  } catch (err) {
    return serverError(err);
  }
}
