import { expect, test } from "@playwright/test";
import pg from "pg";
import { E2E_DATABASE_URL, E2E_STAFF } from "./e2e-db";

test.describe.serial("B2B Quote Lifecycle E2E Smoke Tests", () => {
  let createdQuoteNumber = "";
  let sharePath = "";

  test.afterAll(async () => {
    if (!createdQuoteNumber) return;
    const pool = new pg.Pool({ connectionString: E2E_DATABASE_URL });
    try {
      await pool.query("DELETE FROM quotes WHERE quote_number = $1", [createdQuoteNumber]);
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
    await page
      .locator("header")
      .getByRole("button", { name: /詢價車/ })
      .click();
    const drawer = page.getByRole("dialog", { name: "詢價車" });
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText("最終金額與運費以業主正式報價為準");

    // Fill guest checkout form and submit
    await drawer.getByRole("button", { name: /填寫聯絡資料並送出詢價/ }).click();
    await drawer.getByPlaceholder("選填，例如：〇〇股份有限公司").fill("E2E 測試企業社");
    await drawer.getByPlaceholder("王小明").fill("王測試");
    await drawer.getByPlaceholder("0912-345-678").fill("0900-123-456");
    await drawer.getByPlaceholder("04-7624868 #123").fill("04-7624868");
    await drawer.getByPlaceholder("name@company.com").fill("e2e@example.com");
    await drawer.getByPlaceholder(/縣市／鄉鎮區／詳細地址/).fill("彰化市崙平南路 139-3 號");

    await drawer.getByRole("button", { name: "送出詢價單" }).click();

    // Capture quote number and share_token link
    await expect(drawer).toContainText("詢價單已成功送出");
    const numberText = await drawer.locator("span.font-mono").first().textContent();
    expect(numberText).toMatch(/^QT-\d{8}-[A-Z0-9]{6}$/);
    createdQuoteNumber = (numberText ?? "").trim();

    const quoteLink = drawer.getByRole("link", {
      name: "檢視報價單／列印或另存 PDF",
    });
    sharePath = (await quoteLink.getAttribute("href")) ?? "";
    expect(sharePath).toMatch(/^\/quotes\/[A-Za-z0-9_-]+$/);
    await expect(drawer).toContainText("加入 LINE 官方帳號好友");
  });

  test("2. Staff logs into /admin, prices the Unpriced Variant, adds shipping, and marks quoted", async ({
    page,
  }) => {
    expect(createdQuoteNumber).toBeTruthy();

    await page.goto("/admin/login");
    await page.getByPlaceholder("owner@junying.tw").fill(E2E_STAFF.email);
    await page.getByPlaceholder("請輸入密碼").fill(E2E_STAFF.password);
    await page.getByRole("button", { name: "登入業主後台" }).click();

    await expect(page).toHaveURL(/\/admin\/quotes/);

    // Search for the created quote
    await page.getByPlaceholder("搜尋單號、公司、聯絡人、電話…").fill(createdQuoteNumber);
    await page.getByRole("button", { name: "搜尋" }).click();

    const row = page.locator("tr", { hasText: createdQuoteNumber });
    await expect(row).toBeVisible();
    await row.getByRole("link", { name: "編輯／報價" }).click();
    await expect(page).toHaveURL(/\/admin\/quotes\/[0-9a-f-]+/);

    // Verify direct link to classic order form format
    const classicLink = page.getByRole("link", { name: "傳統訂購單格式 ↗" });
    await expect(classicLink).toBeVisible();
    const classicHref = (await classicLink.getAttribute("href")) ?? "";
    expect(classicHref).toMatch(/\/quotes\/[A-Za-z0-9_-]+\?format=classic$/);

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

    await page.getByRole("button", { name: /儲存並送出正式報價/ }).click();

    await expect(page.getByText(/已更新報價單並切換狀態為「已正式報價/)).toBeVisible();
  });

  test("3. Customer looks up quote without login, verifies printable 8-column order layout & LINE OA card, and confirms (accepted)", async ({
    browser,
  }) => {
    expect(sharePath).toBeTruthy();

    // Fresh guest context (no admin cookies)
    const guestContext = await browser.newContext();
    const page = await guestContext.newPage();

    // Test guest quote lookup from homepage
    await page.goto("/");
    await page.getByRole("button", { name: "查詢詢價單" }).click();
    const lookupDialog = page.getByRole("dialog", { name: "查詢詢價單進度" });
    await lookupDialog.getByPlaceholder(/QT-/).fill(createdQuoteNumber);
    await lookupDialog.getByPlaceholder(/0912-345-678/).fill("e2e@example.com");
    await lookupDialog.getByRole("button", { name: "開啟報價單" }).click();

    await expect(page).toHaveURL(new RegExp(`${sharePath}$`));

    await expect(page.locator("article")).toContainText("駿英企業社 詢價單／報價單");
    await expect(page.locator("article")).toContainText("04-7624868");
    await expect(page.locator("article")).toContainText("彰化市崙平南路139-3號");
    await expect(page.locator("article")).toContainText(createdQuoteNumber);
    await expect(page.locator("article")).toContainText("E2E 測試企業社");
    await expect(page.locator("article")).toContainText("NT$ 1,500");
    await expect(page.locator("article")).toContainText("NT$ 250");

    // Print button & LINE OA card present; no copy LINE summary button
    const printBtn = page.getByRole("button", { name: "列印／另存 PDF" });
    const confirmBtn = page.getByRole("button", { name: "✓ 確認此報價單" });
    await expect(printBtn).toBeVisible();
    await expect(confirmBtn).toBeVisible();
    await expect(page.getByRole("button", { name: /複製 LINE/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "加入 LINE 官方帳號好友" })).toBeVisible();

    // Verify print media mode hides screen-only action buttons (.no-print)
    await page.emulateMedia({ media: "print" });
    await expect(printBtn).toBeHidden();
    await expect(confirmBtn).toBeHidden();
    await expect(page.locator("article")).toBeVisible();
    await page.emulateMedia({ media: "screen" });

    // Customer switches to classic order form format and verifies 1:1 grid & print media
    const classicToggleBtn = page.getByRole("button", { name: "傳統訂購單格式" });
    const modernToggleBtn = page.getByRole("button", { name: "線上報價單" });
    await classicToggleBtn.click();

    await expect(page.locator("article")).toContainText("駿 英 企 業 社 訂 購 單");
    await expect(page.locator("article")).toContainText("訂貨單位");
    await expect(page.locator("article")).toContainText("訂單內容");
    await expect(page.locator("article")).toContainText(createdQuoteNumber);
    await expect(page.locator("article")).toContainText("E2E 測試企業社");
    await expect(page.locator("article")).toContainText("NT$ 1,500");
    await expect(page.locator("article")).toContainText("運費 NT$ 250");
    await expect(page.locator('[data-testid="classic-order-item-row"]')).toHaveCount(20);
    await expect(page.locator("article tbody tr").last()).toContainText("合計");

    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".no-print").first()).toBeHidden();
    await expect(page.locator("article")).toBeVisible();
    const printTableFontSize = await page
      .locator("article table")
      .first()
      .evaluate((el) => getComputedStyle(el).fontSize);
    expect(printTableFontSize).toBe("12px");
    await page.emulateMedia({ media: "screen" });

    // Customer confirms the quote directly from classic mode toolbar
    await expect(confirmBtn).toBeVisible();
    await confirmBtn.click();

    await expect(page.getByText(/確認此報價單，駿英企業社將盡速為您安排/)).toBeVisible();
    await expect(confirmBtn).toBeHidden();

    // Switch back to modern quote view -> title switches to 駿英企業社 訂購單
    await modernToggleBtn.click();
    await expect(page.locator("article")).toContainText("駿英企業社 訂購單");

    await guestContext.close();
  });
});
