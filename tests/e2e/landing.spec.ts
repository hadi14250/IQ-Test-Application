// Static-page smoke tests. Run anywhere — no DB required.

import { expect, test } from "@playwright/test";

test("landing page renders with disclaimer", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/screening, not a clinical/i)).toBeVisible();
  await expect(
    page.getByRole("link", { name: /begin assessment/i }),
  ).toBeVisible();
});

test("methodology page renders technical detail", async ({ page }) => {
  await page.goto("/methodology");
  await expect(
    page.getByRole("heading", { name: /how cogniva scoring works/i }),
  ).toBeVisible();
  await expect(page.getByText(/item response theory/i)).toBeVisible();
});
