import { describe, expect, it } from "vitest";
import { shouldStop } from "../stopping";

const criteria = { seThreshold: 0.4, maxItems: 18, minItems: 3 };

describe("shouldStop", () => {
  it("does not stop when SE is high and we have headroom", () => {
    const decision = shouldStop({
      se: 1.2,
      itemsAdministered: 5,
      itemsRemaining: 13,
      criteria,
    });
    expect(decision.shouldStop).toBe(false);
    expect(decision.reason).toBeNull();
  });

  it("stops when SE drops below threshold and minItems satisfied", () => {
    const decision = shouldStop({
      se: 0.35,
      itemsAdministered: 5,
      itemsRemaining: 13,
      criteria,
    });
    expect(decision.shouldStop).toBe(true);
    expect(decision.reason).toBe("se-threshold");
  });

  it("does not invoke the SE rule before minItems", () => {
    const decision = shouldStop({
      se: 0.1,
      itemsAdministered: 2,
      itemsRemaining: 16,
      criteria,
    });
    expect(decision.shouldStop).toBe(false);
  });

  it("hits the item cap exactly at maxItems", () => {
    const decision = shouldStop({
      se: 0.6,
      itemsAdministered: 18,
      itemsRemaining: 0,
      criteria,
    });
    expect(decision.shouldStop).toBe(true);
    expect(decision.reason).toBe("max-items");
  });

  it("stops when the pool is exhausted regardless of SE", () => {
    const decision = shouldStop({
      se: 0.9,
      itemsAdministered: 4,
      itemsRemaining: 0,
      criteria,
    });
    expect(decision.shouldStop).toBe(true);
    expect(decision.reason).toBe("no-items-left");
  });
});
