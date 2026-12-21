import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { products, productVariants, quotes } from "@/db/schema";
import * as quoteNotifications from "@/lib/notifications/quote-notifications";
import { createSubmittedQuote } from "@/lib/quotes";
import { POST } from "@/app/api/quotes/[shareToken]/confirm/route";
import { createJsonRequest, getTestDb, resetAllTestTables } from "@/test-utils/integration-db";

describe("POST /api/quotes/[shareToken]/confirm", () => {
  const db = getTestDb();

  beforeEach(async () => {
    await resetAllTestTables(db);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("confirms a quoted quote with 200, triggers notifyQuoteAccepted, and returns 409 on invalid/repeat states", async () => {
    const notifySpy = vi
      .spyOn(quoteNotifications, "notifyQuoteAccepted")
      .mockResolvedValue(undefined);

    const [prod] = await db
      .insert(products)
      .values({ slug: "confirm-api-prod", name: "客製獎牌", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "CONF-01",
        salePrice: "600.00",
        status: "active",
      })
      .returning();

    const created = await createSubmittedQuote(db, {
      customerType: "company",
      contactName: "林經理",
      phone: "0922-111-222",
      email: "lin@example.com",
      shippingAddress: "台北市大安區測試路 20 號",
      items: [{ variantId: variant.id, quantity: 5 }],
    });

    // submitted status -> 409
    const submittedRes = await POST(
      createJsonRequest(`http://localhost:3000/api/quotes/${created.shareToken}/confirm`, {
        method: "POST",
      }),
      { params: Promise.resolve({ shareToken: created.shareToken }) },
    );
    expect(submittedRes.status).toBe(409);
    expect(notifySpy).not.toHaveBeenCalled();

    // Mark as quoted with future validUntil -> 200
    await db
      .update(quotes)
      .set({ status: "quoted", validUntil: "2099-12-31", quotedAt: new Date() })
      .where(eq(quotes.id, created.id));

    const okRes = await POST(
      createJsonRequest(`http://localhost:3000/api/quotes/${created.shareToken}/confirm`, {
        method: "POST",
      }),
      { params: Promise.resolve({ shareToken: created.shareToken }) },
    );
    expect(okRes.status).toBe(200);
    const confirmed = await okRes.json();
    expect(confirmed.status).toBe("accepted");
    expect(confirmed.acceptedAt).not.toBeNull();
    expect(notifySpy).toHaveBeenCalledTimes(1);

    // Repeat confirm -> 409
    const repeatRes = await POST(
      createJsonRequest(`http://localhost:3000/api/quotes/${created.shareToken}/confirm`, {
        method: "POST",
      }),
      { params: Promise.resolve({ shareToken: created.shareToken }) },
    );
    expect(repeatRes.status).toBe(409);
    expect(notifySpy).toHaveBeenCalledTimes(1);
  });

  it("returns 404 when shareToken does not exist", async () => {
    const res = await POST(
      createJsonRequest("http://localhost:3000/api/quotes/unknown-token/confirm", {
        method: "POST",
      }),
      { params: Promise.resolve({ shareToken: "unknown-token" }) },
    );
    expect(res.status).toBe(404);
  });
});
