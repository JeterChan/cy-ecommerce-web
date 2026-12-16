export const DISCOUNT_TIERS = [
  { min: 120_000, rate: 0.8, label: "8折" },
  { min: 80_000, rate: 0.84, label: "84折" },
  { min: 40_000, rate: 0.88, label: "88折" },
  { min: 20_000, rate: 0.92, label: "92折" },
  { min: 10_000, rate: 0.96, label: "96折" },
] as const;

export interface QuotePricingInputItem {
  unitPrice: number | null;
  quantity: number;
  isDiscountEligible: boolean;
  isOversizeShipping?: boolean;
  addonFee?: number;
}

export interface NextDiscountTier {
  min: number;
  rate: number;
  label: string;
  amountNeeded: number;
}

export interface QuoteTotals {
  subtotalEligible: number;
  subtotalIneligible: number;
  discountRate: number;
  discountLabel: string | null;
  discountAmount: number;
  shippingFee: number;
  extraFee: number;
  estimatedTotal: number;
  hasUnpricedItems: boolean;
  unpricedCount: number;
  hasOversizeItems: boolean;
  requiresManualConfirmation: boolean;
  nextTier: NextDiscountTier | null;
}

export function calculateQuoteTotals(
  items: QuotePricingInputItem[],
  options: { shippingFee?: number; extraFee?: number } = {},
): QuoteTotals {
  let subtotalEligible = 0;
  let subtotalIneligible = 0;
  let unpricedCount = 0;
  let hasOversizeItems = false;

  for (const item of items) {
    if (item.isOversizeShipping) {
      hasOversizeItems = true;
    }

    if (item.unitPrice === null || Number.isNaN(item.unitPrice)) {
      unpricedCount += 1;
      continue;
    }

    const qty = Math.max(0, Math.floor(item.quantity));
    const lineAmount = item.unitPrice * qty + (item.addonFee ?? 0);

    if (item.isDiscountEligible) {
      subtotalEligible += lineAmount;
    } else {
      subtotalIneligible += lineAmount;
    }
  }

  const matchedTier =
    DISCOUNT_TIERS.find((tier) => subtotalEligible >= tier.min) ?? null;

  const discountRate = matchedTier ? matchedTier.rate : 1;
  const discountLabel = matchedTier ? matchedTier.label : null;
  const discountAmount = Math.round(subtotalEligible * (1 - discountRate));

  const ascendingTiers = [...DISCOUNT_TIERS].reverse();
  const nextTierDef =
    ascendingTiers.find((tier) => tier.min > subtotalEligible) ?? null;
  const nextTier: NextDiscountTier | null = nextTierDef
    ? {
        min: nextTierDef.min,
        rate: nextTierDef.rate,
        label: nextTierDef.label,
        amountNeeded: nextTierDef.min - subtotalEligible,
      }
    : null;

  const shippingFee = options.shippingFee ?? 0;
  const extraFee = options.extraFee ?? 0;
  const estimatedTotal =
    subtotalEligible - discountAmount + subtotalIneligible + shippingFee + extraFee;
  const hasUnpricedItems = unpricedCount > 0;

  return {
    subtotalEligible,
    subtotalIneligible,
    discountRate,
    discountLabel,
    discountAmount,
    shippingFee,
    extraFee,
    estimatedTotal,
    hasUnpricedItems,
    unpricedCount,
    hasOversizeItems,
    requiresManualConfirmation: hasUnpricedItems || hasOversizeItems,
    nextTier,
  };
}

export function formatLineQuoteSummary(params: {
  quoteNumber: string;
  contactName: string;
  companyName?: string;
  itemCount: number;
  estimatedTotal: number;
  hasUnpricedItems?: boolean;
  shareUrl: string;
}): string {
  const lines = [
    `【駿英企業社 詢價單 ${params.quoteNumber}】`,
    `聯絡人：${params.contactName}${params.companyName ? `（${params.companyName}）` : ""}`,
    `詢價品項：共 ${params.itemCount} 項`,
    `預估金額：NT$ ${params.estimatedTotal.toLocaleString()}${params.hasUnpricedItems ? "（含需詢價品項，以正式報價為準）" : ""}`,
    `報價單連結：${params.shareUrl}`,
  ];
  return lines.join("\n");
}
