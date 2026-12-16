import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { products, productVariants, quoteItems, quotes } from "@/db/schema";
import {
  confirmQuoteByShareToken,
  createSubmittedQuote,
  getQuoteByShareToken,
  QuoteNotFoundError,
  QuoteStateError,
  QuoteValidationError,
} from "@/lib/quotes";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://cy_admin:cy_dev_password@localhost:5432/cy_ecommerce_test";

const { db, pool } = createDb(TEST_DB_URL);

async function resetTables() {
  await db.delete(quoteItems);
  await db.delete(quotes);
  await db.delete(productVariants);
  await db.delete(products);
}

describe("createSubmittedQuote (against real PostgreSQL)", () => {
  beforeEach(async () => {
    await resetTables();
  });

  afterAll(async () => {
    await resetTables();
    await pool.end();
  });

  it("ignores tampered client prices, snapshots DB variants, and computes tiered totals", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "quote-test-prod", name: "春節燈籠組", isActive: true })
      .returning();

    const [vEligible] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "QT-ELIG-01",
        variantName: "大號",
        salePrice: "5000.00",
        unit: "組",
        isDiscountEligible: true,
        minOrderQty: 1,
        status: "active",
      })
      .returning();

    const [vIneligible] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "QT-INELIG-01",
        variantName: "擴大機",
        salePrice: "12000.00",
        unit: "台",
        isDiscountEligible: false,
        minOrderQty: 1,
        status: "active",
      })
      .returning();

    const [vUnpriced] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "QT-UNPRICED-01",
        variantName: "客製獎盃",
        salePrice: null,
        unit: "座",
        isDiscountEligible: true,
        minOrderQty: 2,
        status: "active",
      })
      .returning();

    // Deliberately pass tampered unitPrice fields to ensure server ignores them
    const created = await createSubmittedQuote(db, {
      customerType: "company",
      companyName: "測試股份有限公司",
      contactName: "王小明",
      taxId: "12345678",
      phone: "0912-345-678",
      lineId: "wang_line",
      shippingAddress: "台北市信義區測試路 1 號",
      paymentMethod: "bank_transfer",
      buyerNotes: "請協助提供報價單",
      items: [
        {
          variantId: vEligible.id,
          quantity: 4,
          customRequest: "需印公司 Logo",
          // @ts-expect-error testing runtime tamper resistance
          unitPrice: 1,
        },
        {
          variantId: vIneligible.id,
          quantity: 1,
          // @ts-expect-error testing runtime tamper resistance
          unitPrice: 1,
        },
        {
          variantId: vUnpriced.id,
          quantity: 3,
          customRequest: "刻字內容另附",
        },
      ],
    });

    expect(created.status).toBe("submitted");
    expect(created.quoteNumber).toMatch(/^QT-\d{8}-[A-Z0-9]{6}$/);
    expect(created.shareToken.length).toBeGreaterThanOrEqual(24);

    // 4 * 5000 = 20,000 eligible => 92折 (0.92), discount = 1,600
    // + 12,000 ineligible => total = 30,400
    expect(created.totals.subtotalEligible).toBe(20_000);
    expect(created.totals.subtotalIneligible).toBe(12_000);
    expect(created.totals.discountRate).toBe(0.92);
    expect(created.totals.discountAmount).toBe(1_600);
    expect(created.totals.estimatedTotal).toBe(30_400);
    expect(created.totals.hasUnpricedItems).toBe(true);

    // Verify persisted rows in DB
    const [savedQuote] = await db
      .select()
      .from(quotes)
      .where(eq(quotes.id, created.id));
    expect(savedQuote).toBeDefined();
    expect(Number(savedQuote.totalAmount)).toBe(30_400);
    expect(savedQuote.shareToken).toBe(created.shareToken);

    const savedItems = await db
      .select()
      .from(quoteItems)
      .where(eq(quoteItems.quoteId, created.id));
    expect(savedItems).toHaveLength(3);

    const eligItem = savedItems.find((i) => i.skuCodeSnapshot === "QT-ELIG-01");
    expect(Number(eligItem?.unitPrice)).toBe(5000);
    expect(Number(eligItem?.lineTotal)).toBe(20000);
    expect(eligItem?.customRequest).toBe("需印公司 Logo");

    const unpricedItem = savedItems.find(
      (i) => i.skuCodeSnapshot === "QT-UNPRICED-01",
    );
    expect(unpricedItem?.unitPrice).toBeNull();
    expect(unpricedItem?.lineTotal).toBeNull();
  });

  it("rejects empty items, missing contact info, and quantities below minOrderQty", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "moq-prod", name: "批發禮盒", isActive: true })
      .returning();
    const [vMoq] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "MOQ-10",
        salePrice: "100.00",
        minOrderQty: 10,
        status: "active",
      })
      .returning();

    await expect(
      createSubmittedQuote(db, {
        customerType: "individual",
        contactName: "陳小姐",
        phone: "0911-111-111",
        items: [],
      }),
    ).rejects.toThrow(QuoteValidationError);

    await expect(
      createSubmittedQuote(db, {
        customerType: "individual",
        contactName: "陳小姐",
        items: [{ variantId: vMoq.id, quantity: 10 }],
      }),
    ).rejects.toThrow(QuoteValidationError);

    await expect(
      createSubmittedQuote(db, {
        customerType: "individual",
        contactName: "陳小姐",
        phone: "0911-111-111",
        items: [{ variantId: vMoq.id, quantity: 5 }],
      }),
    ).rejects.toThrow(QuoteValidationError);
  });

  it("retrieves public quote by shareToken without leaking internalNotes and returns null for invalid token", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "share-prod", name: "聖誕樹 180cm", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "XMAS-180",
        variantName: "綠葉款",
        salePrice: "3200.00",
        unit: "棵",
        status: "active",
      })
      .returning();

    const created = await createSubmittedQuote(db, {
      customerType: "company",
      companyName: "星光百貨",
      contactName: "林經理",
      phone: "02-2345-6789",
      items: [{ variantId: variant.id, quantity: 2, customRequest: "含燈串" }],
    });

    await db
      .update(quotes)
      .set({ internalNotes: "業主內部成本備註，不可給客戶看" })
      .where(eq(quotes.id, created.id));

    const found = await getQuoteByShareToken(db, created.shareToken);
    expect(found).not.toBeNull();
    expect(found?.quoteNumber).toBe(created.quoteNumber);
    expect(found?.items).toHaveLength(1);
    expect(found?.items[0].skuCodeSnapshot).toBe("XMAS-180");
    expect("internalNotes" in (found as unknown as Record<string, unknown>)).toBe(
      false,
    );

    const missing = await getQuoteByShareToken(db, "non-existent-token-xyz");
    expect(missing).toBeNull();
  });

  it("allows customer confirmation only when status is quoted and not expired", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "confirm-prod", name: "獎盃 A", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "TROPHY-A",
        salePrice: "1500.00",
        unit: "座",
        status: "active",
      })
      .returning();

    const created = await createSubmittedQuote(db, {
      customerType: "government",
      companyName: "台北市某國小",
      contactName: "陳主任",
      phone: "02-2222-3333",
      items: [{ variantId: variant.id, quantity: 10 }],
    });

    const now = new Date("2026-12-16T08:00:00Z");

    // 1. submitted status cannot be confirmed yet
    await expect(
      confirmQuoteByShareToken(db, created.shareToken, { now }),
    ).rejects.toThrow(QuoteStateError);

    // 2. expired quoted status cannot be confirmed
    await db
      .update(quotes)
      .set({ status: "quoted", validUntil: "2026-12-15", quotedAt: now })
      .where(eq(quotes.id, created.id));

    await expect(
      confirmQuoteByShareToken(db, created.shareToken, { now }),
    ).rejects.toThrow(QuoteStateError);

    // 3. valid quoted status succeeds and transitions to accepted with acceptedAt
    await db
      .update(quotes)
      .set({ status: "quoted", validUntil: "2026-12-31", quotedAt: now })
      .where(eq(quotes.id, created.id));

    const confirmed = await confirmQuoteByShareToken(db, created.shareToken, {
      now,
    });
    expect(confirmed.status).toBe("accepted");
    expect(confirmed.acceptedAt).not.toBeNull();
    expect(confirmed.canCustomerConfirm).toBe(false);

    // 4. repeat confirmation is rejected
    await expect(
      confirmQuoteByShareToken(db, created.shareToken, { now }),
    ).rejects.toThrow(QuoteStateError);

    // 5. invalid token throws QuoteNotFoundError
    await expect(
      confirmQuoteByShareToken(db, "invalid-token-999", { now }),
    ).rejects.toThrow(QuoteNotFoundError);
  });
});
