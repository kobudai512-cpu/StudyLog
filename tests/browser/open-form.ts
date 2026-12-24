import { type Page } from "@playwright/test";

// On a phone the report's filters are behind one button.
export async function openFilters(page: Page) {
  const toggle = page.getByRole("button", { name: /^Filters/ });
  if (
    (await toggle.isVisible()) &&
    (await toggle.getAttribute("aria-expanded")) === "false"
  )
    await toggle.click();
}

// The form opens from the Log screen.
export async function openForm(page: Page) {
  await page.getByRole("tab", { name: "Log", exact: true }).click();
  await page.getByRole("button", { name: "Log without a material" }).click();
}
