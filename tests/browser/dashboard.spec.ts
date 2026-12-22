import { test, expect } from "@playwright/test";
test("Notion目標の表示・週移動・カレンダーから1日と時間帯を表示", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/demo");
  await expect(page.locator(".record-table tbody tr").first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Log study", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".reflection-flower")).toHaveCount(0);
  await expect(page.getByText("Demo goal", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("progressbar", { name: "Weekly goal progress" }),
  ).toBeVisible();
  const goalText = await page.locator(".goal-result").innerText();
  await page
    .getByRole("button", { name: "Previous week", exact: true })
    .click();
  await expect(
    page.getByText("Selected week · Study time", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".goal-result")).not.toHaveText(goalText, {
    useInnerText: true,
  });
  await page.getByRole("button", { name: "Next week", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Next week", exact: true }),
  ).toBeDisabled();
  const month = await page.locator(".calendar-navigation strong").innerText();
  await page
    .getByRole("button", { name: "Previous month", exact: true })
    .click();
  await expect(page.locator(".calendar-navigation strong")).not.toHaveText(
    month,
  );
  await page
    .getByRole("button", { name: "Current month", exact: true })
    .click();
  await expect(page.locator(".calendar-navigation strong")).toHaveText(month);
  await page.locator(".calendar-day.has-record").first().click();
  await expect(
    page.getByRole("heading", { name: "Study time by hour", exact: true }),
  ).toBeVisible();
  await page.getByText("Show hourly numbers", { exact: true }).click();
  await expect(
    page
      .getByRole("table", { name: "Study time by hour (minutes)", exact: true })
      .locator("tbody tr"),
  ).toHaveCount(24);
  await expect(page.locator(".hourly-note")).toContainText("Day total");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.reload();
  await expect(
    page.getByRole("progressbar", { name: "Weekly goal progress" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("デモ・フィルター・状態・更新とレスポンシブ表示", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/demo");
  await expect(page.getByText("Sample study log")).toBeVisible();
  await expect(page.locator(".record-table tbody tr").first()).toBeVisible();
  await page.getByRole("button", { name: "This month", exact: true }).click();
  await page
    .getByRole("region", { name: "Filters" })
    .getByLabel("Subject", { exact: true })
    .selectOption("数学");
  await expect(page.locator(".record-table .subject-badge").first()).toHaveText(
    "数学",
  );
  await expect(
    page.locator(".record-table .subject-badge").filter({ hasNotText: "数学" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Custom", exact: true }).click();
  await page.getByLabel("From", { exact: true }).fill("2026-10-22");
  await page.getByLabel("To", { exact: true }).fill("2026-10-21");
  await expect(
    page.getByRole("alert").filter({ hasText: "start and end dates" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "This week", exact: true }).click();
  await page
    .getByRole("region", { name: "Filters" })
    .getByLabel("Subject", { exact: true })
    .selectOption("all");
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Refresh", exact: true }),
  ).toBeEnabled();
  await page.locator(".demo-tools summary").click();
  await page.getByLabel("Demo state").selectOption("error");
  await expect(
    page.getByRole("alert").filter({ hasText: "could not reach Notion" }),
  ).toBeVisible();
  await page.getByLabel("Demo state").selectOption("issues");
  await expect(page.getByRole("status")).toContainText("2 records");
  await page.getByLabel("Demo state").selectOption("empty");
  await expect(
    page.getByRole("heading", {
      name: "No records in this period yet",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByLabel("Demo state").selectOption("normal");
  await expect(page.locator(".record-table tbody tr").first()).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-dashboard.png`,
    fullPage: true,
    animations: "disabled",
  });
});
test("未認証アクセスは実データを返さない", async ({ request, page }) => {
  expect((await request.get("/api/study")).status()).toBe(401);
  expect((await request.get("/api/records")).status()).toBe(401);
  expect((await request.post("/api/records", { data: {} })).status()).toBe(401);
  expect((await request.post("/api/goals", { data: {} })).status()).toBe(401);
  expect(
    (
      await request.post("/api/study", {
        headers: { Origin: "http://127.0.0.1:3000" },
      })
    ).status(),
  ).toBe(401);
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Try the demo", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".record-table")).toHaveCount(0);
});

test("記録ポップアップ・デモ保存・閉じる操作", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/demo");
  // Keep the fixed historical fixture inside the selected range on any run date.
  await page.getByRole("button", { name: "Custom", exact: true }).click();
  await page.getByLabel("From", { exact: true }).fill("2026-10-22");
  await page.getByLabel("To", { exact: true }).fill("2026-10-22");
  await page.getByRole("button", { name: "Log study", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Log study" });
  await expect(dialog).toBeVisible();
  await dialog
    .getByLabel("What you studied", { exact: true })
    .fill("GUIからの架空の記録");
  await dialog.getByLabel("Subject", { exact: true }).selectOption("物理");
  await dialog.getByLabel("Time studied (hours)", { exact: true }).fill("1");
  await dialog.getByLabel("Time studied (minutes)", { exact: true }).fill("31");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await page.getByRole("button", { name: "Log study", exact: true }).click();
  await expect(
    dialog.getByLabel("What you studied", { exact: true }),
  ).toHaveValue("GUIからの架空の記録");
  // The end time is refreshed to "now" every time the form opens, so set the
  // fixture date after reopening to keep the record inside the selected range.
  await dialog
    .getByLabel("Finished at", { exact: true })
    .fill("2026-10-22T02:31");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-record-dialog.png`,
    animations: "disabled",
  });
  await dialog
    .getByRole("button", { name: "Add to demo", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator(".record-table")).toContainText(
    "GUIからの架空の記録",
  );
  expect(errors).toEqual([]);
});

test("目標を時間と分で設定し、週ごとに保持する", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Edit goal", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Set a weekly goal",
    exact: true,
  });
  await dialog.getByLabel("Goal (hours)", { exact: true }).fill("12");
  await dialog.getByLabel("Goal (minutes)", { exact: true }).fill("30");
  await dialog.getByRole("button", { name: "Save demo goal" }).click();
  await expect(dialog.getByText("Demo goal updated")).toBeVisible();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.locator(".goal-result")).toContainText("12h 30m");
  await page
    .getByRole("button", { name: "Previous week", exact: true })
    .click();
  await expect(page.locator(".goal-result")).not.toContainText("12h 30m");
  await page.getByRole("button", { name: "Next week", exact: true }).click();
  await expect(page.locator(".goal-result")).toContainText("12h 30m");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("記録フォームは1画面に収まり、スマホではキーボードを勝手に出さない", async ({
  page,
  isMobile,
}) => {
  await page.goto("/demo");
  const open = page.getByRole("button", { name: "Log study", exact: true });
  const dialog = page.getByRole("dialog", { name: "Log study" });
  const title = dialog.getByLabel("What you studied", { exact: true });
  // The fields are enabled from the second opening on, as on a phone with
  // cached choices, so that is when a text field could take focus.
  await open.click();
  await expect(title).toBeEnabled();
  await page.keyboard.press("Escape");
  await open.click();
  await expect(dialog).toBeVisible();
  if (isMobile) await expect(title).not.toBeFocused();
  else await expect(title).toBeFocused();
  // Roughly what is left above the keyboard on the user's phone.
  expect((await dialog.boundingBox())!.height).toBeLessThanOrEqual(500);
  // Rows clip their overflow, so check the narrowest phone explicitly.
  await page.setViewportSize({ width: 320, height: 640 });
  expect(
    await dialog
      .locator(".log-rows")
      .evaluate((e) => e.scrollWidth <= e.clientWidth),
  ).toBe(true);
});
