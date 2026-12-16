import { expect, test } from "@playwright/test";
import pg from "pg";

const DATABASE_URL =
  process.env.DATABASE_URL ??
  "postgresql://cy_admin:cy_dev_password@localhost:5432/cy_ecommerce";

test.describe.serial("B2B Quote Lifecycle E2E Smoke Tests", () => {
  let createdQuoteNumber = "";
  let sharePath = "";

  test.afterAll(async () => {
    if (!createdQuoteNumber) return;
    const pool = new pg.Pool({ connectionString: DATABASE_URL });
    try {
      await pool.query("DELETE FROM quotes WHERE quote_number = $1", [
        createdQuoteNumber,
      ]);
    } finally {
      await pool.end();
    }
  });

  test("1. Customer searches, paginates (20/page), adds Unpriced Variant, and submits Quote without login", async ({
    page,
  }) => {
    await page.goto("/");

    // Verify 20 products on page 1 and paginate to page 2
    await expect(page.locator("article")).toHaveCount(20);
    await page.getByRole("link", { name: "下一頁 →" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.locator("article")).toHaveCount(20);

    // Filter to Unpriced Variants
    await page.getByRole("link", { name: /僅看未標價需詢價/ }).click();
    await expect(page).toHaveURL(/unpriced=1/);
    const firstCard = page.locator("article").first();
    await expect(firstCard).toContainText("需詢價");

    // Add first Unpriced Variant to Quote Drawer
    await firstCard.getByRole("button", { name: /\+ 加入詢價/ }).click();

    // Open Quote Drawer and verify manual confirmation warning
    await page.locator("header").getByRole("button", { name: /詢價車/ }).click();
    const drawer = page.getByRole("dialog", { name: "詢價車" });
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText("最終金額與運費以業主正式報價為準");

    // Fill guest checkout form and submit
    await drawer
      .getByRole("button", { name: /填寫聯絡資料並送出詢價/ })
      .click();
    await drawer.getByPlaceholder("王小明").fill("王測試");
    await drawer.getByPlaceholder("選填").first().fill("E2E 測試企業社");
    await drawer.getByPlaceholder("0912-345-678").fill("0900-123-456");

    await drawer.getByRole("button", { name: "送出詢價單" }).click();

    // Capture quote number and share_token link
    await expect(drawer).toContainText("詢價單已成功送出");
    const numberText = await drawer.locator("span.font-mono").first().textContent();
    expect(numberText).toMatch(/^QT-\d{8}-[A-Z0-9]{6}$/);
    createdQuoteNumber = (numberText ?? "").trim();

    const quoteLink = drawer.getByRole("link", { name: "檢視專屬報價單頁面" });
    sharePath = (await quoteLink.getAttribute("href")) ?? "";
    expect(sharePath).toMatch(/^\/quotes\/[A-Za-z0-9_-]+$/);
  });

  test("2. Staff logs into /admin, prices the Unpriced Variant, adds shipping, and marks quoted", async ({
    page,
  }) => {
    expect(createdQuoteNumber).toBeTruthy();

    await page.goto("/admin/login");
    await page.getByPlaceholder("owner@junying.tw").fill("owner@junying.tw");
    await page.getByPlaceholder("請輸入密碼").fill("junying-dev-pass");
    await page.getByRole("button", { name: "登入業主後台" }).click();

    await expect(page).toHaveURL(/\/admin\/quotes/);

    // Search for the created quote
    await page
      .getByPlaceholder("搜尋單號、公司、聯絡人、電話…")
      .fill(createdQuoteNumber);
    await page.getByRole("button", { name: "搜尋" }).click();

    const row = page.locator("tr", { hasText: createdQuoteNumber });
    await expect(row).toBeVisible();
    await row.getByRole("link", { name: "編輯／報價" }).click();
    await expect(page).toHaveURL(/\/admin\/quotes\/[0-9a-f-]+/);

    // Fill unitPrice for the unpriced item and shippingFee
    await page.getByPlaceholder("待補價").first().fill("1500");

    // Set shippingFee (first numeric input in Fees section)
    const shippingInput = page
      .locator("label", { hasText: "運費 (NT$)" })
      .locator("..")
      .locator("input");
    await shippingInput.fill("250");

    const validUntilInput = page.locator('input[type="date"]');
    await validUntilInput.fill("2027-12-31");

    await page
      .getByRole("button", { name: /儲存並送出正式報價/ })
      .click();

    await expect(page.getByText(/已更新報價單並切換狀態為「已正式報價/)).toBeVisible();
  });

  test("3. Customer opens /quotes/[share_token], verifies printable layout & LINE summary, and confirms (accepted)", async ({
    browser,
  }) => {
    expect(sharePath).toBeTruthy();

    // Fresh guest context (no admin cookies)
    const guestContext = await browser.newContext();
    const page = await guestContext.newPage();

    await page.goto(sharePath);

    await expect(page.locator("article")).toContainText("駿英企業社 正式報價單");
    await expect(page.locator("article")).toContainText(createdQuoteNumber);
    await expect(page.locator("article")).toContainText("E2E 測試企業社");
    await expect(page.locator("article")).toContainText("NT$ 1,500");
    await expect(page.locator("article")).toContainText("NT$ 250");

    // Print & LINE summary buttons present
    await expect(
      page.getByRole("button", { name: "列印／另存 PDF" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "複製 LINE 報價摘要" }),
    ).toBeVisible();

    // Customer confirms the quote
    const confirmBtn = page.getByRole("button", { name: "✓ 確認此報價單" });
    await expect(confirmBtn).toBeVisible();
    await confirmBtn.click();

    await expect(page.getByText(/確認此報價單，駿英企業社將盡速為您安排/)).toBeVisible();
    await expect(confirmBtn).toBeHidden();

    await guestContext.close();
  });
});
