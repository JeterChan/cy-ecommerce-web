import { expect, test } from "@playwright/test";
import { E2E_FIXTURES } from "./e2e-db";

test.describe("Mobile Catalog Filter Drawer & Desktop Sidebar", () => {
  test(
    "mobile viewport exposes filter drawer with active count badge and syncs URL params",
    { tag: "@p0" },
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/");

      const triggerBtn = page.getByRole("button", { name: /篩選／分類/ });
      await expect(triggerBtn).toBeVisible();
      await expect(triggerBtn).toHaveText("篩選／分類");
      await expect(page.locator("aside")).toBeHidden();

      // Open drawer and inspect contents
      await triggerBtn.click();
      const dialog = page.getByRole("dialog", { name: "篩選與商品分類" });
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAttribute("aria-modal", "true");
      await expect(dialog.getByRole("link", { name: /台灣製造/ })).toBeVisible();
      await expect(dialog.getByRole("link", { name: /僅看未標價需詢價/ })).toBeVisible();

      const diyCategoryLink = dialog.getByRole("link", { name: /DIY燈籠/ });
      await expect(diyCategoryLink).toBeVisible();
      await expect(diyCategoryLink).toHaveText(/DIY燈籠\s*\d+/);

      // Close via close button
      await dialog.getByRole("button", { name: "關閉篩選" }).click();
      await expect(dialog).toBeHidden();

      // Re-open and close via backdrop click
      await triggerBtn.click();
      await expect(dialog).toBeVisible();
      await page.mouse.click(10, 200);
      await expect(dialog).toBeHidden();

      // Re-open, select DIY燈籠 category -> closes drawer, syncs URL, shows 2 variants & badge 1
      await triggerBtn.click();
      await expect(dialog).toBeVisible();
      await dialog.getByRole("link", { name: /DIY燈籠/ }).click();
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL(/category=diy-lantern/);
      expect(page.url()).not.toMatch(/page=/);
      await expect(page.locator("article")).toHaveCount(2);
      await expect(page.locator("main")).toContainText(E2E_FIXTURES.multiVariantProduct.name);
      await expect(triggerBtn).toHaveText(/篩選／分類\s*1/);

      // With active edition, q, and page=2, selecting 台灣製造 preserves edition & q and resets page
      await page.goto("/?edition=2027_01&q=E2E-LNT&page=2");
      await expect(triggerBtn).toBeVisible();
      await expect(triggerBtn).toHaveText("篩選／分類");

      await triggerBtn.click();
      await expect(dialog).toBeVisible();
      await dialog.getByRole("link", { name: /台灣製造/ }).click();
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL(/edition=2027_01/);
      await expect(page).toHaveURL(/q=E2E-LNT/);
      await expect(page).toHaveURL(/tags=made-in-taiwan/);
      expect(page.url()).not.toMatch(/page=2/);
      await expect(triggerBtn).toHaveText(/篩選／分類\s*1/);

      // Toggle 僅看未標價需詢價 -> adds unpriced=1 and badge becomes 2
      await triggerBtn.click();
      await expect(dialog).toBeVisible();
      await dialog.getByRole("link", { name: /僅看未標價需詢價/ }).click();
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL(/edition=2027_01/);
      await expect(page).toHaveURL(/q=E2E-LNT/);
      await expect(page).toHaveURL(/tags=made-in-taiwan/);
      await expect(page).toHaveURL(/unpriced=1/);
      expect(page.url()).not.toMatch(/page=/);
      await expect(triggerBtn).toHaveText(/篩選／分類\s*2/);

      // Clear all filters -> resets URL to "/" and removes badge
      await triggerBtn.click();
      await expect(dialog).toBeVisible();
      await dialog.getByRole("link", { name: /清除全部篩選/ }).click();
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL(/\/$/);
      await expect(triggerBtn).toHaveText("篩選／分類");
    },
  );

  test(
    "desktop viewport keeps sidebar visible and hides mobile filter trigger",
    { tag: "@p1" },
    async ({ page }) => {
      const viewport = page.viewportSize();
      test.skip(!viewport || viewport.width < 768, "Desktop viewport only");

      await page.goto("/");
      await expect(page.locator("aside")).toBeVisible();
      await expect(page.getByRole("button", { name: /篩選／分類/ })).toBeHidden();
    },
  );
});
