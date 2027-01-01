import { describe, expect, it } from "vitest";
import { buildClassicOrderFormModel } from "@/lib/classic-order-form";
import type { PublicQuoteDetail, PublicQuoteItem } from "@/lib/quotes";

function makeItem(overrides: Partial<PublicQuoteItem> = {}): PublicQuoteItem {
  return {
    id: "item-1",
    skuCodeSnapshot: "JY-001",
    productNameSnapshot: "LED 紅燈籠",
    variantNameSnapshot: "大號 60cm",
    unitSnapshot: "組",
    isDiscountEligibleSnapshot: true,
    quantity: 2,
    unitPrice: 1500,
    addonFee: 0,
    lineTotal: 3000,
    customRequest: "",
    sortOrder: 0,
    ...overrides,
  };
}

function makeQuote(overrides: Partial<PublicQuoteDetail> = {}): PublicQuoteDetail {
  return {
    id: "quote-1",
    quoteNumber: "QT-20270101-AB12CD",
    shareToken: "share-token-001",
    status: "quoted",
    customerType: "company",
    companyName: "測試企業社",
    contactName: "王小明",
    taxId: "12345678",
    invoiceTitle: "測試企業股份有限公司",
    phone: "0912-345-678",
    landlinePhone: "04-7624868",
    fax: "04-7623685",
    email: "buyer@example.com",
    lineId: "wang-line",
    shippingAddress: "彰化市崙平南路139-3號",
    paymentMethod: "bank_transfer",
    subtotalEligible: 3000,
    subtotalIneligible: 0,
    discountRate: 1,
    discountAmount: 0,
    shippingFee: 0,
    extraFee: 0,
    totalAmount: 3000,
    buyerNotes: "",
    validUntil: null,
    submittedAt: "2026-12-31T18:00:00.000Z", // 2027-01-01 02:00 Asia/Taipei
    quotedAt: "2027-01-01T02:00:00.000Z",
    acceptedAt: null,
    createdAt: "2026-12-30T08:00:00.000Z",
    isExpired: false,
    canCustomerConfirm: true,
    hasUnpricedItems: false,
    items: [makeItem()],
    ...overrides,
  };
}

