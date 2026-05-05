// Mobile-specific viewport assertions. Runs only on the iphone-13 Playwright
// project (see playwright.config.ts). DB-required, so guarded the same way as
// happy-path.spec.ts.
//
// What we assert: on a typical CAT-served item, the Submit button is fully
// in-viewport without scrolling. The user reported submit-below-the-fold as
// the #1 mobile UX bug, and this test guards against regressions.

import { expect, test } from "@playwright/test";
import { SubtestType } from "@prisma/client";

test.describe("Mobile in-viewport assertions", () => {
  test.skip(
    !process.env.DATABASE_URL,
    "DATABASE_URL is not set — skipping DB-backed flow",
  );

  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== "iphone-13",
      "Mobile-only assertions",
    );
  });

  async function startAttempt(request: import("@playwright/test").APIRequestContext) {
    const create = await request.post("/api/attempts", {
      data: { ageYears: 30, handedness: "RIGHT", locale: "en" },
    });
    expect(create.ok()).toBe(true);
    return ((await create.json()) as { attemptId: string }).attemptId;
  }

  /**
   * Drive a subtest just far enough to land at a typical CAT item (3 served
   * items is enough to leave the cold-start tier). Then navigate the browser
   * to the run page and assert Submit fits in the viewport.
   */
  async function assertSubmitVisible(
    request: import("@playwright/test").APIRequestContext,
    page: import("@playwright/test").Page,
    attemptId: string,
    subtestIndex: number,
    subtest: SubtestType,
  ) {
    // Warm the subtest with a couple answered items so we're past the
    // cold-start tier-1 items where layout is least stressed.
    for (let i = 0; i < 3; i++) {
      const next = await request.get(
        `/api/attempts/${attemptId}/items/next?subtest=${subtest}`,
      );
      const result = (await next.json()) as
        | { itemResponseId: string }
        | { done: true };
      if ("done" in result) break;
      await request.post(
        `/api/attempts/${attemptId}/items/${result.itemResponseId}/respond`,
        { data: { userAnswer: 0 } },
      );
    }

    await page.goto(`/assessment/${attemptId}/${subtestIndex}/run`);
    const submit = page.getByRole("button", { name: /^submit$/i });
    await expect(submit).toBeVisible();
    // Critical assertion: fully in viewport without scrolling. Default ratio
    // (1) means 100% of the button must be visible.
    await expect(submit).toBeInViewport({ ratio: 1 });
  }

  test("matrix: Submit is in-viewport without scrolling", async ({
    request,
    page,
  }) => {
    const attemptId = await startAttempt(request);
    await assertSubmitVisible(request, page, attemptId, 0, SubtestType.MATRIX);
  });

  test("spatial: Submit is in-viewport without scrolling", async ({
    request,
    page,
  }) => {
    const attemptId = await startAttempt(request);
    await assertSubmitVisible(request, page, attemptId, 1, SubtestType.SPATIAL);
  });

  test("numerical: Submit is in-viewport without scrolling", async ({
    request,
    page,
  }) => {
    const attemptId = await startAttempt(request);
    await assertSubmitVisible(
      request,
      page,
      attemptId,
      2,
      SubtestType.NUMERICAL,
    );
  });
});
