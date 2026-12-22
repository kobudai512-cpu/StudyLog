import { test, expect } from "@playwright/test";

test("ジャンプナビと記録一覧を省き、レポートを表示する", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByRole("heading", { name: "Study Log" })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "メインナビゲーション" }),
  ).toHaveCount(0);
  await expect(page.locator(".material-table tbody tr").first()).toBeVisible();
  // The Timeline screen is the only list of records.
  await expect(page.getByRole("heading", { name: "Records" })).toHaveCount(0);
});

test("狭い画面でも主要な操作が画面内に収まる", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/demo");
  await expect(page.locator(".material-table tbody tr").first()).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Log study", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Log study" });
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Log study", exact: true }),
  ).toBeFocused();
});

test("メインのカードに今日・今週・今月の合計が並ぶ", async ({ page }) => {
  await page.goto("/demo");
  const totals = page.locator(".stat-card.featured .quick-totals");
  for (const label of ["Today", "Week", "Month"])
    await expect(
      totals
        .locator("div")
        .filter({ has: page.getByText(label, { exact: true }) }),
    ).toContainText(/\d+h \d+(\.\d)?m/);
  await expect(page.getByRole("link", { name: "Totals" })).toHaveCount(0);
});
