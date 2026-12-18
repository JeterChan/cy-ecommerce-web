import { describe, expect, it } from "vitest";
import {
  addCartItem,
  parseStoredQuoteDraft,
  removeCartItem,
  updateCartItemCustomRequest,
  updateCartItemQuantity,
  type AddableQuoteItem,
} from "@/lib/quote-cart";

const sampleItem: AddableQuoteItem = {
  variantId: "var-1",
  productSlug: "lantern-001",
  skuCode: "KM-0846",
  productName: "大紅燈籠",
  variantName: "12吋",
  unit: "對",
  salePrice: 500,
  isDiscountEligible: true,
  isOversizeShipping: false,
  minOrderQty: 5,
  mediaUrl: "/api/media/lantern.jpg",
};

describe("quote-cart pure state helpers", () => {
  it("adds a new item enforcing minOrderQty and merges duplicate variants", () => {
    // Below minOrderQty should clamp up to minOrderQty (5)
    const first = addCartItem([], sampleItem, 2);
    expect(first).toHaveLength(1);
    expect(first[0].quantity).toBe(5);
    expect(first[0].customRequest).toBe("");

    // Adding same variant without qty increments by 1
    const second = addCartItem(first, sampleItem);
    expect(second).toHaveLength(1);
    expect(second[0].quantity).toBe(6);

    // Adding same variant with explicit qty increments by floored qty
    const third = addCartItem(second, sampleItem, 3.9);
    expect(third[0].quantity).toBe(9);
  });

  it("clamps invalid minOrderQty to at least 1", () => {
    const items = addCartItem([], { ...sampleItem, variantId: "var-0", minOrderQty: 0 });
    expect(items[0].minOrderQty).toBe(1);
    expect(items[0].quantity).toBe(1);
  });

  it("updates quantity while enforcing minOrderQty and handles invalid inputs", () => {
    const initial = addCartItem([], sampleItem, 10);

    expect(updateCartItemQuantity(initial, "var-1", 3)[0].quantity).toBe(5);
    expect(updateCartItemQuantity(initial, "var-1", 0)[0].quantity).toBe(5);
    expect(updateCartItemQuantity(initial, "var-1", Number.NaN)[0].quantity).toBe(5);
    expect(updateCartItemQuantity(initial, "var-1", 12.8)[0].quantity).toBe(12);
    // Unmatched variant remains untouched
    expect(updateCartItemQuantity(initial, "other", 99)[0].quantity).toBe(10);
  });

  it("updates customRequest and removes items cleanly", () => {
    const withOne = addCartItem([], sampleItem);
    const withTwo = addCartItem(withOne, { ...sampleItem, variantId: "var-2", skuCode: "A-04" });

    const noted = updateCartItemCustomRequest(withTwo, "var-1", "110V 紅字印刷");
    expect(noted[0].customRequest).toBe("110V 紅字印刷");
    expect(noted[1].customRequest).toBe("");

    const removed = removeCartItem(noted, "var-1");
    expect(removed).toHaveLength(1);
    expect(removed[0].variantId).toBe("var-2");
  });

  it("parses valid localStorage JSON and recovers safely from corrupt or non-array payloads", () => {
    expect(parseStoredQuoteDraft(null)).toEqual([]);
    expect(parseStoredQuoteDraft("")).toEqual([]);
    expect(parseStoredQuoteDraft("{invalid-json")).toEqual([]);
    expect(parseStoredQuoteDraft('{"not":"an-array"}')).toEqual([]);

    const valid = addCartItem([], sampleItem, 7);
    const mixed = JSON.stringify([
      ...valid,
      null,
      { bad: true },
      { variantId: "x", quantity: "3" },
    ]);
    const restored = parseStoredQuoteDraft(mixed);
    expect(restored).toEqual(valid);
  });
});
