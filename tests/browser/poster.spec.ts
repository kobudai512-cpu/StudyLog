import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("カレンダーの月をポスターと壁紙として保存できる", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.setFixedTime(new Date("2026-12-24T05:00:00Z"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/demo");
  await page.getByRole("button", { name: "Poster", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "December 2026" });
  const save = dialog.getByRole("button", { name: "Save image" });
  for (const [format, width, height] of [
    ["Poster", 2160, 2700],
    ["Phone wallpaper", 1290, 2796],
  ] as const) {
    await dialog.getByRole("button", { name: format, exact: true }).click();
    await expect(
      dialog.getByRole("img", { name: "Study poster for December 2026" }),
    ).toBeVisible();
    const download = page.waitForEvent("download");
    await save.click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^study-2026-12-\w+\.png$/);
    const png = await readFile(await file.path());
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([
      width,
      height,
    ]);
    await page.screenshot({
      path: `test-results/${testInfo.project.name}-${format}.png`,
    });
  }
  await expect(
    dialog.getByRole("button", { name: "Next poster" }),
  ).toBeDisabled();
  // The sample data starts in October, so June has nothing to draw.
  for (let i = 0; i < 6; i++)
    await page.getByRole("button", { name: "Previous poster" }).click();
  const june = page.getByRole("dialog", { name: "June 2026" });
  await expect(june.getByText("No records in June 2026")).toBeVisible();
  await expect(june.getByRole("button", { name: "Save image" })).toBeDisabled();
  await june.getByRole("button", { name: "Close poster" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("共有ページにはポスターのボタンを出さない", async ({ page }) => {
  await page.goto("/demo/share");
  await expect(
    page.getByRole("region", { name: "Monthly calendar" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Poster", exact: true }),
  ).toHaveCount(0);
});
