import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { products, productVariants, quoteItems, quotes } from "@/db/schema";
import {
  createSubmittedQuote,
  QuoteNotFoundError,
  QuoteStateError,
  QuoteValidationError,
} from "@/lib/quotes";
import { getAdminQuoteById, listAdminQuotes, updateAdminQuote } from "@/lib/admin-quotes";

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

describe("admin-quotes (against real PostgreSQL)", () => {
  beforeEach(async () => {
    await resetTables();
  });

  afterAll(async () => {
    await resetTables();
    await pool.end();
  });

  it("filters quotes by status and searches by quoteNumber, company, contact, or phone", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "adm-list-prod", name: "春節掛飾", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "ADM-01",
        salePrice: "1000.00",
        status: "active",
      })
      .returning();

    const q1 = await createSubmittedQuote(db, {
      customerType: "company",
      companyName: "大豐貿易有限公司",
      contactName: "陳經理",
      phone: "0912-000-111",
      email: "chen@dafeng.tw",
      shippingAddress: "台中市西屯區大豐路 1 號",
      items: [{ variantId: variant.id, quantity: 5 }],
    });

    const q2 = await createSubmittedQuote(db, {
      customerType: "government",
      companyName: "新北市政府",
      contactName: "林科員",
      landlinePhone: "02-2960-3456",
      email: "lin@ntpc.gov.tw",
      shippingAddress: "新北市板橋區中山路一段 161 號",
      items: [{ variantId: variant.id, quantity: 2 }],
    });

    await updateAdminQuote(db, q2.id, { status: "cancelled" });

    const submittedOnly = await listAdminQuotes(db, { status: "submitted" });
    expect(submittedOnly.items).toHaveLength(1);
    expect(submittedOnly.items[0].id).toBe(q1.id);

    const searchByPhone = await listAdminQuotes(db, { q: "2960-3456" });
    expect(searchByPhone.items).toHaveLength(1);
    expect(searchByPhone.items[0].id).toBe(q2.id);

    const searchByNumber = await listAdminQuotes(db, { q: q1.quoteNumber });
    expect(searchByNumber.items).toHaveLength(1);
    expect(searchByNumber.items[0].companyName).toBe("大豐貿易有限公司");
  });

  it("requires pricing unpriced items before quoting, recalculates totals, and supports owner-side accepted transition", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "adm-edit-prod", name: "客製獎座", isActive: true })
      .returning();

    const [vUnpriced] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "TROPHY-CUSTOM",
        salePrice: null,
        isDiscountEligible: true,
        status: "active",
      })
      .returning();

    const created = await createSubmittedQuote(db, {
      customerType: "company",
      companyName: "榮耀科技",
      contactName: "張總監",
      phone: "0933-888-999",
      email: "chang@glorytech.tw",
      shippingAddress: "新竹市東區科學園區路 9 號",
      items: [{ variantId: vUnpriced.id, quantity: 10, customRequest: "雷射雕刻" }],
    });

    const detail = await getAdminQuoteById(db, created.id);
    expect(detail).not.toBeNull();
    const itemId = detail!.items[0].id;

    // Cannot transition to quoted while unitPrice is still null
    await expect(updateAdminQuote(db, created.id, { status: "quoted" })).rejects.toThrow(
      QuoteValidationError,
    );

    // Fill unitPrice=1000, addonFee=500 => eligible line = 10*1000 + 500 = 10,500
    // Tier 96折 => discount = round(10500 * 0.04) = 420
    // + shippingFee 300 + extraFee 100 => total = 10500 - 420 + 300 + 100 = 10,480
    const quoted = await updateAdminQuote(db, created.id, {
      status: "quoted",
      shippingFee: 300,
      extraFee: 100,
      validUntil: "2027-01-15",
      paymentMethod: "bank_transfer",
      internalNotes: "已於 LINE 通知客戶運費",
      items: [
        {
          id: itemId,
          quantity: 10,
          unitPrice: 1000,
          addonFee: 500,
          customRequest: "雷射雕刻（含版費）",
        },
      ],
    });

    expect(quoted.status).toBe("quoted");
    expect(quoted.quotedAt).not.toBeNull();
    expect(quoted.validUntil).toBe("2027-01-15");
    expect(quoted.internalNotes).toBe("已於 LINE 通知客戶運費");
    expect(quoted.subtotalEligible).toBe(10_500);
    expect(quoted.discountRate).toBe(0.96);
    expect(quoted.discountAmount).toBe(420);
    expect(quoted.totalAmount).toBe(10_480);
    expect(quoted.items[0].lineTotal).toBe(10_500);

    // Owner marks accepted on behalf of customer (dual-track confirmation)
    const accepted = await updateAdminQuote(db, created.id, {
      status: "accepted",
    });
    expect(accepted.status).toBe("accepted");
    expect(accepted.acceptedAt).not.toBeNull();

    // Accepted quote cannot revert back to submitted
    await expect(updateAdminQuote(db, created.id, { status: "submitted" })).rejects.toThrow(
      QuoteStateError,
    );
  });

  it("blocks illegal state transitions (cancelled -> quoted/submitted, accepted -> quoted) and preserves quotedAt/acceptedAt timestamps", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "adm-state-prod", name: "狀態機測試商品", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "STATE-01",
        salePrice: "2000.00",
        isDiscountEligible: true,
        status: "active",
      })
      .returning();

    const q1 = await createSubmittedQuote(db, {
      customerType: "company",
      companyName: "狀態測試公司",
      contactName: "黃小姐",
      phone: "0922-333-444",
      email: "huang@example.com",
      shippingAddress: "彰化市狀態路 1 號",
      items: [{ variantId: variant.id, quantity: 5 }],
    });

    const t1 = new Date("2026-12-10T02:00:00Z");
    const t2 = new Date("2026-12-11T04:00:00Z");
    const t3 = new Date("2026-12-12T06:00:00Z");

    const quoted = await updateAdminQuote(db, q1.id, { status: "quoted" }, { now: t1 });
    expect(quoted.quotedAt).toBe(t1.toISOString());

    // Subsequent edit while still quoted must NOT overwrite quotedAt
    const reEdited = await updateAdminQuote(
      db,
      q1.id,
      { status: "quoted", internalNotes: "補充內部說明" },
      { now: t2 },
    );
    expect(reEdited.quotedAt).toBe(t1.toISOString());

    const accepted = await updateAdminQuote(db, q1.id, { status: "accepted" }, { now: t2 });
    expect(accepted.quotedAt).toBe(t1.toISOString());
    expect(accepted.acceptedAt).toBe(t2.toISOString());

    // Updating notes on accepted quote must NOT overwrite acceptedAt
    const acceptedUpdated = await updateAdminQuote(
      db,
      q1.id,
      { internalNotes: "已安排出貨" },
      { now: t3 },
    );
    expect(acceptedUpdated.acceptedAt).toBe(t2.toISOString());

    // accepted -> quoted is forbidden
    await expect(updateAdminQuote(db, q1.id, { status: "quoted" })).rejects.toThrow(
      QuoteStateError,
    );

    // cancelled -> quoted / submitted / accepted are forbidden
    await updateAdminQuote(db, q1.id, { status: "cancelled" });
    await expect(updateAdminQuote(db, q1.id, { status: "quoted" })).rejects.toThrow(
      QuoteStateError,
    );
    await expect(updateAdminQuote(db, q1.id, { status: "submitted" })).rejects.toThrow(
      QuoteStateError,
    );
    await expect(updateAdminQuote(db, q1.id, { status: "accepted" })).rejects.toThrow(
      QuoteStateError,
    );
  });

  it("supports discountRateOverride and rejects invalid overrides, negative fees, and missing quote IDs", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "adm-override-prod", name: "折扣覆寫商品", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "OVR-01",
        salePrice: "5000.00",
        isDiscountEligible: true,
        status: "active",
      })
      .returning();

    const created = await createSubmittedQuote(db, {
      customerType: "company",
      contactName: "周先生",
      phone: "0955-666-777",
      email: "chou@example.com",
      shippingAddress: "台北市中正區測試路 2 號",
      items: [{ variantId: variant.id, quantity: 2 }],
    });

    // Subtotal eligible = 10,000; manual override to 0.85 => discount = 1,500; + shipping 250 + extra 50 => 8,800
    const overridden = await updateAdminQuote(db, created.id, {
      discountRateOverride: 0.85,
      shippingFee: 250,
      extraFee: 50,
    });
    expect(overridden.discountRateOverride).toBe(0.85);
    expect(overridden.discountRate).toBe(0.85);
    expect(overridden.discountAmount).toBe(1_500);
    expect(overridden.totalAmount).toBe(8_800);

    // Partial update omitting discountRateOverride preserves saved override and calculated totals
    const partialUpdated = await updateAdminQuote(db, created.id, {
      internalNotes: "只改備註",
    });
    expect(partialUpdated.internalNotes).toBe("只改備註");
    expect(partialUpdated.discountRateOverride).toBe(0.85);
    expect(partialUpdated.discountRate).toBe(0.85);
    expect(partialUpdated.discountAmount).toBe(1_500);
    expect(partialUpdated.totalAmount).toBe(8_800);

    // Explicitly passing null clears override and reverts to automatic tier (0.96 -> discount 400 -> total 9,900)
    const cleared = await updateAdminQuote(db, created.id, {
      discountRateOverride: null,
    });
    expect(cleared.discountRateOverride).toBeNull();
    expect(cleared.discountRate).toBe(0.96);
    expect(cleared.discountAmount).toBe(400);
    expect(cleared.totalAmount).toBe(9_900);

    // Invalid discountRateOverride (<= 0 or > 1)
    await expect(updateAdminQuote(db, created.id, { discountRateOverride: 0 })).rejects.toThrow(
      QuoteValidationError,
    );
    await expect(updateAdminQuote(db, created.id, { discountRateOverride: 1.2 })).rejects.toThrow(
      QuoteValidationError,
    );

    // Negative shippingFee / extraFee
    await expect(updateAdminQuote(db, created.id, { shippingFee: -10 })).rejects.toThrow(
      QuoteValidationError,
    );
    await expect(updateAdminQuote(db, created.id, { extraFee: -1 })).rejects.toThrow(
      QuoteValidationError,
    );

    // Missing quote ID throws QuoteNotFoundError
    await expect(
      updateAdminQuote(db, "00000000-0000-0000-0000-000000000000", { internalNotes: "none" }),
    ).rejects.toThrow(QuoteNotFoundError);
  });
});
