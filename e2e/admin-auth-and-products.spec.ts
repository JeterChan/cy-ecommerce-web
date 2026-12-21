import { expect, test } from "@playwright/test";
import { E2E_FIXTURES, E2E_STAFF } from "./e2e-db";

test.describe("Admin Auth Guard & Live Product Management", () => {
  test("redirects unauthenticated access to /admin/login and shows error on wrong password", async ({
    page,
  }) => {
    await page.goto("/admin/quotes");
    await expect(page).toHaveURL(/\/admin\/login/);

    await page.goto("/admin/products");
    await expect(page).toHaveURL(/\/admin\/login/);

    await page.getByPlaceholder("owner@junying.tw").fill(E2E_STAFF.email);
    await page.getByPlaceholder("請輸入密碼").fill("wrong-password-123");
    await page.getByRole("button", { name: "登入業主後台" }).click();

    await expect(page.getByText("帳號或密碼錯誤，請重新確認")).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("logs in, updates variant price and product active toggle with live storefront sync, restores state, and logs out", async ({
    page,
  }) => {
    const prod = E2E_FIXTURES.adminManagedProduct;

    // 1. Login
    await page.goto("/admin/login");
    await page.getByPlaceholder("owner@junying.tw").fill(E2E_STAFF.email);
    await page.getByPlaceholder("請輸入密碼").fill(E2E_STAFF.password);
    await page.getByRole("button", { name: "登入業主後台" }).click();
    await expect(page).toHaveURL(/\/admin\/quotes/);

    // 2. Navigate to Admin Products and search target SKU
    await page.getByRole("link", { name: "商品與規格管理" }).click();
    await expect(page).toHaveURL(/\/admin\/products/);

    await page.goto(`/admin/products?q=${encodeURIComponent(prod.sku)}`);
    const row = page.locator("tr", { hasText: prod.sku });
    await expect(row).toBeVisible();

    // 3. Change sale price from 600 to 980 and save
    const salePriceInput = row.getByPlaceholder("空白=需詢價");
    await salePriceInput.fill("980");
    await row.getByRole("button", { name: "儲存" }).click();
    await expect(row.getByText("✓ 已儲存")).toBeVisible();

    // Verify storefront reflects NT$ 980 immediately
    await page.goto(`/?q=${encodeURIComponent(prod.sku)}`);
    await expect(page.locator("article")).toHaveCount(1);
    await expect(page.locator("article").first()).toContainText("980");

    // 4. Deactivate product in admin -> hidden from storefront
    await page.goto(`/admin/products?q=${encodeURIComponent(prod.sku)}`);
    const rowForToggle = page.locator("tr", { hasText: prod.sku });
    await rowForToggle.getByRole("button", { name: "上架中" }).click();
    await expect(rowForToggle.getByRole("button", { name: "已下架" })).toBeVisible();

    await page.goto(`/?q=${encodeURIComponent(prod.sku)}`);
    await expect(page.locator("article")).toHaveCount(0);

    // 5. Restore active status and original price
    await page.goto(`/admin/products?q=${encodeURIComponent(prod.sku)}`);
    const rowRestore = page.locator("tr", { hasText: prod.sku });
    await rowRestore.getByRole("button", { name: "已下架" }).click();
    await expect(rowRestore.getByRole("button", { name: "上架中" })).toBeVisible();

    await rowRestore.getByPlaceholder("空白=需詢價").fill(String(prod.initialPrice));
    await rowRestore.getByRole("button", { name: "儲存" }).click();
    await expect(rowRestore.getByText("✓ 已儲存")).toBeVisible();

    // 6. Logout and verify session is cleared
    await page.getByRole("button", { name: "登出" }).click();
    await expect(page).toHaveURL(/\/admin\/login/);

    await page.goto("/admin/quotes");
    await expect(page).toHaveURL(/\/admin\/login/);
  });
});
