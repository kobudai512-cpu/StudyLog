import { test, expect } from "@playwright/test";
import { openFilters, openForm } from "./open-form";
test("教材でグラフを絞り込み、教材の順位を並べ替える", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/demo");
  await expect(page.locator(".material-table tbody tr").first()).toBeVisible();
  // Include a complete prior week; early weekdays need not contain an unset material.
  await page
    .getByRole("button", { name: "Previous week", exact: true })
    .click();
  const goal = await page.locator(".goal-result").innerText();
  await openFilters(page);
  await page
    .getByLabel("Material", { exact: true })
    .selectOption("book:英語の単語帳（デモ）");
  await expect(page.locator(".material-table tbody tr").first()).toBeVisible();
  await expect(page.locator(".subject-list li")).toHaveCount(1);
  await expect(page.locator(".subject-list li")).toContainText("英語");
  await expect(page.locator(".goal-result")).toHaveText(goal, {
    useInnerText: true,
  });
  await page.getByLabel("Material order").selectOption("count");
  const counts = await page
    .locator(".material-table tbody tr td:nth-child(4)")
    .allTextContents();
  const numbers = counts.map(Number.parseFloat);
  expect(numbers).toEqual([...numbers].sort((a, b) => b - a));
  await page
    .getByRole("button", { name: "Filter by no material", exact: true })
    .click();
  await expect(page.locator(".material-filter-note")).toContainText(
    "records without a material",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.locator(".material-panel").screenshot({
    path: `test-results/${info.project.name}-material-ranking.png`,
    animations: "disabled",
  });
  expect(errors).toEqual([]);
});
test("新しい教材名を記録に入力し、保存後の教材フィルターで選べる", async ({
  page,
}) => {
  await page.goto("/demo");
  await openForm(page);
  const dialog = page.getByRole("dialog", { name: "Log study" });
  await dialog
    .getByLabel("What you studied", { exact: true })
    .fill("教材つきデモ記録");
  await dialog.getByLabel("Subject", { exact: true }).selectOption("数学");
  await dialog.getByLabel("Time studied (hours)", { exact: true }).fill("1");
  await dialog.getByLabel("Time studied (minutes)", { exact: true }).fill("10");
  // Tapping the material field opens the list; typing is a separate choice.
  await dialog.getByLabel("Material (optional)", { exact: true }).click();
  await dialog.getByRole("button", { name: "+ New material…" }).click();
  await dialog
    .getByLabel("Material (optional)", { exact: true })
    .fill("新しい教材（デモ）");
  await dialog
    .getByRole("button", { name: "Add to demo", exact: true })
    .click();
  // Saving closes the form at once; nothing waits on a confirmation screen.
  await expect(dialog).not.toBeVisible();
  await page.getByRole("tab", { name: "Report", exact: true }).click();
  await openFilters(page);
  await page
    .getByLabel("Material", { exact: true })
    .selectOption("book:新しい教材（デモ）");
  await expect(page.locator(".subject-list")).toContainText("1h 10m");
  await expect(
    page.locator(".timeline-day li", { hasText: "教材つきデモ記録" }),
  ).toContainText("新しい教材（デモ）");
});
test("記録の教材はタップで一覧から選べ、キーボード入力欄は出ない", async ({
  page,
}) => {
  await page.goto("/demo");
  await openForm(page);
  const dialog = page.getByRole("dialog", { name: "Log study" });
  // Typing the title first leaves the phone's keyboard up.
  const title = dialog.getByLabel("What you studied", { exact: true });
  await title.fill("教材選択の確認");
  await expect(title).toBeFocused();
  const material = dialog.getByLabel("Material (optional)", { exact: true });
  // Not a text field or select: nothing that can raise the keyboard.
  await expect(material).toHaveJSProperty("tagName", "BUTTON");
  await material.click();
  // Opening the list drops focus from the title field, closing the keyboard.
  const focused = await page.evaluate(() => document.activeElement?.tagName);
  expect(["INPUT", "TEXTAREA", "SELECT"]).not.toContain(focused);
  await dialog
    .getByRole("option", { name: "英語の単語帳（デモ）", exact: true })
    .click();
  await expect(dialog.getByRole("listbox")).not.toBeVisible();
  await expect(material).toHaveAttribute("data-value", "英語の単語帳（デモ）");
  await material.click();
  await dialog.getByRole("button", { name: "+ New material…" }).click();
  await expect(material).toHaveJSProperty("tagName", "INPUT");
  await dialog
    .getByRole("button", { name: "Choose from list", exact: true })
    .click();
  await expect(material).toHaveJSProperty("tagName", "BUTTON");
  await expect(material).toHaveAttribute("data-value", "");
});
