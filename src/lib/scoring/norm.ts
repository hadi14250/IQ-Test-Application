// Norm-table lookup. When `scripts/calibrate.ts` has populated NormTable,
// we use it for IQ standardization; otherwise we fall back to the linear
// IQ = 100 + 15·θ transform documented on /methodology.

import type { SubtestType } from "@prisma/client";
import { db } from "@/lib/db";
import { thetaToIQ } from "./iq";

interface NormPoint {
  percentile: number;
  theta: number;
  iq: number;
}

const NORM_VERSION = "v1-synthetic";

let cache: {
  bySubtest: Map<SubtestType, NormPoint[]>;
  composite: NormPoint[] | null;
  loadedAt: number;
} | null = null;

const CACHE_TTL_MS = 60_000; // re-fetch every minute in dev; effectively cached in serverless

async function loadCache() {
  if (cache && Date.now() - cache.loadedAt < CACHE_TTL_MS) return cache;
  const rows = await db.normTable.findMany({ where: { version: NORM_VERSION } });
  const bySubtest = new Map<SubtestType, NormPoint[]>();
  let composite: NormPoint[] | null = null;
  for (const r of rows) {
    const points = r.points as unknown as NormPoint[];
    if (r.isComposite) composite = points;
    else if (r.domain) bySubtest.set(r.domain, points);
  }
  cache = { bySubtest, composite, loadedAt: Date.now() };
  return cache;
}

export async function hasNormTable(
  domain: SubtestType | "COMPOSITE",
): Promise<boolean> {
  try {
    const c = await loadCache();
    if (domain === "COMPOSITE") return c.composite !== null && c.composite.length > 0;
    const points = c.bySubtest.get(domain);
    return points !== undefined && points.length > 0;
  } catch {
    return false;
  }
}

export async function thetaToIqViaNorm(
  theta: number,
  domain: SubtestType | "COMPOSITE",
): Promise<number> {
  try {
    const c = await loadCache();
    const points =
      domain === "COMPOSITE" ? c.composite : c.bySubtest.get(domain) ?? null;
    if (!points || points.length === 0) return thetaToIQ(theta);
    // Find percentile by linear scan; tables are 99 points so scan is fine.
    // First percentile whose θ is ≥ ours; interpolate IQ.
    let prev = points[0]!;
    for (let i = 1; i < points.length; i++) {
      const cur = points[i]!;
      if (cur.theta >= theta) {
        const frac =
          cur.theta === prev.theta
            ? 0
            : (theta - prev.theta) / (cur.theta - prev.theta);
        return prev.iq + frac * (cur.iq - prev.iq);
      }
      prev = cur;
    }
    return points[points.length - 1]!.iq;
  } catch {
    return thetaToIQ(theta);
  }
}
