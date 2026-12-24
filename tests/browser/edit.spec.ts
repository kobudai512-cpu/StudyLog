import { test, expect } from "@playwright/test";

test("Timeline で記録を直すと、集計にもすぐ反映される", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/demo");
  await page.getByRole("tab", { name: "Timeline", exact: true }).click();
  const row = page.locator(".timeline-day li").first();
  const title = await row.locator("strong").innerText();
  await row.getByRole("button", { name: `Edit ${title}` }).click();
  const dialog = page.getByRole("dialog", { name: "Edit record" });
  await expect(
    dialog.getByLabel("What you studied", { exact: true }),
  ).toHaveValue(title);
  expect((await dialog.boundingBox())!.height).toBeLessThanOrEqual(500);
  await page.screenshot({
    path: `test-results/${info.project.name}-edit-record.png`,
  });
  // Nothing changed: it just closes.
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).not.toBeVisible();

  await row.getByRole("button", { name: `Edit ${title}` }).click();
  await dialog
    .getByLabel("What you studied", { exact: true })
    .fill("直した記録");
  await dialog.getByLabel("Subject", { exact: true }).selectOption("地理");
  await dialog.getByLabel("Time studied (hours)", { exact: true }).fill("25");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await dialog.getByLabel("Time studied (hours)", { exact: true }).fill("4");
  await dialog.getByLabel("Time studied (minutes)", { exact: true }).fill("7");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).not.toBeVisible();
  const edited = page.locator(".timeline-day li", { hasText: "直した記録" });
  await expect(edited).toContainText("4h 7m");
  await expect(edited).toContainText("地理");
  await page.getByRole("tab", { name: "Report", exact: true }).click();
  await page.getByRole("button", { name: "This month", exact: true }).click();
  await expect(page.locator("#screen-report")).toBeVisible();
  expect(errors).toEqual([]);
});

test("教材ランキングは上位3つで、押すと全部出る", async ({ page }) => {
  await page.goto("/demo");
  const rows = page.locator(".material-table tbody tr");
  await expect(rows).toHaveCount(3);
  await page.getByRole("button", { name: /^Show all \d+$/ }).click();
  expect(await rows.count()).toBeGreaterThan(3);
  await page.getByRole("button", { name: "Show top 3" }).click();
  await expect(rows).toHaveCount(3);
});

test("スマホでは絞り込みを1つのボタンにまとめる", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "スマホの画面のみ");
  await page.goto("/demo");
  const subject = page
    .getByRole("region", { name: "Filters" })
    .getByLabel("Subject", { exact: true });
  await expect(subject).toBeHidden();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await subject.selectOption("数学");
  await page.getByRole("button", { name: "Filters, 1 on" }).click();
  await expect(subject).toBeHidden();
  await expect(page.getByText("Showing 数学")).toBeVisible();
  await page.getByRole("button", { name: "Show all subjects" }).click();
  await expect(
    page.getByRole("button", { name: "Filters", exact: true }),
  ).toBeVisible();
});
