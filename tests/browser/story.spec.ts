import { test, expect, type Page } from "@playwright/test";

const entry = (page: Page) =>
  page.getByRole("button", { name: /Before tomorrow/ });
async function openAt(page: Page, time: string) {
  await page.clock.install({ time: new Date(time) });
  await page.goto("/demo");
  await expect(page.locator(".material-table tbody tr").first()).toBeVisible();
}

for (const time of [
  "2026-12-24T12:00:00+09:00",
  "2028-02-23T23:58:00+09:00",
  "2028-02-25T00:00:00+09:00",
])
  test(`${time} には何も出さない`, async ({ page }) => {
    await openAt(page, time);
    await page.clock.runFor(30000);
    await expect(entry(page)).toHaveCount(0);
    await expect(page.locator(".story")).toHaveCount(0);
  });

test("アプリを開いたままでも0時に現れ、翌0時に消える", async ({ page }) => {
  await openAt(page, "2028-02-23T23:59:30+09:00");
  await expect(entry(page)).toHaveCount(0);
  await page.clock.runFor(45000);
  await expect(entry(page)).toBeVisible();
  await entry(page).click();
  await expect(page.locator(".story")).toBeVisible();
  await page.clock.setSystemTime(new Date("2028-02-25T00:00:01+09:00"));
  await page.clock.runFor(11000);
  await expect(page.locator(".story")).toHaveCount(0);
  await expect(entry(page)).toHaveCount(0);
});

test("最初から最後まで見て、戻る・もう一度・閉じるができる", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openAt(page, "2028-02-24T18:00:00+09:00");
  await entry(page).click();
  const stage = page.locator(".story-stage");
  await expect(stage).toHaveAttribute("data-slide", "opening");
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(stage).toHaveAttribute("data-slide", "first");
  await page.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(stage).toHaveAttribute("data-slide", "opening");
  const count = await page.locator(".story-progress span").count();
  expect(count).toBeGreaterThan(12);
  for (let i = 1; i < count; i++) {
    await page.keyboard.press("ArrowRight");
    // Nothing may stick out of the screen (the credits scroll on purpose).
    const overflow = await page
      .locator(".story-slide")
      .evaluate(
        (el) =>
          !el.querySelector(".story-credits") &&
          (el.scrollHeight > el.clientHeight + 1 ||
            el.scrollWidth > el.clientWidth + 1),
      );
    expect(overflow, (await stage.getAttribute("data-slide")) ?? "").toBe(
      false,
    );
  }
  await expect(stage).toHaveAttribute("data-slide", "ending");
  await page.getByRole("button", { name: "Watch again" }).click();
  await expect(stage).toHaveAttribute("data-slide", "opening");
  await page.getByRole("button", { name: "Close the story" }).click();
  await expect(page.locator(".story")).toHaveCount(0);
  await expect(entry(page)).toBeVisible();
  expect(errors).toEqual([]);
});

test("放っておいても次へ進む", async ({ page }) => {
  await openAt(page, "2028-02-24T18:00:00+09:00");
  await entry(page).click();
  await expect(page.locator(".story-stage")).toHaveAttribute(
    "data-slide",
    "first",
    { timeout: 10000 },
  );
});
