import crypto from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { AppDb } from "@/db";
import { products, productVariants, quoteItems, quotes } from "@/db/schema";
import { calculateQuoteTotals, type QuoteTotals } from "@/lib/quote-pricing";

export type CustomerType = "individual" | "company" | "government";
export type PaymentMethod = "cod" | "postal_giro" | "bank_transfer" | "check";

export interface SubmitQuoteItemInput {
  variantId: string;
  quantity: number;
  customRequest?: string;
}

export interface SubmitQuoteInput {
  customerType: CustomerType;
  companyName?: string;
  contactName: string;
  taxId?: string;
  invoiceTitle?: string;
  phone?: string;
  landlinePhone?: string;
  fax?: string;
  email: string;
  lineId?: string;
  shippingAddress: string;
  paymentMethod?: PaymentMethod | null;
  buyerNotes?: string;
  website?: string;
  items: SubmitQuoteItemInput[];
}

export interface CreatedQuoteResult {
  id: string;
  quoteNumber: string;
  shareToken: string;
  status: "submitted";
  itemCount: number;
  totals: QuoteTotals;
}

export class QuoteValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuoteValidationError";
  }
}

export class QuoteNotFoundError extends Error {
  constructor(message = "找不到對應的報價單") {
    super(message);
    this.name = "QuoteNotFoundError";
  }
}

export class QuoteStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuoteStateError";
  }
}

export type QuoteStatus = "draft" | "submitted" | "quoted" | "accepted" | "expired" | "cancelled";

export interface PublicQuoteItem {
  id: string;
  skuCodeSnapshot: string;
  productNameSnapshot: string;
  variantNameSnapshot: string;
  unitSnapshot: string;
  isDiscountEligibleSnapshot: boolean;
  quantity: number;
  unitPrice: number | null;
  addonFee: number;
  lineTotal: number | null;
  customRequest: string;
  sortOrder: number;
}

export interface PublicQuoteDetail {
  id: string;
  quoteNumber: string;
  shareToken: string;
  status: QuoteStatus;
  customerType: CustomerType;
  companyName: string;
  contactName: string;
  taxId: string;
  invoiceTitle: string;
  phone: string;
  landlinePhone: string;
  fax: string;
  email: string;
  lineId: string;
  shippingAddress: string;
  paymentMethod: PaymentMethod | null;
  subtotalEligible: number;
  subtotalIneligible: number;
  discountRate: number;
  discountAmount: number;
  shippingFee: number;
  extraFee: number;
  totalAmount: number;
  buyerNotes: string;
  validUntil: string | null;
  submittedAt: string | null;
  quotedAt: string | null;
  acceptedAt: string | null;
  createdAt: string;
  isExpired: boolean;
  canCustomerConfirm: boolean;
  hasUnpricedItems: boolean;
  items: PublicQuoteItem[];
}

const VALID_CUSTOMER_TYPES = new Set<CustomerType>(["individual", "company", "government"]);
const VALID_PAYMENT_METHODS = new Set<PaymentMethod>([
  "cod",
  "postal_giro",
  "bank_transfer",
  "check",
]);

function generateQuoteNumber(now: Date): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `QT-${yyyy}${mm}${dd}-${suffix}`;
}

function generateShareToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export async function createSubmittedQuote(
  db: AppDb,
  input: SubmitQuoteInput,
): Promise<CreatedQuoteResult> {
  if ((input.website ?? "").trim().length > 0) {
    throw new QuoteValidationError("詢價單驗證失敗，請重新整理後再試");
  }

  if (!VALID_CUSTOMER_TYPES.has(input.customerType)) {
    throw new QuoteValidationError("客戶類型無效");
  }

  const contactName = (input.contactName ?? "").trim();
  if (!contactName) {
    throw new QuoteValidationError("請填寫收貨人／聯絡人姓名");
  }

  const phone = (input.phone ?? "").trim();
  const landlinePhone = (input.landlinePhone ?? "").trim();
  const fax = (input.fax ?? "").trim();
  const email = (input.email ?? "").trim();
  const lineId = (input.lineId ?? "").trim();

  if (!phone && !landlinePhone) {
    throw new QuoteValidationError("請至少填寫手機號碼或市內電話");
  }

  if (!email) {
    throw new QuoteValidationError("請填寫 E-mail（用於寄送詢價單與正式報價單保存）");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new QuoteValidationError("請填寫正確的 E-mail 格式");
  }

  const shippingAddress = (input.shippingAddress ?? "").trim();
  if (!shippingAddress) {
    throw new QuoteValidationError("請填寫住址／收件地址（供估算運費與配送）");
  }

  if (input.paymentMethod && !VALID_PAYMENT_METHODS.has(input.paymentMethod)) {
    throw new QuoteValidationError("付款方式無效");
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new QuoteValidationError("詢價車內至少需要一項商品");
  }

  // Deduplicate variantIds for DB lookup while preserving submitted item order
  const variantIds = Array.from(new Set(input.items.map((item) => item.variantId).filter(Boolean)));
  if (variantIds.length === 0) {
    throw new QuoteValidationError("詢價商品資料無效");
  }

  const variantRows = await db
    .select({
      variantId: productVariants.id,
      skuCode: productVariants.skuCode,
      variantName: productVariants.variantName,
      salePrice: productVariants.salePrice,
      unit: productVariants.unit,
      isDiscountEligible: productVariants.isDiscountEligible,
      isOversizeShipping: productVariants.isOversizeShipping,
      minOrderQty: productVariants.minOrderQty,
      status: productVariants.status,
      productName: products.name,
    })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(and(inArray(productVariants.id, variantIds), eq(products.isActive, true)));

  const variantMap = new Map(variantRows.map((row) => [row.variantId, row]));

  const normalizedItems = input.items.map((item, idx) => {
    const dbVariant = variantMap.get(item.variantId);
    if (!dbVariant) {
      throw new QuoteValidationError(`找不到對應的商品規格（${item.variantId}）`);
    }
    if (dbVariant.status === "discontinued") {
      throw new QuoteValidationError(`商品 ${dbVariant.skuCode} 已停產，無法加入詢價單`);
    }

    const quantity = Math.floor(Number(item.quantity));
    if (!Number.isFinite(quantity) || quantity < dbVariant.minOrderQty) {
      throw new QuoteValidationError(
        `商品 ${dbVariant.skuCode} 最低訂購量為 ${dbVariant.minOrderQty} ${dbVariant.unit}`,
      );
    }

    return {
      dbVariant,
      quantity,
      unitPrice: dbVariant.salePrice !== null ? Number(dbVariant.salePrice) : null,
      customRequest: (item.customRequest ?? "").trim(),
      sortOrder: idx,
    };
  });

  const totals = calculateQuoteTotals(
    normalizedItems.map((i) => ({
      unitPrice: i.unitPrice,
      quantity: i.quantity,
      isDiscountEligible: i.dbVariant.isDiscountEligible,
      isOversizeShipping: Boolean(i.dbVariant.isOversizeShipping),
    })),
  );

  const now = new Date();
  const quoteNumber = generateQuoteNumber(now);
  const shareToken = generateShareToken();

  const createdQuote = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(quotes)
      .values({
        quoteNumber,
        status: "submitted",
        shareToken,
        customerType: input.customerType,
        companyName: (input.companyName ?? "").trim(),
        contactName,
        taxId: (input.taxId ?? "").trim(),
        invoiceTitle: (input.invoiceTitle ?? "").trim(),
        phone,
        landlinePhone,
        fax,
        email,
        lineId,
        shippingAddress,
        paymentMethod: input.paymentMethod ?? null,
        subtotalEligible: totals.subtotalEligible.toFixed(2),
        subtotalIneligible: totals.subtotalIneligible.toFixed(2),
        discountRate: totals.discountRate.toFixed(4),
        discountAmount: totals.discountAmount.toFixed(2),
        shippingFee: "0.00",
        extraFee: "0.00",
        totalAmount: totals.estimatedTotal.toFixed(2),
        buyerNotes: (input.buyerNotes ?? "").trim(),
        submittedAt: now,
      })
      .returning({
        id: quotes.id,
        quoteNumber: quotes.quoteNumber,
        shareToken: quotes.shareToken,
      });

    await tx.insert(quoteItems).values(
      normalizedItems.map((item) => ({
        quoteId: inserted.id,
        variantId: item.dbVariant.variantId,
        skuCodeSnapshot: item.dbVariant.skuCode,
        productNameSnapshot: item.dbVariant.productName,
        variantNameSnapshot: item.dbVariant.variantName,
        unitSnapshot: item.dbVariant.unit,
        isDiscountEligibleSnapshot: item.dbVariant.isDiscountEligible,
        quantity: item.quantity,
        unitPrice: item.unitPrice !== null ? item.unitPrice.toFixed(2) : null,
        addonFee: "0.00",
        customRequest: item.customRequest,
        sortOrder: item.sortOrder,
      })),
    );

    return inserted;
  });

  return {
    id: createdQuote.id,
    quoteNumber: createdQuote.quoteNumber,
    shareToken: createdQuote.shareToken,
    status: "submitted",
    itemCount: normalizedItems.length,
    totals,
  };
}

