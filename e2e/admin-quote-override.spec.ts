import { expect, test } from "@playwright/test";
import { E2E_FIXTURES, E2E_STAFF } from "./e2e-db";

test.describe("Admin Quote Manual Discount Override & Resend Button", () => {
  test("preserves manual discount override across reload and partial note save, and shows resend button when quoted", async ({
    page,
  }) => {
    // 1. Lookup variant ID for E2E-LNT-L (salePrice: 1200)
    const productsRes = await page.request.get(
      `/api/products?q=${encodeURIComponent(E2E_FIXTURES.multiVariantProduct.largeSku)}`,
    );
    expect(productsRes.ok()).toBe(true);
    const productsData = (await productsRes.json()) as {
      items: Array<{ variantId: string; skuCode: string }>;
    };
    const targetVariant = productsData.items.find(
      (item) => item.skuCode === E2E_FIXTURES.multiVariantProduct.largeSku,
    );
    expect(targetVariant).toBeDefined();

    // 2. Submit a quote (10 * 1200 = 12,000 -> auto tier 0.96 -> NT$ 11,520)
    const createQuoteRes = await page.request.post("/api/quotes", {
      data: {
        customerType: "company",
        companyName: "E2E 特批折數測試公司",
        contactName: "陳採購",
        phone: "0912-345-678",
        email: "override-e2e@example.com",
        shippingAddress: "彰化市崙平南路 139-3 號",
        items: [{ variantId: targetVariant!.variantId, quantity: 10 }],
      },
    });
    expect(createQuoteRes.status()).toBe(201);
    const createdQuote = (await createQuoteRes.json()) as { id: string };

    // 3. Authenticate as staff
    const loginRes = await page.request.post("/api/admin/auth/login", {
      data: { email: E2E_STAFF.email, password: E2E_STAFF.password },
    });
    expect(loginRes.ok()).toBe(true);

    // 4. Open admin quote editor
    await page.goto(`/admin/quotes/${createdQuote.id}`);

    const discountInput = page
      .locator("label", { hasText: "手動折數" })
      .locator("..")
      .locator("input");
    const notesInput = page
      .locator("label", { hasText: "業主內部備註" })
      .locator("..")
      .locator("textarea");
    const saveButton = page.getByRole("button", { name: "儲存修改（維持目前狀態）" });

    // Auto tier 0.96 -> NT$ 11,520
    await expect(page.getByText("NT$ 11,520")).toBeVisible();

    // 5. Save manual override 0.85 -> NT$ 10,200 and verify reload pre-fills 0.85
    await discountInput.fill("0.85");
    await saveButton.click();
    await expect(page.getByText(/已儲存/)).toBeVisible();
    await expect(page.getByText("NT$ 10,200")).toBeVisible();

    await page.reload();
    await expect(discountInput).toHaveValue("0.85");
    await expect(page.getByText("NT$ 10,200")).toBeVisible();

    // 6. Edit internal notes and click routine save -> manual override stays 0.85
    await notesInput.fill("已透過 LINE 確認特批折數");
    await saveButton.click();
    await expect(page.getByText(/已儲存/)).toBeVisible();

    await page.reload();
    await expect(discountInput).toHaveValue("0.85");
    await expect(page.getByText("NT$ 10,200")).toBeVisible();
    await expect(notesInput).toHaveValue("已透過 LINE 確認特批折數");

    // 7. Send formal quote -> button label switches to resend formal quote
    await page.getByRole("button", { name: "儲存並送出正式報價（轉為「已正式報價」）" }).click();
    await expect(page.getByText(/已正式報價/)).toBeVisible();
    await expect(page.getByRole("button", { name: "儲存並重寄正式報價" })).toBeVisible();
  });
});
