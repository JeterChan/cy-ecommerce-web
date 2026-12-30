import { describe, expect, it } from "vitest";
import { calculateQuoteTotals, DISCOUNT_TIERS, formatLineQuoteSummary } from "@/lib/quote-pricing";

describe("calculateQuoteTotals", () => {
  it("returns zeroed totals and first tier target for an empty item list", () => {
    const res = calculateQuoteTotals([]);
    expect(res.subtotalEligible).toBe(0);
    expect(res.subtotalIneligible).toBe(0);
    expect(res.discountRate).toBe(1);
    expect(res.discountLabel).toBeNull();
    expect(res.discountAmount).toBe(0);
    expect(res.estimatedTotal).toBe(0);
    expect(res.hasUnpricedItems).toBe(false);
    expect(res.hasOversizeItems).toBe(false);
    expect(res.requiresManualConfirmation).toBe(false);
    expect(res.nextTier).toEqual({
      min: 10_000,
      rate: 0.96,
      label: "96折",
      amountNeeded: 10_000,
    });
  });

  it("applies no discount below 10,000 and reports next tier gap", () => {
    const res = calculateQuoteTotals([{ unitPrice: 9999, quantity: 1, isDiscountEligible: true }]);

    expect(res.subtotalEligible).toBe(9999);
    expect(res.subtotalIneligible).toBe(0);
    expect(res.discountRate).toBe(1);
    expect(res.discountLabel).toBeNull();
    expect(res.discountAmount).toBe(0);
    expect(res.estimatedTotal).toBe(9999);
    expect(res.nextTier).toEqual({
      min: 10_000,
      rate: 0.96,
      label: "96折",
      amountNeeded: 1,
    });
  });

  it("hits every tiered discount boundary accurately (96% down to 80%)", () => {
    expect(DISCOUNT_TIERS).toHaveLength(5);

    const cases = [
      { amount: 10_000, rate: 0.96, label: "96折", discount: 400, nextMin: 20_000 },
      { amount: 19_999, rate: 0.96, label: "96折", discount: 800, nextMin: 20_000 },
      { amount: 20_000, rate: 0.92, label: "92折", discount: 1_600, nextMin: 40_000 },
      { amount: 40_000, rate: 0.88, label: "88折", discount: 4_800, nextMin: 80_000 },
      { amount: 80_000, rate: 0.84, label: "84折", discount: 12_800, nextMin: 150_000 },
      { amount: 149_999, rate: 0.84, label: "84折", discount: 24_000, nextMin: 150_000 },
      { amount: 150_000, rate: 0.8, label: "8折", discount: 30_000, nextMin: null },
    ];

    for (const c of cases) {
      const res = calculateQuoteTotals([
        { unitPrice: c.amount, quantity: 1, isDiscountEligible: true },
      ]);
      expect(res.discountRate).toBe(c.rate);
      expect(res.discountLabel).toBe(c.label);
      expect(res.discountAmount).toBe(c.discount);
      expect(res.estimatedTotal).toBe(c.amount - c.discount);
      expect(res.nextTier?.min ?? null).toBe(c.nextMin);
    }
  });

  it("rounds discount amounts and includes addonFee, shippingFee, and extraFee", () => {
    // 10_013 * (1 - 0.96) = 400.52 -> rounds to 401
    const res = calculateQuoteTotals(
      [
        { unitPrice: 9_513, quantity: 1, isDiscountEligible: true, addonFee: 500 },
        { unitPrice: 1_000, quantity: 2, isDiscountEligible: false, addonFee: 300 },
      ],
      { shippingFee: 250, extraFee: 150 },
    );

    expect(res.subtotalEligible).toBe(10_013);
    expect(res.subtotalIneligible).toBe(2_300);
    expect(res.discountAmount).toBe(401);
    expect(res.estimatedTotal).toBe(10_013 - 401 + 2_300 + 250 + 150);
  });

  it("clamps negative or fractional quantities and treats NaN unitPrice as unpriced", () => {
    const res = calculateQuoteTotals([
      { unitPrice: 5_000, quantity: -3, isDiscountEligible: true },
      { unitPrice: 5_000, quantity: 2.9, isDiscountEligible: true },
      { unitPrice: Number.NaN, quantity: 1, isDiscountEligible: true },
    ]);

    expect(res.subtotalEligible).toBe(10_000);
    expect(res.hasUnpricedItems).toBe(true);
    expect(res.unpricedCount).toBe(1);
    expect(res.discountRate).toBe(0.96);
  });

  it("excludes Discount-Ineligible Variants from discount tier threshold and calculation", () => {
    const res = calculateQuoteTotals([
      { unitPrice: 1_500, quantity: 10, isDiscountEligible: true },
      { unitPrice: 15_000, quantity: 2, isDiscountEligible: false },
    ]);

    expect(res.subtotalEligible).toBe(15_000);
    expect(res.subtotalIneligible).toBe(30_000);
    expect(res.discountRate).toBe(0.96);
    expect(res.discountAmount).toBe(600);
    expect(res.estimatedTotal).toBe(44_400);
    expect(res.nextTier).toEqual({
      min: 20_000,
      rate: 0.92,
      label: "92折",
      amountNeeded: 5_000,
    });
  });

  it("flags Unpriced Variants and Oversize Variants without breaking totals", () => {
    const res = calculateQuoteTotals(
      [
        {
          unitPrice: null,
          quantity: 3,
          isDiscountEligible: true,
          isOversizeShipping: false,
        },
        {
          unitPrice: 2_500,
          quantity: 4,
          isDiscountEligible: true,
          isOversizeShipping: true,
        },
      ],
      { shippingFee: 500, extraFee: 200 },
    );

    expect(res.hasUnpricedItems).toBe(true);
    expect(res.unpricedCount).toBe(1);
    expect(res.hasOversizeItems).toBe(true);
    expect(res.requiresManualConfirmation).toBe(true);
    expect(res.subtotalEligible).toBe(10_000);
    expect(res.discountRate).toBe(0.96);
    expect(res.discountAmount).toBe(400);
    expect(res.estimatedTotal).toBe(10_300);
  });
});

describe("formatLineQuoteSummary", () => {
  it("formats LINE summary with optional company name and unpriced notice", () => {
    const full = formatLineQuoteSummary({
      quoteNumber: "QT-20261218-ABC123",
      contactName: "王小明",
      companyName: "測試股份有限公司",
      itemCount: 3,
      estimatedTotal: 15_000,
      hasUnpricedItems: true,
      shareUrl: "https://shop.junying.tw/quotes/tok",
    });
    expect(full).toContain("QT-20261218-ABC123");
    expect(full).toContain("王小明（測試股份有限公司）");
    expect(full).toContain("15,000（含需詢價品項，以正式報價為準）");
    expect(full).toContain("https://shop.junying.tw/quotes/tok");

    const plain = formatLineQuoteSummary({
      quoteNumber: "QT-20261218-XYZ999",
      contactName: "林小姐",
      itemCount: 1,
      estimatedTotal: 800,
      shareUrl: "https://shop.junying.tw/quotes/tok2",
    });
    expect(plain).toContain("聯絡人：林小姐\n");
    expect(plain).not.toContain("含需詢價品項");
  });
});
