import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { products, productVariants, quotes } from "@/db/schema";
import { createSubmittedQuote } from "@/lib/quotes";
import { GET } from "@/app/api/quotes/[shareToken]/route";
import { createJsonRequest, getTestDb, resetAllTestTables } from "@/test-utils/integration-db";

describe("GET /api/quotes/[shareToken]", () => {
  const db = getTestDb();

  beforeEach(async () => {
    await resetAllTestTables(db);
  });

  it("returns 200 with public quote details and never leaks internalNotes", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "share-api-prod", name: "節慶花籃", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "SHARE-01",
        salePrice: "1500.00",
        status: "active",
      })
      .returning();

    const created = await createSubmittedQuote(db, {
      customerType: "company",
      companyName: "幸福商行",
      contactName: "張小姐",
      phone: "0912-000-222",
      email: "chang@happy.tw",
      shippingAddress: "台中市北區測試路 8 號",
      items: [{ variantId: variant.id, quantity: 2 }],
    });

    await db
      .update(quotes)
      .set({ internalNotes: "機密成本 800 元" })
      .where(eq(quotes.id, created.id));

    const res = await GET(
      createJsonRequest(`http://localhost:3000/api/quotes/${created.shareToken}`),
      { params: Promise.resolve({ shareToken: created.shareToken }) },
    );
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.quoteNumber).toBe(created.quoteNumber);
    expect(data.items).toHaveLength(1);
    expect("internalNotes" in data).toBe(false);
  });

  it("returns 404 when shareToken does not exist", async () => {
    const res = await GET(createJsonRequest("http://localhost:3000/api/quotes/does-not-exist"), {
      params: Promise.resolve({ shareToken: "does-not-exist" }),
    });
    expect(res.status).toBe(404);
  });
});