function formatDateInTaipei(date: Date): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

function isDateExpired(validUntil: string | null, now: Date): boolean {
  if (!validUntil) return false;
  return formatDateInTaipei(now) > validUntil;
}

export async function getQuoteByShareToken(
  db: AppDb,
  shareToken: string,
  options: { now?: Date } = {},
): Promise<PublicQuoteDetail | null> {
  const token = (shareToken ?? "").trim();
  if (!token) return null;

  const [quote] = await db
    .select({
      id: quotes.id,
      quoteNumber: quotes.quoteNumber,
      shareToken: quotes.shareToken,
      status: quotes.status,
      customerType: quotes.customerType,
      companyName: quotes.companyName,
      contactName: quotes.contactName,
      taxId: quotes.taxId,
      invoiceTitle: quotes.invoiceTitle,
      phone: quotes.phone,
      landlinePhone: quotes.landlinePhone,
      fax: quotes.fax,
      email: quotes.email,
      lineId: quotes.lineId,
      shippingAddress: quotes.shippingAddress,
      paymentMethod: quotes.paymentMethod,
      subtotalEligible: quotes.subtotalEligible,
      subtotalIneligible: quotes.subtotalIneligible,
      discountRate: quotes.discountRate,
      discountAmount: quotes.discountAmount,
      shippingFee: quotes.shippingFee,
      extraFee: quotes.extraFee,
      totalAmount: quotes.totalAmount,
      buyerNotes: quotes.buyerNotes,
      validUntil: quotes.validUntil,
      submittedAt: quotes.submittedAt,
      quotedAt: quotes.quotedAt,
      acceptedAt: quotes.acceptedAt,
      createdAt: quotes.createdAt,
    })
    .from(quotes)
    .where(eq(quotes.shareToken, token))
    .limit(1);

  if (!quote) return null;

  const itemRows = await db
    .select()
    .from(quoteItems)
    .where(eq(quoteItems.quoteId, quote.id))
    .orderBy(asc(quoteItems.sortOrder), asc(quoteItems.createdAt));

  const now = options.now ?? new Date();
  const isExpired = isDateExpired(quote.validUntil, now);
  const items: PublicQuoteItem[] = itemRows.map((row) => ({
    id: row.id,
    skuCodeSnapshot: row.skuCodeSnapshot,
    productNameSnapshot: row.productNameSnapshot,
    variantNameSnapshot: row.variantNameSnapshot,
    unitSnapshot: row.unitSnapshot,
    isDiscountEligibleSnapshot: row.isDiscountEligibleSnapshot,
    quantity: row.quantity,
    unitPrice: row.unitPrice !== null ? Number(row.unitPrice) : null,
    addonFee: Number(row.addonFee),
    lineTotal: row.lineTotal !== null ? Number(row.lineTotal) : null,
    customRequest: row.customRequest,
    sortOrder: row.sortOrder,
  }));

  const hasUnpricedItems = items.some((i) => i.unitPrice === null);

  return {
    id: quote.id,
    quoteNumber: quote.quoteNumber,
    shareToken: quote.shareToken,
    status: quote.status,
    customerType: quote.customerType,
    companyName: quote.companyName,
    contactName: quote.contactName,
    taxId: quote.taxId,
    invoiceTitle: quote.invoiceTitle,
    phone: quote.phone,
    landlinePhone: quote.landlinePhone,
    fax: quote.fax,
    email: quote.email,
    lineId: quote.lineId,
    shippingAddress: quote.shippingAddress,
    paymentMethod: quote.paymentMethod,
    subtotalEligible: Number(quote.subtotalEligible),
    subtotalIneligible: Number(quote.subtotalIneligible),
    discountRate: Number(quote.discountRate),
    discountAmount: Number(quote.discountAmount),
    shippingFee: Number(quote.shippingFee),
    extraFee: Number(quote.extraFee),
    totalAmount: Number(quote.totalAmount),
    buyerNotes: quote.buyerNotes,
    validUntil: quote.validUntil,
    submittedAt: quote.submittedAt ? quote.submittedAt.toISOString() : null,
    quotedAt: quote.quotedAt ? quote.quotedAt.toISOString() : null,
    acceptedAt: quote.acceptedAt ? quote.acceptedAt.toISOString() : null,
    createdAt: quote.createdAt.toISOString(),
    isExpired,
    canCustomerConfirm: quote.status === "quoted" && !isExpired,
    hasUnpricedItems,
    items,
  };
}

