import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { products, productVariants } from "@/db/schema";
import * as quoteNotifications from "@/lib/notifications/quote-notifications";
import { POST } from "@/app/api/quotes/route";
import { createJsonRequest, getTestDb, resetAllTestTables } from "@/test-utils/integration-db";

describe("POST /api/quotes", () => {
  const db = getTestDb();

  beforeEach(async () => {
    await resetAllTestTables(db);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates quote with 201 and triggers notifyQuoteSubmitted", async () => {
    const notifySpy = vi
      .spyOn(quoteNotifications, "notifyQuoteSubmitted")
      .mockResolvedValue(undefined);

    const [prod] = await db
      .insert(products)
      .values({ slug: "api-quote-prod", name: "春節禮盒", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "API-Q-01",
        variantName: "標準組",
        salePrice: "1000.00",
        unit: "盒",
        isDiscountEligible: true,
        status: "active",
      })
      .returning();

    const res = await POST(
      createJsonRequest("http://localhost:3000/api/quotes", {
        method: "POST",
        body: {
          customerType: "company",
          companyName: "駿英測試公司",
          contactName: "王大明",
          phone: "0912-345-678",
          email: "buyer@example.com",
          shippingAddress: "彰化市中山路 100 號",
          items: [{ variantId: variant.id, quantity: 10 }],
        },
      }),
    );

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.status).toBe("submitted");
    expect(data.quoteNumber).toMatch(/^QT-\d{8}-[A-Z0-9]{6}$/);
    expect(data.totals.estimatedTotal).toBe(9600);

    expect(notifySpy).toHaveBeenCalledTimes(1);
    expect(notifySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        quoteNumber: data.quoteNumber,
        shareToken: data.shareToken,
        email: "buyer@example.com",
        totalAmount: 9600,
      }),
      expect.objectContaining({ baseUrl: expect.any(String) }),
    );
  });

  it("returns 400 on malformed JSON or QuoteValidationError without sending notifications", async () => {
    const notifySpy = vi.spyOn(quoteNotifications, "notifyQuoteSubmitted");

    const badJsonRes = await POST(
      createJsonRequest("http://localhost:3000/api/quotes", {
        method: "POST",
        rawBody: "{invalid",
      }),
    );
    expect(badJsonRes.status).toBe(400);

    const validationRes = await POST(
      createJsonRequest("http://localhost:3000/api/quotes", {
        method: "POST",
        body: {
          customerType: "individual",
          contactName: "陳小姐",
          phone: "0911-111-111",
          email: "chen@example.com",
          shippingAddress: "彰化市測試路 1 號",
          items: [],
        },
      }),
    );
    expect(validationRes.status).toBe(400);
    const errBody = await validationRes.json();
    expect(errBody.error).toContain("至少需要一項商品");
    expect(notifySpy).not.toHaveBeenCalled();
  });
});
