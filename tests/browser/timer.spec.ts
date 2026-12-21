import { test, expect } from "@playwright/test";
test("タイマーは再読み込み後も続き、止めると時間と終了時刻が入る", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.install({ time: new Date("2026-12-21T20:00:00+09:00") });
  await page.goto("/demo");
  await page.getByRole("button", { name: "Start timer" }).click();
  const stop = page.getByRole("button", { name: "Stop timer" });
  await expect(stop).toContainText("00:0");
  await page.clock.setSystemTime(new Date("2026-12-21T21:15:10+09:00"));
  await page.reload();
  await expect(stop).toContainText("1:15:");
  // The narrowest phone must also fit the hour-long clock.
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 800 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.setViewportSize(size);
  await page.screenshot({
    path: `test-results/${info.project.name}-timer.png`,
  });

  await stop.click();
  const dialog = page.getByRole("dialog", { name: "Log study" });
  const hours = dialog.getByLabel("Time studied (hours)", { exact: true });
  const minutes = dialog.getByLabel("Time studied (minutes)", { exact: true });
  await expect(hours).toHaveValue("1");
  await expect(minutes).toHaveValue("15");
  await expect(dialog.getByLabel("Finished at")).toHaveValue(
    "2026-12-21T21:15",
  );
  await page.screenshot({
    path: `test-results/${info.project.name}-timer-form.png`,
  });

  // Closing the form keeps the measured time; writing by hand ignores it.
  await dialog.getByRole("button", { name: "Close the study form" }).click();
  await page.getByRole("button", { name: "Log study", exact: true }).click();
  await expect(hours).toHaveValue("");
  await dialog.getByRole("button", { name: "Close the study form" }).click();
  await page.getByRole("button", { name: "Save timed study" }).click();
  await expect(minutes).toHaveValue("15");

  await dialog
    .getByLabel("What you studied", { exact: true })
    .fill("タイマーで記録");
  await dialog.getByLabel("Subject", { exact: true }).selectOption("数学");
  await dialog
    .getByRole("button", { name: "Add to demo", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole("button", { name: "Start timer" })).toBeVisible();
  await expect(
    page.locator(".record-table tbody tr", { hasText: "タイマーで記録" }),
  ).toContainText("1h 15m");
  expect(errors).toEqual([]);
});
test("止めたタイマーを再開・破棄できる", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Start timer" }).click();
  await page.getByRole("button", { name: "Stop timer" }).click();
  await page.getByRole("button", { name: "Keep timing" }).click();
  await page.getByRole("button", { name: "Stop timer" }).click();
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page.getByRole("button", { name: "Start timer" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Start timer" })).toBeVisible();
});
