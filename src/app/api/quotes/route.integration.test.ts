import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRateLimits, products, productVariants, quotes } from "@/db/schema";
import * as quoteNotifications from "@/lib/notifications/quote-notifications";
import { POST } from "@/app/api/quotes/route";
import { createJsonRequest, getTestDb, resetAllTestTables } from "@/test-utils/integration-db";

describe("POST /api/quotes", () => {
  const db = getTestDb();

  async function seedActiveVariant(skuCode = "API-Q-01") {
    const [prod] = await db
      .insert(products)
      .values({ slug: `api-quote-prod-${skuCode.toLowerCase()}`, name: "春節禮盒", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode,
        variantName: "標準組",
        salePrice: "1000.00",
        unit: "盒",
        isDiscountEligible: true,
        status: "active",
      })
      .returning();
    return variant;
  }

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

    const variant = await seedActiveVariant("API-Q-01");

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

  it("rejects non-empty honeypot website field with 400 without inserting quote or sending notifications", async () => {
    const notifySpy = vi
      .spyOn(quoteNotifications, "notifyQuoteSubmitted")
      .mockResolvedValue(undefined);
    const variant = await seedActiveVariant("API-Q-HP");

    const spamRes = await POST(
      createJsonRequest("http://localhost:3000/api/quotes", {
        method: "POST",
        body: {
          customerType: "company",
          contactName: "Spam Bot",
          phone: "0912-345-678",
          email: "spam@example.com",
          shippingAddress: "台北市測試路 1 號",
          website: "https://spam.example.com",
          items: [{ variantId: variant.id, quantity: 1 }],
        },
      }),
    );

    expect(spamRes.status).toBe(400);
    expect(await db.select().from(quotes)).toHaveLength(0);
    expect(notifySpy).not.toHaveBeenCalled();

    const blankRes = await POST(
      createJsonRequest("http://localhost:3000/api/quotes", {
        method: "POST",
        body: {
          customerType: "company",
          contactName: "正常客戶",
          phone: "0912-345-678",
          email: "human@example.com",
          shippingAddress: "彰化市正常路 2 號",
          website: "   ",
          items: [{ variantId: variant.id, quantity: 1 }],
        },
      }),
    );

    expect(blankRes.status).toBe(201);
    expect(await db.select().from(quotes)).toHaveLength(1);
    expect(notifySpy).toHaveBeenCalledTimes(1);
  });

  it("enforces 5 requests per 10 minutes per IP using first x-forwarded-for address and isolates different IPs", async () => {
    const notifySpy = vi
      .spyOn(quoteNotifications, "notifyQuoteSubmitted")
      .mockResolvedValue(undefined);
    const variant = await seedActiveVariant("API-Q-RL");

    const payload = {
      customerType: "company",
      contactName: "限流測試",
      phone: "0912-000-111",
      email: "ratelimit@example.com",
      shippingAddress: "彰化市限流路 1 號",
      items: [{ variantId: variant.id, quantity: 1 }],
    };

    for (let i = 0; i < 5; i += 1) {
      const forwardedFor = i % 2 === 0 ? "203.0.113.10, 10.0.0.1" : "203.0.113.10, 10.0.0.2";
      const res = await POST(
        createJsonRequest("http://localhost:3000/api/quotes", {
          method: "POST",
          headers: { "x-forwarded-for": forwardedFor },
          body: payload,
        }),
      );
      expect(res.status).toBe(201);
    }

    const blockedRes = await POST(
      createJsonRequest("http://localhost:3000/api/quotes", {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.10, 192.168.1.9" },
        body: payload,
      }),
    );
    expect(blockedRes.status).toBe(429);
    const retryAfter = Number(blockedRes.headers.get("retry-after"));
    expect(Number.isFinite(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThan(0);

    expect(await db.select().from(quotes)).toHaveLength(5);
    expect(notifySpy).toHaveBeenCalledTimes(5);

    const otherIpRes = await POST(
      createJsonRequest("http://localhost:3000/api/quotes", {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.11" },
        body: payload,
      }),
    );
    expect(otherIpRes.status).toBe(201);
    expect(await db.select().from(quotes)).toHaveLength(6);
    expect(notifySpy).toHaveBeenCalledTimes(6);
  });

  it("resets hit_count to 1 and allows request after rate-limit window expires", async () => {
    vi.spyOn(quoteNotifications, "notifyQuoteSubmitted").mockResolvedValue(undefined);
    const variant = await seedActiveVariant("API-Q-EXP");

    const payload = {
      customerType: "company",
      contactName: "視窗重置測試",
      phone: "0912-222-333",
      email: "reset@example.com",
      shippingAddress: "彰化市重置路 1 號",
      items: [{ variantId: variant.id, quantity: 1 }],
    };

    for (let i = 0; i < 5; i += 1) {
      const res = await POST(
        createJsonRequest("http://localhost:3000/api/quotes", {
          method: "POST",
          headers: { "x-forwarded-for": "203.0.113.20" },
          body: payload,
        }),
      );
      expect(res.status).toBe(201);
    }

    const blockedRes = await POST(
      createJsonRequest("http://localhost:3000/api/quotes", {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.20" },
        body: payload,
      }),
    );
    expect(blockedRes.status).toBe(429);

    await db
      .update(apiRateLimits)
      .set({ resetAt: new Date(Date.now() - 60_000) })
      .where(eq(apiRateLimits.key, "quotes_submit:203.0.113.20"));

    const afterExpiryRes = await POST(
      createJsonRequest("http://localhost:3000/api/quotes", {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.20" },
        body: payload,
      }),
    );
    expect(afterExpiryRes.status).toBe(201);

    const [row] = await db
      .select()
      .from(apiRateLimits)
      .where(eq(apiRateLimits.key, "quotes_submit:203.0.113.20"));
    expect(row?.hitCount).toBe(1);
  });
});
