import { beforeEach, describe, expect, it } from "vitest";
import { products, productVariants } from "@/db/schema";
import { createSubmittedQuote } from "@/lib/quotes";
import { POST } from "@/app/api/quotes/lookup/route";
import { createJsonRequest, getTestDb, resetAllTestTables } from "@/test-utils/integration-db";

describe("POST /api/quotes/lookup", () => {
  const db = getTestDb();

  beforeEach(async () => {
    await resetAllTestTables(db);
  });

  it("returns 200 with shareToken when quoteNumber and mobile/landline/email match", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "lookup-api-prod", name: "中秋禮盒", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "LK-01",
        salePrice: "900.00",
        status: "active",
      })
      .returning();

    const created = await createSubmittedQuote(db, {
      customerType: "company",
      contactName: "許先生",
      phone: "0933-444-555",
      landlinePhone: "04-762-4868",
      email: "hsu@example.com",
      shippingAddress: "彰化市測試路 3 號",
      items: [{ variantId: variant.id, quantity: 3 }],
    });

    for (const contact of ["0933444555", "047624868", "HSU@EXAMPLE.COM"]) {
      const res = await POST(
        createJsonRequest("http://localhost:3000/api/quotes/lookup", {
          method: "POST",
          body: { quoteNumber: created.quoteNumber, contact },
        }),
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.shareToken).toBe(created.shareToken);
      expect(data.quoteNumber).toBe(created.quoteNumber);
    }
  });

  it("returns 404 on mismatch and 400 on missing fields or invalid JSON", async () => {
    const badJson = await POST(
      createJsonRequest("http://localhost:3000/api/quotes/lookup", {
        method: "POST",
        rawBody: "not-json",
      }),
    );
    expect(badJson.status).toBe(400);

    const missingFields = await POST(
      createJsonRequest("http://localhost:3000/api/quotes/lookup", {
        method: "POST",
        body: { quoteNumber: "QT-20261218-AAAAAA", contact: "" },
      }),
    );
    expect(missingFields.status).toBe(400);

    const notFound = await POST(
      createJsonRequest("http://localhost:3000/api/quotes/lookup", {
        method: "POST",
        body: { quoteNumber: "QT-20261218-ZZZZZZ", contact: "0912345678" },
      }),
    );
    expect(notFound.status).toBe(404);
  });

  it("enforces 10 requests per 5 minutes per IP and isolates different IPs", async () => {
    const payload = { quoteNumber: "QT-20261218-ZZZZZZ", contact: "0912345678" };

    for (let i = 0; i < 10; i += 1) {
      const res = await POST(
        createJsonRequest("http://localhost:3000/api/quotes/lookup", {
          method: "POST",
          headers: { "x-forwarded-for": "198.51.100.10, 10.0.0.1" },
          body: payload,
        }),
      );
      expect(res.status).toBe(404);
    }

    const blockedRes = await POST(
      createJsonRequest("http://localhost:3000/api/quotes/lookup", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.10" },
        body: payload,
      }),
    );
    expect(blockedRes.status).toBe(429);
    const retryAfter = Number(blockedRes.headers.get("retry-after"));
    expect(Number.isFinite(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThan(0);

    const otherIpRes = await POST(
      createJsonRequest("http://localhost:3000/api/quotes/lookup", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.11" },
        body: payload,
      }),
    );
    expect(otherIpRes.status).toBe(404);
  });
});