export async function confirmQuoteByShareToken(
  db: AppDb,
  shareToken: string,
  options: { now?: Date } = {},
): Promise<PublicQuoteDetail> {
  const now = options.now ?? new Date();
  const current = await getQuoteByShareToken(db, shareToken, { now });

  if (!current) {
    throw new QuoteNotFoundError();
  }

  if (current.status === "accepted") {
    throw new QuoteStateError("此報價單已完成確認，無需重複操作");
  }

  if (current.status !== "quoted") {
    throw new QuoteStateError("此報價單目前尚未完成正式報價或已取消，無法進行確認");
  }

  if (current.isExpired) {
    throw new QuoteStateError("此報價單已超過有效期限，請聯繫駿英企業社重新報價");
  }

  const updated = await db
    .update(quotes)
    .set({
      status: "accepted",
      acceptedAt: now,
      updatedAt: now,
    })
    .where(and(eq(quotes.id, current.id), eq(quotes.status, "quoted")))
    .returning({ id: quotes.id });

  if (updated.length === 0) {
    throw new QuoteStateError("報價單狀態已變更，請重新整理頁面");
  }

  const refreshed = await getQuoteByShareToken(db, shareToken, { now });
  if (!refreshed) {
    throw new QuoteNotFoundError();
  }
  return refreshed;
}

export interface LookupQuoteInput {
  quoteNumber: string;
  contact: string;
}

export interface LookupQuoteResult {
  quoteNumber: string;
  shareToken: string;
  status: QuoteStatus;
}

function normalizePhoneForCompare(value: string): string {
  return value.replace(/[\s\-().]/g, "").toLowerCase();
}

export async function lookupQuoteShareToken(
  db: AppDb,
  input: LookupQuoteInput,
): Promise<LookupQuoteResult | null> {
  const quoteNumber = (input.quoteNumber ?? "").trim().toUpperCase();
  const contact = (input.contact ?? "").trim();
  if (!quoteNumber || !contact) return null;

  const [quote] = await db
    .select({
      quoteNumber: quotes.quoteNumber,
      shareToken: quotes.shareToken,
      status: quotes.status,
      phone: quotes.phone,
      landlinePhone: quotes.landlinePhone,
      email: quotes.email,
    })
    .from(quotes)
    .where(eq(quotes.quoteNumber, quoteNumber))
    .limit(1);

  if (!quote) return null;

  const normalizedEmail = contact.toLowerCase();
  const normalizedPhone = normalizePhoneForCompare(contact);

  const emailMatched =
    quote.email.trim().length > 0 && quote.email.trim().toLowerCase() === normalizedEmail;
  const mobileMatched =
    quote.phone.trim().length > 0 && normalizePhoneForCompare(quote.phone) === normalizedPhone;
  const landlineMatched =
    quote.landlinePhone.trim().length > 0 &&
    normalizePhoneForCompare(quote.landlinePhone) === normalizedPhone;

  if (!emailMatched && !mobileMatched && !landlineMatched) {
    return null;
  }

  return {
    quoteNumber: quote.quoteNumber,
    shareToken: quote.shareToken,
    status: quote.status,
  };
}
