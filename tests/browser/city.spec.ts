import { test, expect } from "@playwright/test";

test("夜の街:建物を選ぶと日付、科目で灯りが減り、Replay を止められる", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/demo");
  const city = page.getByRole("region", { name: "Study city" });
  const view = city.getByRole("img", { name: /^Night city/ });
  const caption = city.locator(".city-caption p");
  await city.scrollIntoViewIfNeeded();
  await expect(caption).toContainText(/\d+ lights in \d+ buildings/);
  const lights = async () =>
    Number((await caption.innerText()).split(" ")[0].replace(",", ""));
  const all = await lights();

  // The very first building stands in the middle of the city.
  const box = (await view.boundingBox())!;
  await view.click({
    position: { x: box.width / 2, y: box.height * 0.6 },
  });
  await expect(caption).toContainText(/\w{3} \d+, \d{4} \d+h \d+m/);
  await view.click({ position: { x: 4, y: 4 } });
  await expect(caption).toContainText("lights in");

  await page
    .getByRole("region", { name: "Filters" })
    .getByLabel("Subject", { exact: true })
    .selectOption("数学");
  await expect.poll(lights).toBeLessThan(all);
  expect(await lights()).toBeGreaterThan(0);

  await city.getByRole("button", { name: "Replay", exact: true }).click();
  await expect(caption).toContainText("so far");
  await city.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(caption).toContainText("lights in");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("夜の街:共有ページにも表示し、記録がないときは最初の一言", async ({
  page,
}) => {
  await page.goto("/demo/share");
  await expect(page.getByRole("region", { name: "Study city" })).toContainText(
    "lights in",
  );
  await page.goto("/demo");
  await page.locator(".demo-tools summary").click();
  await page.getByLabel("Demo state").selectOption("empty");
  await expect(page.getByRole("region", { name: "Study city" })).toContainText(
    "Your first 10 minutes",
  );
});
