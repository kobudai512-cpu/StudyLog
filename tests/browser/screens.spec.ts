import { test, expect, type Page } from "@playwright/test";

// A real finger drag, so the browser's own scrolling and snapping are tested.
async function swipe(page: Page, from: number, to: number, y: number) {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove", x: number) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [{ x, y }] });
  await touch("touchStart", from);
  for (let i = 1; i <= 10; i++) {
    await touch("touchMove", from + ((to - from) * i) / 10);
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
}

test("下のタブで Log に切り替え、教材をタップして記録できる", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/demo");
  await expect(page.locator(".material-table tbody tr").first()).toBeVisible();
  const reportTab = page.getByRole("tab", { name: "Report", exact: true });
  const logTab = page.getByRole("tab", { name: "Log", exact: true });
  await expect(reportTab).toHaveAttribute("aria-selected", "true");
  await logTab.click();
  await expect(logTab).toHaveAttribute("aria-selected", "true");
  const shelf = page.locator(".shelves .screen-card", {
    has: page.getByRole("heading", { name: "英語" }),
  });
  const book = shelf.getByRole("button").first();
  await expect(book).toBeInViewport();
  await page.screenshot({
    path: `test-results/${info.project.name}-log-screen.png`,
  });
  const name = (await book.innerText()).trim();
  await book.click();
  const dialog = page.getByRole("dialog", { name: "Log study" });
  await expect(dialog.getByLabel("Subject", { exact: true })).toHaveValue(
    "英語",
  );
  await expect(
    dialog.getByLabel("Material (optional)", { exact: true }),
  ).toHaveAttribute("data-value", name);
  // A material from an abandoned draft must not follow into a blank form.
  await dialog.getByRole("button", { name: "Close the study form" }).click();
  await page.getByRole("button", { name: "Log without a material" }).click();
  await expect(
    dialog.getByLabel("Material (optional)", { exact: true }),
  ).toHaveAttribute("data-value", "");
  await dialog.getByRole("button", { name: "Close the study form" }).click();
  await book.click();
  await dialog
    .getByLabel("What you studied", { exact: true })
    .fill("棚からの記録");
  await dialog.getByLabel("Time studied (minutes)", { exact: true }).fill("25");
  await dialog
    .getByRole("button", { name: "Add to demo", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await logTab.press("ArrowLeft");
  await expect(reportTab).toBeFocused();
  await expect(reportTab).toHaveAttribute("aria-selected", "true");
  await expect(
    page.locator(".timeline-day li", { hasText: "棚からの記録" }),
  ).toContainText("25m");
  expect(errors).toEqual([]);
});

test("左右スワイプで画面を切り替え、縦の位置は残る", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "タッチ操作のみ");
  await page.goto("/demo");
  await expect(page.locator(".material-table tbody tr").first()).toBeVisible();
  const report = page.locator("#screen-report");
  await report.evaluate((el) => el.scrollTo({ top: 300, behavior: "instant" }));
  await swipe(page, 340, 60, 500);
  await expect(page.getByRole("tab", { name: "Log" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(
    page.getByRole("heading", { name: "Log", exact: true }),
  ).toBeInViewport({
    ratio: 1,
  });
  await swipe(page, 60, 340, 500);
  await expect(page.getByRole("tab", { name: "Report" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(await report.evaluate((el) => el.scrollTop)).toBe(300);
});

test("320px 幅でも Log 画面が横にはみ出さない", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/demo");
  await page.getByRole("tab", { name: "Log", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Log" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const screen = page.locator("#screen-log");
  expect(await screen.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});

test("Timeline に全部の記録が日ごとに並び、続きも表示できる", async ({
  page,
}, info) => {
  await page.goto("/demo");
  await expect(page.locator(".material-table tbody tr").first()).toBeVisible();
  const tab = page.getByRole("tab", { name: "Timeline", exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
  const days = page.locator(".timeline-day");
  await expect(days).toHaveCount(14);
  await expect(days.first()).toBeInViewport();
  await page.waitForTimeout(500);
  await page.screenshot({
    path: `test-results/${info.project.name}-timeline.png`,
  });
  await page.getByRole("button", { name: "Show more", exact: true }).click();
  await expect(days).toHaveCount(28);
  const screen = page.locator("#screen-timeline");
  expect(await screen.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  // The arrow keys stop at each screen in turn.
  await tab.press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "Log" })).toBeFocused();
});
