// Full happy-path E2E. Requires a live Postgres connection — only runs in CI
// where the workflow stands up a `postgres:16` service container.
//
// Strategy: run a guest assessment fast by directly hitting the API endpoints
// (faster and more deterministic than clicking through UIs). The UI flow is
// covered separately by the landing/calibration smoke tests.

import { expect, test } from "@playwright/test";
import { SubtestType } from "@prisma/client";

test.describe("Full happy-path (DB required)", () => {
  test.skip(
    !process.env.DATABASE_URL,
    "DATABASE_URL is not set — skipping DB-backed flow",
  );

  test("guest can complete an attempt end-to-end and see results", async ({
    request,
    page,
  }) => {
    // 1. Create attempt.
    const create = await request.post("/api/attempts", {
      data: {
        ageYears: 30,
        handedness: "RIGHT",
        locale: "en",
      },
    });
    expect(create.ok()).toBe(true);
    const { attemptId } = (await create.json()) as { attemptId: string };
    expect(attemptId).toBeTruthy();

    // 2. Drive matrix subtest until done. Always pick option 0.
    let safety = 25;
    while (safety-- > 0) {
      const next = await request.get(
        `/api/attempts/${attemptId}/items/next?subtest=${SubtestType.MATRIX}`,
      );
      expect(next.ok()).toBe(true);
      const result = (await next.json()) as
        | { itemResponseId: string; snapshot: { kind: string } }
        | { done: true };
      if ("done" in result) break;
      const post = await request.post(
        `/api/attempts/${attemptId}/items/${result.itemResponseId}/respond`,
        { data: { userAnswer: 0 } },
      );
      expect(post.ok()).toBe(true);
    }
    expect(safety).toBeGreaterThan(0);

    // 3. Finalize.
    const fin = await request.post(`/api/attempts/${attemptId}/finalize`);
    expect(fin.ok()).toBe(true);

    // 4. Results page renders an IQ figure.
    await page.goto(`/results/${attemptId}`);
    await expect(
      page.getByRole("heading", { name: /estimated iq/i }),
    ).toBeVisible();
    await expect(page.getByText(/95% confidence interval/i)).toBeVisible();
  });
});
