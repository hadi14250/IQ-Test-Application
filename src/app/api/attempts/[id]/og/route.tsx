// OG share-card image. Renders an image at 1200×630 summarizing the
// composite IQ and 95% CI. No leaderboard, no other-user comparison —
// per the brief.

import { ImageResponse } from "next/og";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const attempt = await db.testAttempt.findUnique({
    where: { id },
    select: { compositeIQ: true, compositeIQLow: true, compositeIQHigh: true },
  });
  if (!attempt || attempt.compositeIQ === null) {
    return new Response("Not found", { status: 404 });
  }
  const iq = Math.round(attempt.compositeIQ);
  const lo = Math.round(attempt.compositeIQLow ?? attempt.compositeIQ);
  const hi = Math.round(attempt.compositeIQHigh ?? attempt.compositeIQ);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 64,
          background: "#0a0a0b",
          color: "#f5f5f7",
          fontFamily: "system-ui, -apple-system, Inter, sans-serif",
        }}
      >
        <div style={{ fontSize: 32, letterSpacing: 8, color: "#6c6e76" }}>
          COGNIVA
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 28, color: "#9ea0a6" }}>Estimated IQ</div>
          <div
            style={{
              fontSize: 220,
              fontWeight: 500,
              lineHeight: 1,
              color: "#6fd3d6",
              letterSpacing: -4,
            }}
          >
            {iq}
          </div>
          <div style={{ fontSize: 28, color: "#9ea0a6" }}>
            95% CI: {lo}–{hi}
          </div>
        </div>
        <div
          style={{
            fontSize: 18,
            color: "#6c6e76",
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <span>A cognitive screening, not a clinical IQ test.</span>
          <span>cogniva.app/methodology</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    },
  );
}
