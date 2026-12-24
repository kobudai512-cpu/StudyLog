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

test("期間ボタンに今日・今週・今月の合計が並ぶ", async ({ page }) => {
  await page.goto("/demo");
  const filters = page.getByRole("region", { name: "Filters" });
  for (const name of ["Today", "This week", "This month"])
    await expect(
      filters.getByRole("button", { name, exact: true }),
    ).toHaveAccessibleDescription(/^\d+h \d+(\.\d)?m$/);
  // The headline is the total of the selected period.
  const total = await filters
    .getByRole("button", { name: "This month", exact: true })
    .locator("span")
    .last()
    .innerText();
  await filters
    .getByRole("button", { name: "This month", exact: true })
    .click();
  await expect
    .poll(async () =>
      (await page.locator(".hero-total").innerText()).replace(/\s/g, ""),
    )
    .toBe(total.replace(/\s/g, ""));
  await expect(page.getByRole("link", { name: "Totals" })).toHaveCount(0);
});
