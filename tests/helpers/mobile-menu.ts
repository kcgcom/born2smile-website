import { expect, type Locator, type Page } from "@playwright/test";

export async function openMobileMenu(
  page: Page,
  trigger: Locator = page.locator("header").getByRole("button", { name: "메뉴 열기" }),
): Promise<Locator> {
  const menu = page.locator("#mobile-menu");
  await expect(async () => {
    if (!(await menu.isVisible())) {
      await trigger.click();
    }
    await expect(menu).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 15_000 });
  return menu;
}
