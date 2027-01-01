import { expect, test } from "@playwright/test";
import { E2E_FIXTURES } from "./e2e-db";

test.describe("Quote Edge Cases & Mobile Viewport", () => {
  test("returns 404 for invalid shareToken", async ({ page }) => {
    const response = await page.goto("/quotes/non-existent-share-token-xyz");
    expect(response?.status()).toBe(404);
  });

  test("shows error message when quote lookup fails validation", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "查詢詢價單" }).click();
    const dialog = page.getByRole("dialog", { name: "查詢詢價單進度" });
    await expect(dialog).toBeVisible();

    await dialog.getByPlaceholder(/QT-/).fill("QT-20990101-NOPE00");
    await dialog.getByPlaceholder(/0912-345-678/).fill("0999-999-999");
    await dialog.getByRole("button", { name: "開啟報價單" }).click();

    await expect(dialog).toContainText("查無符合的詢價單");
  });

  test("hides confirmation button on expired and cancelled quotes", async ({ page }) => {
    // 1. Expired quote
    await page.goto(`/quotes/${E2E_FIXTURES.expiredQuoteToken}`);
    await expect(page.locator("article")).toContainText("QT-20200101-EXP001");
    await expect(page.getByText(/此報價單已超過有效期限/)).toBeVisible();
    await expect(page.getByRole("button", { name: "✓ 確認此報價單" })).toHaveCount(0);

    // 2. Cancelled quote
    await page.goto(`/quotes/${E2E_FIXTURES.cancelledQuoteToken}`);
    await expect(page.locator("article")).toContainText("QT-20200101-CAN002");
    await expect(page.getByText("已取消").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "✓ 確認此報價單" })).toHaveCount(0);
  });

  test("operates quote drawer cleanly on mobile viewport (375x812)", async ({ browser }) => {
    const mobileContext = await browser.newContext({
      viewport: { width: 375, height: 812 },
    });
    const page = await mobileContext.newPage();

    await page.goto(`/?q=${encodeURIComponent(E2E_FIXTURES.generalCatalogProduct.sku)}`);
    const firstCard = page.locator("article").first();
    await expect(firstCard).toBeVisible();
    await firstCard.getByRole("button", { name: /\+ 加入詢價/ }).click();

    await page
      .locator("header")
      .getByRole("button", { name: /詢價車/ })
      .click();

    const drawer = page.getByRole("dialog", { name: "詢價車" });
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText(E2E_FIXTURES.generalCatalogProduct.sku);
    await expect(drawer.getByRole("button", { name: /填寫聯絡資料並送出詢價/ })).toBeVisible();

    await mobileContext.close();
  });
});
