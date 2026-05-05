import { describe, expect, it } from "vitest";
import { selectNextItem } from "../selection";
import type { ItemRef } from "../types";

const item = (id: string, b: number): ItemRef<null> => ({
  id,
  b,
  payload: null,
});

describe("selectNextItem", () => {
  it("returns null on an empty pool", () => {
    expect(selectNextItem(0, [], new Set(), { epsilon: 0 })).toBeNull();
  });

  it("returns null when all items are already asked", () => {
    const pool = [item("a", 0), item("b", 1)];
    const asked = new Set(["a", "b"]);
    expect(selectNextItem(0, pool, asked, { epsilon: 0 })).toBeNull();
  });

  it("picks the item closest to ability when deterministic", () => {
    const pool = [item("easy", -2), item("match", 0.4), item("hard", 3)];
    const choice = selectNextItem(0.5, pool, new Set(), { epsilon: 0 });
    expect(choice?.id).toBe("match");
  });

  it("excludes already-asked items even if they would be optimal", () => {
    const pool = [item("optimal", 0), item("alt", 1)];
    const choice = selectNextItem(0, pool, new Set(["optimal"]), {
      epsilon: 0,
    });
    expect(choice?.id).toBe("alt");
  });

  it("respects exposure-control randomization with a seeded RNG", () => {
    // With epsilon=1 we always randomize over topK; the seeded RNG returns 0
    // first (so the rand() < epsilon check fires) and then 0.5 (picks index
    // floor(0.5 * 3) = 1 from the top-3).
    const pool = [
      item("a", 0),
      item("b", 0.1),
      item("c", 0.2),
      item("d", 5), // far off — should not be in top-3
    ];
    const calls = [0, 0.5];
    let i = 0;
    const rand = () => calls[i++ % calls.length] ?? 0;
    const choice = selectNextItem(0, pool, new Set(), {
      epsilon: 1,
      kRandom: 3,
      rand,
    });
    expect(["a", "b", "c"]).toContain(choice?.id);
    expect(choice?.id).not.toBe("d");
  });

  it("falls back to the strict argmax when epsilon = 0", () => {
    const pool = [item("a", 0), item("b", 0.05), item("c", 0.1)];
    const choice = selectNextItem(0, pool, new Set(), { epsilon: 0 });
    expect(choice?.id).toBe("a"); // closest to θ = 0
  });
});
