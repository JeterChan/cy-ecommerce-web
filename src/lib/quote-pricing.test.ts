import { describe, expect, it } from "vitest";
import { calculateQuoteTotals, DISCOUNT_TIERS } from "@/lib/quote-pricing";

describe("calculateQuoteTotals", () => {
  it("applies no discount below 10,000 and reports next tier gap", () => {
    const res = calculateQuoteTotals([
      { unitPrice: 9999, quantity: 1, isDiscountEligible: true },
    ]);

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
      { amount: 20_000, rate: 0.92, label: "92折", discount: 1_600, nextMin: 40_000 },
      { amount: 40_000, rate: 0.88, label: "88折", discount: 4_800, nextMin: 80_000 },
      { amount: 80_000, rate: 0.84, label: "84折", discount: 12_800, nextMin: 120_000 },
      { amount: 120_000, rate: 0.8, label: "8折", discount: 24_000, nextMin: null },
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
