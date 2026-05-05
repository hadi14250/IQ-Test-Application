import { z } from "zod";
import { SubtestType } from "@prisma/client";
import { serveNextItem } from "@/lib/attempts";
import { badRequest, json, serverError } from "@/lib/api";

const Query = z.object({
  subtest: z.nativeEnum(SubtestType),
});

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: attemptId } = await params;
    const url = new URL(req.url);
    const subtestParam = url.searchParams.get("subtest");
    const parsed = Query.safeParse({ subtest: subtestParam });
    if (!parsed.success) return badRequest("Missing or invalid 'subtest'");

    const result = await serveNextItem(attemptId, parsed.data.subtest);
    return json(result);
  } catch (err) {
    return serverError(err);
  }
}
