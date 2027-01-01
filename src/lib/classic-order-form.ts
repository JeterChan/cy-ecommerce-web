import { COMPANY_INFO } from "@/lib/company";
import type { PublicQuoteDetail, PublicQuoteItem } from "@/lib/quotes";

export const CLASSIC_ORDER_FORM_MIN_ROWS = 20;

export interface ClassicOrderFormCustomer {
  orderingUnit: string;
  invoiceTitle: string;
  mobilePhone: string;
  taxId: string;
  landlinePhone: string;
  fax: string;
  recipient: string;
  email: string;
  address: string;
}

export interface ClassicOrderFormRow {
  index: number;
  isBlank: boolean;
  skuCode: string;
  productName: string;
  specName: string;
  quantityText: string;
  unitPriceText: string;
  amountText: string;
  remarkText: string;
}

export interface ClassicOrderFormFooter {
  summaryRemarkText: string;
  totalAmountText: string;
}

export interface ClassicOrderFormModel {
  title: string;
  contactLine: string;
  quoteNumber: string;
  dateText: string;
  customer: ClassicOrderFormCustomer;
  rows: ClassicOrderFormRow[];
  footer: ClassicOrderFormFooter;
}

function formatTaipeiDate(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));

  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";

  return `${year} 年 ${month} 月 ${day} 日`;
}

function formatCurrency(amount: number): string {
  return `NT$ ${amount.toLocaleString("en-US")}`;
}

function formatDiscountLabel(discountRate: number): string {
  const pct = Math.round(discountRate * 100);
  return pct % 10 === 0 ? `${Math.round(discountRate * 10)}折` : `${pct}折`;
}

function buildRowRemarkText(item: PublicQuoteItem): string {
  const parts: string[] = [];
  if (item.addonFee > 0) {
    parts.push(`加價 ${formatCurrency(item.addonFee)}`);
  }
  if (!item.isDiscountEligibleSnapshot) {
    parts.push("不計滿額折扣");
  }
  const trimmedRequest = item.customRequest.trim();
  if (trimmedRequest) {
    parts.push(trimmedRequest);
  }
  return parts.join("；");
}

function buildFooter(quote: PublicQuoteDetail): ClassicOrderFormFooter {
  const summaryParts: string[] = [];
  if (quote.discountAmount > 0) {
    const discountLabel = formatDiscountLabel(quote.discountRate);
    summaryParts.push(`滿額折扣 ${discountLabel} (-${formatCurrency(quote.discountAmount)})`);
  }
  if (quote.shippingFee > 0) {
    summaryParts.push(`運費 ${formatCurrency(quote.shippingFee)}`);
  }
  if (quote.extraFee > 0) {
    summaryParts.push(`額外費用 ${formatCurrency(quote.extraFee)}`);
  }
  if (quote.validUntil) {
    summaryParts.push(`報價效期 ${quote.validUntil}`);
  }
  const trimmedNotes = quote.buyerNotes.trim();
  if (trimmedNotes) {
    summaryParts.push(`客戶備註：${trimmedNotes}`);
  }

  let totalAmountText: string;
  if (quote.hasUnpricedItems && quote.totalAmount === 0) {
    totalAmountText = "待報價";
  } else if (quote.hasUnpricedItems && quote.totalAmount > 0) {
    totalAmountText = `${formatCurrency(quote.totalAmount)}（含待報價）`;
  } else {
    totalAmountText = formatCurrency(quote.totalAmount);
  }

  return {
    summaryRemarkText: summaryParts.join(" ｜ "),
    totalAmountText,
  };
}

export function buildClassicOrderFormModel(quote: PublicQuoteDetail): ClassicOrderFormModel {
  const title = "駿 英 企 業 社 訂 購 單";
  const contactLine = `TEL:${COMPANY_INFO.phones.join("、")}   FAX:${COMPANY_INFO.fax}   ${COMPANY_INFO.address}`;
  const dateSource = quote.submittedAt ?? quote.createdAt;

  const customer: ClassicOrderFormCustomer = {
    orderingUnit: quote.companyName || quote.contactName,
    invoiceTitle: quote.invoiceTitle || quote.companyName || "",
    mobilePhone: quote.phone || "",
    taxId: quote.taxId || "",
    landlinePhone: quote.landlinePhone || "",
    fax: quote.fax || "",
    recipient: quote.contactName || "",
    email: quote.email || "",
    address: quote.shippingAddress || "",
  };

  const rows: ClassicOrderFormRow[] = quote.items.map((item, idx) => ({
    index: idx + 1,
    isBlank: false,
    skuCode: item.skuCodeSnapshot,
    productName: item.productNameSnapshot,
    specName: item.variantNameSnapshot || "標準款",
    quantityText: `${item.quantity} ${item.unitSnapshot}`.trim(),
    unitPriceText: item.unitPrice !== null ? formatCurrency(item.unitPrice) : "待報價",
    amountText: item.lineTotal !== null ? formatCurrency(item.lineTotal) : "待報價",
    remarkText: buildRowRemarkText(item),
  }));

  while (rows.length < CLASSIC_ORDER_FORM_MIN_ROWS) {
    rows.push({
      index: rows.length + 1,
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

  return {
    title,
    contactLine,
    quoteNumber: quote.quoteNumber,
    dateText: formatTaipeiDate(dateSource),
    customer,
    rows,
    footer: buildFooter(quote),
  };
}