describe("buildClassicOrderFormModel", () => {
  it("builds header, Asia/Taipei dateText, and 6-row customer fields", () => {
    const quote = makeQuote();
    const model = buildClassicOrderFormModel(quote);

    expect(model.title).toBe("駿 英 企 業 社 訂 購 單");
    expect(model.contactLine).toBe(
      "TEL:04-7624868、04-7639856   FAX:04-7623685   彰化市崙平南路139-3號",
    );
    expect(model.quoteNumber).toBe("QT-20270101-AB12CD");
    expect(model.dateText).toBe("2027 年 01 月 01 日");

    expect(model.customer).toEqual({
      orderingUnit: "測試企業社",
      invoiceTitle: "測試企業股份有限公司",
      mobilePhone: "0912-345-678",
      taxId: "12345678",
      landlinePhone: "04-7624868",
      fax: "04-7623685",
      recipient: "王小明",
      email: "buyer@example.com",
      address: "彰化市崙平南路139-3號",
    });
  });

  it("falls back customer fields and submittedAt to createdAt when optional values are empty", () => {
    const quote = makeQuote({
      companyName: "",
      invoiceTitle: "",
      taxId: "",
      phone: "",
      landlinePhone: "",
      fax: "",
      email: "",
      shippingAddress: "",
      submittedAt: null,
      createdAt: "2026-05-09T03:00:00.000Z",
    });

    const model = buildClassicOrderFormModel(quote);

    expect(model.dateText).toBe("2026 年 05 月 09 日");
    expect(model.customer).toEqual({
      orderingUnit: "王小明",
      invoiceTitle: "",
      mobilePhone: "",
      taxId: "",
      landlinePhone: "",
      fax: "",
      recipient: "王小明",
      email: "",
      address: "",
    });
  });

  it("falls back invoiceTitle to companyName when invoiceTitle is empty", () => {
    const model = buildClassicOrderFormModel(
      makeQuote({ companyName: "駿英客戶有限公司", invoiceTitle: "" }),
    );
    expect(model.customer.invoiceTitle).toBe("駿英客戶有限公司");
  });

  it("pads items to 20 rows when quote has fewer than 20 items", () => {
    const quote = makeQuote({
      items: [
        makeItem({
          id: "item-1",
          skuCodeSnapshot: "JY-001",
          productNameSnapshot: "商品一",
          variantNameSnapshot: "大號",
          unitSnapshot: "組",
          quantity: 2,
          unitPrice: 1500,
          lineTotal: 3000,
        }),
        makeItem({
          id: "item-2",
          skuCodeSnapshot: "JY-002",
          productNameSnapshot: "商品二",
          variantNameSnapshot: "",
          unitSnapshot: "",
          quantity: 5,
          unitPrice: 200,
          lineTotal: 1000,
        }),
      ],
    });

    const model = buildClassicOrderFormModel(quote);

    expect(model.rows).toHaveLength(20);
    expect(model.rows[0]).toMatchObject({
      index: 1,
      isBlank: false,
      skuCode: "JY-001",
      productName: "商品一",
      specName: "大號",
      quantityText: "2 組",
      unitPriceText: "NT$ 1,500",
      amountText: "NT$ 3,000",
    });
    expect(model.rows[1]).toMatchObject({
      index: 2,
      isBlank: false,
      skuCode: "JY-002",
      productName: "商品二",
      specName: "標準款",
      quantityText: "5",
      unitPriceText: "NT$ 200",
      amountText: "NT$ 1,000",
    });

    for (let i = 2; i < 20; i += 1) {
      expect(model.rows[i]).toEqual({
        index: i + 1,
        isBlank: true,
        skuCode: "",
        productName: "",
        specName: "",
        quantityText: "",
        unitPriceText: "",
        amountText: "",
        remarkText: "",
      });
    }
  });

  it("keeps all 22 rows without truncation when quote has more than 20 items", () => {
    const items = Array.from({ length: 22 }, (_, i) =>
      makeItem({
        id: `item-${i + 1}`,
        skuCodeSnapshot: `JY-${String(i + 1).padStart(3, "0")}`,
        productNameSnapshot: `商品 ${i + 1}`,
        sortOrder: i,
      }),
    );

    const model = buildClassicOrderFormModel(makeQuote({ items }));

    expect(model.rows).toHaveLength(22);
    expect(model.rows[21]).toMatchObject({
      index: 22,
      isBlank: false,
      skuCode: "JY-022",
      productName: "商品 22",
    });
  });

  it("displays 待報價 for Unpriced Variant line items and handles footer totalAmountText variants", () => {
    const allUnpriced = makeQuote({
      hasUnpricedItems: true,
      totalAmount: 0,
      items: [makeItem({ unitPrice: null, lineTotal: null })],
    });
    const allUnpricedModel = buildClassicOrderFormModel(allUnpriced);
    expect(allUnpricedModel.rows[0]?.unitPriceText).toBe("待報價");
    expect(allUnpricedModel.rows[0]?.amountText).toBe("待報價");
    expect(allUnpricedModel.footer.totalAmountText).toBe("待報價");

    const partialUnpriced = makeQuote({
      hasUnpricedItems: true,
      totalAmount: 3000,
      items: [
        makeItem({ id: "i1", unitPrice: 1500, lineTotal: 3000 }),
        makeItem({ id: "i2", unitPrice: null, lineTotal: null }),
      ],
    });
    const partialModel = buildClassicOrderFormModel(partialUnpriced);
    expect(partialModel.rows[0]?.unitPriceText).toBe("NT$ 1,500");
    expect(partialModel.rows[1]?.unitPriceText).toBe("待報價");
    expect(partialModel.rows[1]?.amountText).toBe("待報價");
    expect(partialModel.footer.totalAmountText).toBe("NT$ 3,000（含待報價）");

    const priced = makeQuote({
      hasUnpricedItems: false,
      totalAmount: 12345,
    });
    expect(buildClassicOrderFormModel(priced).footer.totalAmountText).toBe("NT$ 12,345");
  });

  it("formats row remarkText joining addonFee, discount ineligibility, and trimmed customRequest", () => {
    const model = buildClassicOrderFormModel(
      makeQuote({
        items: [
          makeItem({
            id: "i1",
            addonFee: 500,
            isDiscountEligibleSnapshot: false,
            customRequest: "  刻字：駿英  ",
          }),
          makeItem({
            id: "i2",
            addonFee: 0,
            isDiscountEligibleSnapshot: true,
            customRequest: "   ",
          }),
          makeItem({
            id: "i3",
            addonFee: 200,
            isDiscountEligibleSnapshot: true,
            customRequest: "",
          }),
        ],
      }),
    );

    expect(model.rows[0]?.remarkText).toBe("加價 NT$ 500；不計滿額折扣；刻字：駿英");
    expect(model.rows[1]?.remarkText).toBe("");
    expect(model.rows[2]?.remarkText).toBe("加價 NT$ 200");
  });

  it("aggregates footer.summaryRemarkText with discount label rules, fees, validUntil, and buyerNotes", () => {
    const full = buildClassicOrderFormModel(
      makeQuote({
        discountRate: 0.96,
        discountAmount: 400,
        shippingFee: 250,
        extraFee: 1000,
        validUntil: "2027-12-31",
        buyerNotes: "  平日下午收貨  ",
      }),
    );
    expect(full.footer.summaryRemarkText).toBe(
      "滿額折扣 96折 (-NT$ 400) ｜ 運費 NT$ 250 ｜ 額外費用 NT$ 1,000 ｜ 報價效期 2027-12-31 ｜ 客戶備註：平日下午收貨",
    );

    const roundTenDiscount = buildClassicOrderFormModel(
      makeQuote({
        discountRate: 0.8,
        discountAmount: 30000,
        shippingFee: 0,
        extraFee: 0,
        validUntil: null,
        buyerNotes: "   ",
      }),
    );
    expect(roundTenDiscount.footer.summaryRemarkText).toBe("滿額折扣 8折 (-NT$ 30,000)");

    const empty = buildClassicOrderFormModel(
      makeQuote({
        discountRate: 1,
        discountAmount: 0,
        shippingFee: 0,
        extraFee: 0,
        validUntil: null,
        buyerNotes: "",
      }),
    );
    expect(empty.footer.summaryRemarkText).toBe("");
  });
});
