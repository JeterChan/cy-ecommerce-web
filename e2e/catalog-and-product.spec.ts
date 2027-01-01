import { expect, test } from "@playwright/test";
import { E2E_FIXTURES } from "./e2e-db";

test.describe("Catalog Search, Filters, Product Detail & Quote Cart Persistence", () => {
  test("displays updated catalog title, year-free edition tabs, and scaled screen typography", async ({
    page,
  }) => {
    await page.goto("/");

    // 1. Page title & Header brand title
    await expect(page).toHaveTitle("駿英企業社商品目錄");
    await expect(page.locator("header")).toContainText("駿英企業社商品目錄");

    // 2. Edition tabs: concrete year-free labels only
    const allTab = page.getByRole("link", { name: "全部目錄", exact: true });
    const springTab = page.getByRole("link", { name: "春節 EDM", exact: true });
    const generalTab = page.getByRole("link", {
      name: "辦公展示、獎盃與清潔擴音 EDM",
      exact: true,
    });
    await expect(allTab).toBeVisible();
    await expect(springTab).toBeVisible();
    await expect(generalTab).toBeVisible();
    await expect(page.getByRole("link", { name: "2026 春節 EDM" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "2025 聖誕節 EDM" })).toHaveCount(0);

    for (const tab of [allTab, springTab, generalTab]) {
      const text = (await tab.textContent()) ?? "";
      expect(text).not.toMatch(/2025|2026|2027/);
    }

    // 3. Computed font sizes on screen (rem-scaled +1 step via @theme)
    const bodyFontSize = await page.evaluate(() => getComputedStyle(document.body).fontSize);
    const cardHeadingFontSize = await page
      .locator("article h3")
      .first()
      .evaluate((el) => getComputedStyle(el).fontSize);
    const tabFontSize = await allTab.evaluate((el) => getComputedStyle(el).fontSize);
    const skuBadgeFontSize = await page
      .locator("article span.font-mono")
      .first()
      .evaluate((el) => getComputedStyle(el).fontSize);

    expect(bodyFontSize).toBe("18px");
    expect(cardHeadingFontSize).toBe("16px");
    expect(tabFontSize).toBe("16px");
    expect(skuBadgeFontSize).toBe("14px");
  });

  test("filters by edition, category, attribute tag, and search query with URL sync", async ({
    page,
  }) => {
    await page.goto("/");

    // 1. Edition tab filter -> 辦公展示、獎盃與清潔擴音 EDM
    await page.getByRole("link", { name: "辦公展示、獎盃與清潔擴音 EDM", exact: true }).click();
    await expect(page).toHaveURL(/edition=2026_09/);
    await expect(page.locator("article")).toHaveCount(1);
    await expect(page.locator("article").first()).toContainText(
      E2E_FIXTURES.generalCatalogProduct.sku,
    );

    // 2. Switch to 春節 EDM + filter by child category DIY燈籠 + tag 台灣製造
    await page.getByRole("link", { name: "春節 EDM", exact: true }).click();
    await expect(page).toHaveURL(/edition=2027_01/);

    await page
      .locator("aside")
      .getByRole("link", { name: /DIY燈籠/ })
      .click();
    await expect(page).toHaveURL(/category=diy-lantern/);

    await page
      .locator("aside")
      .getByRole("link", { name: /台灣製造/ })
      .click();
    await expect(page).toHaveURL(/tags=made-in-taiwan/);

    // Multi-variant lantern has 2 variants in this edition/category/tag
    await expect(page.locator("article")).toHaveCount(2);
    await expect(page.locator("main")).toContainText(E2E_FIXTURES.multiVariantProduct.name);

    // 3. Search by SKU narrows to 1 variant
    const searchInput = page.locator("header").getByRole("searchbox").first();
    await searchInput.fill(E2E_FIXTURES.multiVariantProduct.largeSku);
    await page.locator("header").getByRole("button", { name: "搜尋" }).first().click();
    await expect(page).toHaveURL(new RegExp(`q=${E2E_FIXTURES.multiVariantProduct.largeSku}`));
    await expect(page.locator("article")).toHaveCount(1);
    await expect(page.locator("article").first()).toContainText(
      E2E_FIXTURES.multiVariantProduct.largeSku,
    );
  });

  test("switches variants on product detail page, shows oversize & MOQ notices, and persists cart across reload", async ({
    page,
  }) => {
    const mv = E2E_FIXTURES.multiVariantProduct;
    await page.goto(`/products/${mv.slug}`);

    await expect(page.getByRole("heading", { name: mv.name })).toBeVisible();

    // Variants are sorted by skuCode ASC, so E2E-LNT-L (oversize 170cm, MOQ 2) is selected first
    await expect(page.getByText(`貨號 ${mv.largeSku}`)).toBeVisible();
    await expect(page.getByText(`最低訂購量：${mv.largeMoq} 組`)).toBeVisible();
    await expect(page.getByText("超材運費提醒：")).toBeVisible();
    await expect(page.getByText(/合計 170 cm/)).toBeVisible();

    // Switch to smallSku (MOQ 5, not oversize)
    await page.getByRole("button", { name: new RegExp(mv.smallSku) }).click();
    await expect(page.getByText(`貨號 ${mv.smallSku}`)).toBeVisible();
    await expect(page.getByText(`最低訂購量：${mv.smallMoq} 組`)).toBeVisible();
    await expect(page.getByText("超材運費提醒：")).toBeHidden();

    // Switch back to largeSku and add to quote cart
    await page.getByRole("button", { name: new RegExp(mv.largeSku) }).click();
    await expect(page.getByText(`貨號 ${mv.largeSku}`)).toBeVisible();
    await page.getByRole("button", { name: /加入詢價車|加入詢價/ }).click();

    // Reload page and verify localStorage persistence in Quote Drawer
    await page.reload();
    await page
      .locator("header")
      .getByRole("button", { name: /詢價車/ })
      .click();

    const drawer = page.getByRole("dialog", { name: "詢價車" });
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText(mv.largeSku);
    await expect(drawer).toContainText(mv.name);
    await expect(drawer).toContainText("NT$ 2,400"); // 2 * 1200
  });
});
