// Tiny API helpers — JSON responses with consistent error shape.
// Keeps route handlers under 30 lines each.

import { NextResponse } from "next/server";
import { ZodError, type ZodSchema } from "zod";
import { logger } from "@/lib/logger";

export function json<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function badRequest(message: string, details?: unknown) {
  return NextResponse.json({ error: message, details }, { status: 400 });
}

export function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export function notFound(message = "Not found") {
  return NextResponse.json({ error: message }, { status: 404 });
}

export function serverError(err: unknown) {
  logger.error({ err }, "API error");
  return NextResponse.json(
    { error: "Internal server error" },
    { status: 500 },
  );
}

export async function parseJson<T>(
  req: Request,
  schema: ZodSchema<T>,
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  try {
    const raw = await req.json();
    const data = schema.parse(raw);
    return { ok: true, data };
  } catch (err) {
    if (err instanceof ZodError) {
      return {
        ok: false,
        response: badRequest("Invalid request body", err.flatten()),
      };
    }
    return { ok: false, response: badRequest("Invalid JSON") };
  }
}
