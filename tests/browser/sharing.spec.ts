import { test, expect } from "@playwright/test";
import { tokyoDate, monday } from "../../src/lib/study";

test("共有設定のデモでリンク作成・停止を試せる", async ({ page }, testInfo) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/share")) calls.push(request.url());
  });
  await page.goto("/demo");
  await page.getByRole("button", { name: "Try sharing", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Read-only link",
    exact: true,
  });
  await expect(
    dialog.getByText("Sharing is off", { exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Create read-only link", exact: true })
    .click();
  await expect(dialog.getByLabel("Read-only URL")).toHaveValue(
    /\/demo\/share$/,
  );
  await expect(
    dialog.getByRole("button", { name: "Copy link", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-share-dialog.png`,
    animations: "disabled",
  });
  await dialog
    .getByRole("button", { name: "Make a new link", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Stop sharing", exact: true })
    .click();
  await expect(
    dialog.getByText("Sharing is off", { exact: true }),
  ).toBeVisible();
  await expect(dialog.getByLabel("Read-only URL")).toHaveCount(0);
  expect(calls).toEqual([]);
});

test("閲覧ページはログインなしでグラフを表示し、書き込み操作を提供しない", async ({
  page,
  request,
}, testInfo) => {
  const today = tokyoDate();
  const week = monday(today);
  const token = "f".repeat(43);
  let revoked = false;
  let header = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/shared-study", async (route) => {
    header = route.request().headers()["authorization"];
    await route.fulfill({
      status: revoked ? 404 : 200,
      json: revoked
        ? { error: "この共有リンクは無効か、共有が停止されています。" }
        : {
            // The filtered subject sits on today, so the calendar's current
            // month always shows it, even when the week began last month.
            days: [
              { date: today, subject: "数学", minutes: 90 },
              { date: week, subject: "英語", minutes: 60 },
            ],
            goals: [{ weekStart: week, targetMinutes: 600 }],
            syncedAt: new Date().toISOString(),
            stale: false,
          },
    });
  });
  await page.goto(`/share/${token}`);
  await expect(page.getByText("Read-only", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("progressbar", { name: "Weekly goal progress" }),
  ).toBeVisible();
  await expect(page.locator(".shared-total").first()).toHaveText("2h 30m");
  expect(header).toBe(`Bearer ${token}`);
  await expect(
    page.getByRole("button", { name: "Log study", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Edit goal", exact: true }),
  ).toHaveCount(0);
  await expect(page.locator(".timeline-day")).toHaveCount(0);
  await page.getByLabel("Subject", { exact: true }).selectOption("数学");
  await expect(page.locator(".shared-total").first()).toHaveText("1h 30m");
  await page.locator(".calendar-day.has-record").first().click();
  await expect(
    page.getByRole("region", { name: "Study time on the selected day" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const icon = await page
    .locator('link[rel="icon"][href*="icon.svg"]')
    .getAttribute("href");
  expect(icon).toBeTruthy();
  expect((await request.get(icon!)).status()).toBe(200);
  expect((await request.get("/favicon.ico")).status()).toBe(200);
  expect((await request.get("/apple-icon.png")).status()).toBe(200);
  for (const path of ["/api/share", "/api/records", "/api/goals"]) {
    expect(
      (
        await request.post(path, {
          headers: { Authorization: `Bearer ${token}` },
          data: {},
        })
      ).status(),
    ).toBe(401);
  }
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-shared-dashboard.png`,
    fullPage: true,
    animations: "disabled",
  });
  revoked = true;
  await page.reload();
  await expect(
    page.getByRole("alert").filter({ hasText: "show this shared page" }),
  ).toContainText("共有が停止");
  await expect(page.locator(".shared-total")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("存在しない共有リンクから実データを取得できない", async ({
  request,
  page,
}) => {
  const response = await request.get("/api/shared-study");
  expect(response.status()).toBe(404);
  expect((await request.delete("/api/share")).status()).toBe(401);
  const token = "z".repeat(43);
  expect(
    (
      await request.get("/api/shared-study", {
        headers: { Authorization: `Bearer ${token}` },
      })
    ).status(),
  ).toBe(404);
  await page.goto(`/share/${token}`);
  await expect(
    page.getByRole("alert").filter({ hasText: "show this shared page" }),
  ).toContainText("共有リンクは無効");
  await expect(page.locator(".shared-total")).toHaveCount(0);
});

test("芝ヒートマップは週ごとの列で並び、日を押すとその日を選ぶ", async ({
  page,
}) => {
  for (const url of ["/demo", "/demo/share"]) {
    await page.goto(url);
    const heatmap = page.getByRole("region", { name: "Study heatmap" });
    await expect(heatmap).toBeVisible();
    const today = tokyoDate();
    const cell = heatmap.locator(`button[data-date="${today}"]`);
    await expect(cell).toBeVisible();
    expect(
      await heatmap.locator("button.heatmap-cell").count(),
    ).toBeGreaterThan(350);
    const start = monday(today);
    const box = await heatmap
      .locator(`button[data-date="${start}"]`)
      .boundingBox();
    const todayBox = await cell.boundingBox();
    // Monday and today sit in the same column (one column per week).
    if (start !== today) expect(Math.abs(box!.x - todayBox!.x)).toBeLessThan(2);
    await cell.click();
    await expect(cell).toHaveAttribute("aria-pressed", "true");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  await expect(
    page.getByRole("region", { name: "Study time by hour" }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "By material" })).toBeVisible();
  await expect(
    page.locator("section.weekly-panel").getByText("Weekly trend"),
  ).toBeVisible();
});
