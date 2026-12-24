import { test, expect, type Page } from "@playwright/test";
import { openForm } from "./open-form";

const start = (page: Page) =>
  page.getByRole("button", {
    name: "Start timer for 英語の単語帳（デモ）, 英語",
    exact: true,
  });
async function startTimer(page: Page) {
  await page.getByRole("tab", { name: "Log", exact: true }).click();
  await start(page).click();
}

test("タイマーは再読み込み後も続き、止めると時間と終了時刻が入る", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.install({ time: new Date("2026-12-21T20:00:00+09:00") });
  await page.goto("/demo");
  await startTimer(page);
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
  await openForm(page);
  await expect(hours).toHaveValue("");
  await dialog.getByRole("button", { name: "Close the study form" }).click();
  await page.getByRole("button", { name: "Save timed study" }).click();
  await expect(minutes).toHaveValue("15");

  await dialog
    .getByLabel("What you studied", { exact: true })
    .fill("タイマーで記録");
  // The subject and the material come from where the timer was started.
  await expect(dialog.getByLabel("Subject", { exact: true })).toHaveValue(
    "英語",
  );
  await expect(
    dialog.getByLabel("Material (optional)", { exact: true }),
  ).toHaveAttribute("data-value", "英語の単語帳（デモ）");
  await dialog
    .getByRole("button", { name: "Add to demo", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await expect(start(page)).toBeVisible();
  await expect(
    page.locator(".timeline-day li", { hasText: "タイマーで記録" }),
  ).toContainText("1h 15m");
  expect(errors).toEqual([]);
});
test("止めたタイマーを再開・破棄できる", async ({ page }) => {
  await page.goto("/demo");
  await startTimer(page);
  await page.getByRole("button", { name: "Stop timer" }).click();
  await page.getByRole("button", { name: "Keep timing" }).click();
  await page.getByRole("button", { name: "Stop timer" }).click();
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(start(page)).toBeVisible();
  await page.reload();
  await page.getByRole("tab", { name: "Log", exact: true }).click();
  await expect(start(page)).toBeVisible();
});
