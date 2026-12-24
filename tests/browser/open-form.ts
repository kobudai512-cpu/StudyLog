import { type Page } from "@playwright/test";

// The form opens from the Log screen.
export async function openForm(page: Page) {
  await page.getByRole("tab", { name: "Log", exact: true }).click();
  await page.getByRole("button", { name: "Log without a material" }).click();
}
