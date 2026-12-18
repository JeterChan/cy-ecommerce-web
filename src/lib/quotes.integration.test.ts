import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { products, productVariants, quoteItems, quotes } from "@/db/schema";
import {
  confirmQuoteByShareToken,
  createSubmittedQuote,
  getQuoteByShareToken,
  lookupQuoteShareToken,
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
      landlinePhone: "04-7624868",
      fax: "04-7623685",
      email: "wang@example.com",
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
    const [savedQuote] = await db.select().from(quotes).where(eq(quotes.id, created.id));
    expect(savedQuote).toBeDefined();
    expect(Number(savedQuote.totalAmount)).toBe(30_400);
    expect(savedQuote.shareToken).toBe(created.shareToken);

    const savedItems = await db.select().from(quoteItems).where(eq(quoteItems.quoteId, created.id));
    expect(savedItems).toHaveLength(3);

    const eligItem = savedItems.find((i) => i.skuCodeSnapshot === "QT-ELIG-01");
    expect(Number(eligItem?.unitPrice)).toBe(5000);
    expect(Number(eligItem?.lineTotal)).toBe(20000);
    expect(eligItem?.customRequest).toBe("需印公司 Logo");

    const unpricedItem = savedItems.find((i) => i.skuCodeSnapshot === "QT-UNPRICED-01");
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
        email: "chen@example.com",
        shippingAddress: "彰化市測試路 1 號",
        items: [],
      }),
    ).rejects.toThrow(QuoteValidationError);

    // Reject missing both phone and landlinePhone even when lineId & email exist
    await expect(
      createSubmittedQuote(db, {
        customerType: "individual",
        contactName: "陳小姐",
        email: "chen@example.com",
        lineId: "chen_line",
        shippingAddress: "彰化市測試路 1 號",
        items: [{ variantId: vMoq.id, quantity: 10 }],
      }),
    ).rejects.toThrow(QuoteValidationError);

    // Reject missing email even when phone exists
    await expect(
      createSubmittedQuote(db, {
        customerType: "individual",
        contactName: "陳小姐",
        phone: "0911-111-111",
        email: "",
        shippingAddress: "彰化市測試路 1 號",
        items: [{ variantId: vMoq.id, quantity: 10 }],
      }),
    ).rejects.toThrow(QuoteValidationError);

    // Reject invalid email format
    await expect(
      createSubmittedQuote(db, {
        customerType: "individual",
        contactName: "陳小姐",
        phone: "0911-111-111",
        email: "not-an-email",
        shippingAddress: "彰化市測試路 1 號",
        items: [{ variantId: vMoq.id, quantity: 10 }],
      }),
    ).rejects.toThrow(QuoteValidationError);

    // Reject missing shippingAddress
    await expect(
      createSubmittedQuote(db, {
        customerType: "individual",
        contactName: "陳小姐",
        phone: "0911-111-111",
        email: "chen@example.com",
        shippingAddress: "",
        items: [{ variantId: vMoq.id, quantity: 10 }],
      }),
    ).rejects.toThrow(QuoteValidationError);

    await expect(
      createSubmittedQuote(db, {
        customerType: "individual",
        contactName: "陳小姐",
        phone: "0911-111-111",
        email: "chen@example.com",
        shippingAddress: "彰化市測試路 1 號",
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
      phone: "0912-345-678",
      landlinePhone: "02-2345-6789",
      fax: "02-2345-6790",
      email: "lin@starlight.tw",
      shippingAddress: "台北市中山區星光路 10 號",
      items: [{ variantId: variant.id, quantity: 2, customRequest: "含燈串" }],
    });

    await db
      .update(quotes)
      .set({ internalNotes: "業主內部成本備註，不可給客戶看" })
      .where(eq(quotes.id, created.id));

    const found = await getQuoteByShareToken(db, created.shareToken);
    expect(found).not.toBeNull();
    expect(found?.quoteNumber).toBe(created.quoteNumber);
    expect(found?.landlinePhone).toBe("02-2345-6789");
    expect(found?.fax).toBe("02-2345-6790");
    expect(found?.items).toHaveLength(1);
    expect(found?.items[0].skuCodeSnapshot).toBe("XMAS-180");
    expect("internalNotes" in (found as unknown as Record<string, unknown>)).toBe(false);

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
      landlinePhone: "02-2222-3333",
      email: "director@school.edu.tw",
      shippingAddress: "台北市大安區學校路 88 號",
      items: [{ variantId: variant.id, quantity: 10 }],
    });

    const now = new Date("2026-12-16T08:00:00Z");

    // 1. submitted status cannot be confirmed yet
    await expect(confirmQuoteByShareToken(db, created.shareToken, { now })).rejects.toThrow(
      QuoteStateError,
    );

    // 2. expired quoted status cannot be confirmed
    await db
      .update(quotes)
      .set({ status: "quoted", validUntil: "2026-12-15", quotedAt: now })
      .where(eq(quotes.id, created.id));

    await expect(confirmQuoteByShareToken(db, created.shareToken, { now })).rejects.toThrow(
      QuoteStateError,
    );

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
    await expect(confirmQuoteByShareToken(db, created.shareToken, { now })).rejects.toThrow(
      QuoteStateError,
    );

    // 5. invalid token throws QuoteNotFoundError
    await expect(confirmQuoteByShareToken(db, "invalid-token-999", { now })).rejects.toThrow(
      QuoteNotFoundError,
    );
  });

  it("looks up quote shareToken by quoteNumber plus mobile, landline, or email", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "lookup-prod", name: "禮盒組", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "LOOKUP-01",
        salePrice: "800.00",
        unit: "盒",
        status: "active",
      })
      .returning();

    const created = await createSubmittedQuote(db, {
      customerType: "government",
      companyName: "彰化縣政府",
      contactName: "張承辦",
      phone: "0988-123-456",
      landlinePhone: "04-722-2151#123",
      fax: "04-722-2152",
      email: "Chang@Chcg.Gov.TW",
      shippingAddress: "彰化市中山路二段 416 號",
      items: [{ variantId: variant.id, quantity: 5 }],
    });

    // Match by mobile (ignoring dashes/spaces & quoteNumber case)
    const byMobile = await lookupQuoteShareToken(db, {
      quoteNumber: created.quoteNumber.toLowerCase(),
      contact: "0988123456",
    });
    expect(byMobile?.shareToken).toBe(created.shareToken);

    // Match by landline (ignoring dashes)
    const byLandline = await lookupQuoteShareToken(db, {
      quoteNumber: created.quoteNumber,
      contact: "047222151#123",
    });
    expect(byLandline?.shareToken).toBe(created.shareToken);

    // Match by email (case-insensitive)
    const byEmail = await lookupQuoteShareToken(db, {
      quoteNumber: created.quoteNumber,
      contact: "chang@chcg.gov.tw",
    });
    expect(byEmail?.shareToken).toBe(created.shareToken);

    // Mismatched contact returns null
    const wrongContact = await lookupQuoteShareToken(db, {
      quoteNumber: created.quoteNumber,
      contact: "wrong@example.com",
    });
    expect(wrongContact).toBeNull();

    // Non-existent quoteNumber returns null
    const missing = await lookupQuoteShareToken(db, {
      quoteNumber: "QT-20990101-XXXXXX",
      contact: "chang@chcg.gov.tw",
    });
    expect(missing).toBeNull();

    // Phone normalization with parentheses, dots, and spaces
    const byFormattedPhone = await lookupQuoteShareToken(db, {
      quoteNumber: created.quoteNumber,
      contact: "(04) 722.2151#123",
    });
    expect(byFormattedPhone?.shareToken).toBe(created.shareToken);

    // Blank inputs return null
    expect(
      await lookupQuoteShareToken(db, { quoteNumber: "  ", contact: "0988123456" }),
    ).toBeNull();
    expect(
      await lookupQuoteShareToken(db, { quoteNumber: created.quoteNumber, contact: "   " }),
    ).toBeNull();
  });

  it("rejects inactive products and discontinued variants when submitting a quote", async () => {
    const [inactiveProd] = await db
      .insert(products)
      .values({ slug: "inactive-prod", name: "已下架商品", isActive: false })
      .returning();
    const [inactiveProdVar] = await db
      .insert(productVariants)
      .values({
        productId: inactiveProd.id,
        skuCode: "INACT-01",
        salePrice: "500.00",
        status: "active",
      })
      .returning();

    const [activeProd] = await db
      .insert(products)
      .values({ slug: "disc-prod", name: "停產規格商品", isActive: true })
      .returning();
    const [discontinuedVar] = await db
      .insert(productVariants)
      .values({
        productId: activeProd.id,
        skuCode: "DISC-01",
        salePrice: "500.00",
        status: "discontinued",
      })
      .returning();

    const basePayload = {
      customerType: "company" as const,
      contactName: "測試員",
      phone: "0912-345-678",
      email: "test@example.com",
      shippingAddress: "彰化市測試路 1 號",
    };

    await expect(
      createSubmittedQuote(db, {
        ...basePayload,
        items: [{ variantId: inactiveProdVar.id, quantity: 1 }],
      }),
    ).rejects.toThrow(QuoteValidationError);

    await expect(
      createSubmittedQuote(db, {
        ...basePayload,
        items: [{ variantId: discontinuedVar.id, quantity: 1 }],
      }),
    ).rejects.toThrow(QuoteValidationError);
  });

  it("rejects confirmation for cancelled/expired quotes and enforces Taipei valid_until boundary", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "boundary-prod", name: "邊界測試商品", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "BND-01",
        salePrice: "1000.00",
        unit: "組",
        status: "active",
      })
      .returning();

    const makeQuote = () =>
      createSubmittedQuote(db, {
        customerType: "company",
        contactName: "李小姐",
        phone: "0911-222-333",
        email: "lee@example.com",
        shippingAddress: "台中市西區測試路 5 號",
        items: [{ variantId: variant.id, quantity: 1 }],
      });

    // cancelled cannot be confirmed
    const qCancelled = await makeQuote();
    await db.update(quotes).set({ status: "cancelled" }).where(eq(quotes.id, qCancelled.id));
    await expect(confirmQuoteByShareToken(db, qCancelled.shareToken)).rejects.toThrow(
      QuoteStateError,
    );

    // expired status cannot be confirmed
    const qExpired = await makeQuote();
    await db.update(quotes).set({ status: "expired" }).where(eq(quotes.id, qExpired.id));
    await expect(confirmQuoteByShareToken(db, qExpired.shareToken)).rejects.toThrow(
      QuoteStateError,
    );

    // Taipei boundary: valid_until = 2026-12-16
    // 2026-12-16T15:59:59Z is 2026-12-16 23:59:59+08:00 (still valid)
    // 2026-12-16T16:00:00Z is 2026-12-17 00:00:00+08:00 (expired)
    const qBoundary = await makeQuote();
    await db
      .update(quotes)
      .set({
        status: "quoted",
        validUntil: "2026-12-16",
        quotedAt: new Date("2026-12-10T00:00:00Z"),
      })
      .where(eq(quotes.id, qBoundary.id));

    await expect(
      confirmQuoteByShareToken(db, qBoundary.shareToken, {
        now: new Date("2026-12-16T16:00:00Z"),
      }),
    ).rejects.toThrow(QuoteStateError);

    const confirmedOnLastMinute = await confirmQuoteByShareToken(db, qBoundary.shareToken, {
      now: new Date("2026-12-16T15:59:59Z"),
    });
    expect(confirmedOnLastMinute.status).toBe("accepted");
  });
});
