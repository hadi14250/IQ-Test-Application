import { z } from "zod";
import { AttemptEventKind, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { json, parseJson, serverError } from "@/lib/api";

const Body = z.object({
  kind: z.nativeEnum(AttemptEventKind),
  meta: z.record(z.unknown()).optional(),
});

const COUNTER_MAP: Partial<Record<AttemptEventKind, "fullscreenExits" | "tabBlurs" | "pasteAttempts">> = {
  FULLSCREEN_EXIT: "fullscreenExits",
  TAB_BLUR: "tabBlurs",
  PASTE_BLOCKED: "pasteAttempts",
};

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: attemptId } = await params;
    const parsed = await parseJson(req, Body);
    if (!parsed.ok) return parsed.response;
    const counter = COUNTER_MAP[parsed.data.kind];
    await db.$transaction([
      db.attemptEvent.create({
        data: {
          attemptId,
          kind: parsed.data.kind,
          meta: parsed.data.meta
            ? (parsed.data.meta as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
      }),
      ...(counter
        ? [
            db.testAttempt.update({
              where: { id: attemptId },
              data: { [counter]: { increment: 1 } },
            }),
          ]
        : []),
    ]);
    return json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
