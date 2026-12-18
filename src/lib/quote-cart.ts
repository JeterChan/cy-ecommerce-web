export interface QuoteDraftItem {
  variantId: string;
  productSlug: string;
  skuCode: string;
  productName: string;
  variantName: string;
  unit: string;
  salePrice: number | null;
  isDiscountEligible: boolean;
  isOversizeShipping: boolean;
  minOrderQty: number;
  mediaUrl: string;
  quantity: number;
  customRequest: string;
}

export type AddableQuoteItem = Omit<QuoteDraftItem, "quantity" | "customRequest">;

export function parseStoredQuoteDraft(raw: string | null): QuoteDraftItem[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QuoteDraftItem =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as QuoteDraftItem).variantId === "string" &&
        typeof (item as QuoteDraftItem).quantity === "number" &&
        Number.isFinite((item as QuoteDraftItem).quantity),
    );
  } catch {
    return [];
  }
}

export function addCartItem(
  prev: QuoteDraftItem[],
  item: AddableQuoteItem,
  qty?: number,
): QuoteDraftItem[] {
  const minQty = Math.max(1, Math.floor(item.minOrderQty || 1));
  const addQty = Math.max(minQty, Math.floor(qty ?? minQty));

  const existing = prev.find((i) => i.variantId === item.variantId);
  if (existing) {
    const increment = qty ? Math.max(1, Math.floor(qty)) : 1;
    return prev.map((i) =>
      i.variantId === item.variantId ? { ...i, quantity: i.quantity + increment } : i,
    );
  }

  return [...prev, { ...item, minOrderQty: minQty, quantity: addQty, customRequest: "" }];
}

export function updateCartItemQuantity(
  prev: QuoteDraftItem[],
  variantId: string,
  qty: number,
): QuoteDraftItem[] {
  return prev.map((i) => {
    if (i.variantId !== variantId) return i;
    const nextQty = Math.max(i.minOrderQty, Math.floor(qty || i.minOrderQty));
    return { ...i, quantity: nextQty };
  });
}

export function updateCartItemCustomRequest(
  prev: QuoteDraftItem[],
  variantId: string,
  customRequest: string,
): QuoteDraftItem[] {
  return prev.map((i) => (i.variantId === variantId ? { ...i, customRequest } : i));
}

export function removeCartItem(prev: QuoteDraftItem[], variantId: string): QuoteDraftItem[] {
  return prev.filter((i) => i.variantId !== variantId);
}
