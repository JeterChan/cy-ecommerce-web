import { and, asc, count, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import type { AppDb } from "@/db";
import { quoteItems, quotes } from "@/db/schema";
import { calculateQuoteTotals } from "@/lib/quote-pricing";
import {
  QuoteNotFoundError,
  QuoteStateError,
  QuoteValidationError,
  type CustomerType,
  type PaymentMethod,
  type PublicQuoteItem,
  type QuoteStatus,
} from "@/lib/quotes";

export interface AdminQuoteSummary {
  id: string;
  quoteNumber: string;
  shareToken: string;
  status: QuoteStatus;
  customerType: CustomerType;
  companyName: string;
  contactName: string;
  phone: string;
  landlinePhone: string;
  lineId: string;
  totalAmount: number;
  validUntil: string | null;
  submittedAt: string | null;
  quotedAt: string | null;
  acceptedAt: string | null;
  createdAt: string;
}

export interface AdminQuoteDetail extends AdminQuoteSummary {
  taxId: string;
  invoiceTitle: string;
  fax: string;
  email: string;
  shippingAddress: string;
  paymentMethod: PaymentMethod | null;
  subtotalEligible: number;
  subtotalIneligible: number;
  discountRate: number;
  discountRateOverride: number | null;
  discountAmount: number;
  shippingFee: number;
  extraFee: number;
  buyerNotes: string;
  internalNotes: string;
  hasUnpricedItems: boolean;
  items: PublicQuoteItem[];
}

export interface ListAdminQuotesParams {
  status?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}

export interface ListAdminQuotesResult {
  items: AdminQuoteSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  statusCounts: Record<string, number>;
}

export interface AdminQuoteItemPatch {
  id: string;
  quantity?: number;
  unitPrice?: number | null;
  addonFee?: number;
  customRequest?: string;
}

export interface UpdateAdminQuoteInput {
  status?: QuoteStatus;
  shippingFee?: number;
  extraFee?: number;
  discountRateOverride?: number | null;
  sendQuoteNotification?: boolean;
  paymentMethod?: PaymentMethod | null;
  validUntil?: string | null;
  buyerNotes?: string;
  internalNotes?: string;
  items?: AdminQuoteItemPatch[];
}

const VALID_STATUSES = new Set<QuoteStatus>([
  "draft",
  "submitted",
  "quoted",
  "accepted",
  "expired",
  "cancelled",
]);

function defaultValidUntilDate(now: Date): string {
  const future = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(future);
}

export async function listAdminQuotes(
  db: AppDb,
  params: ListAdminQuotesParams = {},
): Promise<ListAdminQuotesResult> {
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));
  const requestedPage = Math.max(1, params.page ?? 1);

  const conditions: SQL[] = [];
  if (
    params.status &&
    params.status !== "all" &&
    VALID_STATUSES.has(params.status as QuoteStatus)
  ) {
    conditions.push(eq(quotes.status, params.status as QuoteStatus));
  }

  const q = params.q?.trim();
  if (q) {
    const pattern = `%${q}%`;
    const searchCond = or(
      ilike(quotes.quoteNumber, pattern),
      ilike(quotes.companyName, pattern),
      ilike(quotes.contactName, pattern),
      ilike(quotes.phone, pattern),
      ilike(quotes.landlinePhone, pattern),
      ilike(quotes.email, pattern),
      ilike(quotes.lineId, pattern),
    );
    if (searchCond) conditions.push(searchCond);
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ total }] = await db.select({ total: count() }).from(quotes).where(whereClause);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * pageSize;

  const [rows, groupedCounts] = await Promise.all([
    db
      .select({
        id: quotes.id,
        quoteNumber: quotes.quoteNumber,
        shareToken: quotes.shareToken,
        status: quotes.status,
        customerType: quotes.customerType,
        companyName: quotes.companyName,
        contactName: quotes.contactName,
        phone: quotes.phone,
        landlinePhone: quotes.landlinePhone,
        lineId: quotes.lineId,
        totalAmount: quotes.totalAmount,
        validUntil: quotes.validUntil,
        submittedAt: quotes.submittedAt,
        quotedAt: quotes.quotedAt,
        acceptedAt: quotes.acceptedAt,
        createdAt: quotes.createdAt,
      })
      .from(quotes)
      .where(whereClause)
      .orderBy(desc(quotes.createdAt))
      .limit(pageSize)
      .offset(offset),
    db.select({ status: quotes.status, cnt: count() }).from(quotes).groupBy(quotes.status),
  ]);

  const statusCounts: Record<string, number> = {
    all: 0,
    submitted: 0,
    quoted: 0,
    accepted: 0,
    expired: 0,
    cancelled: 0,
  };
  for (const row of groupedCounts) {
    statusCounts[row.status] = row.cnt;
    statusCounts.all += row.cnt;
  }

  return {
    items: rows.map((r) => ({
      id: r.id,
      quoteNumber: r.quoteNumber,
      shareToken: r.shareToken,
      status: r.status,
      customerType: r.customerType,
      companyName: r.companyName,
      contactName: r.contactName,
      phone: r.phone,
      landlinePhone: r.landlinePhone,
      lineId: r.lineId,
      totalAmount: Number(r.totalAmount),
      validUntil: r.validUntil,
      submittedAt: r.submittedAt ? r.submittedAt.toISOString() : null,
      quotedAt: r.quotedAt ? r.quotedAt.toISOString() : null,
      acceptedAt: r.acceptedAt ? r.acceptedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
    totalPages,
    statusCounts,
  };
}

export async function getAdminQuoteById(db: AppDb, id: string): Promise<AdminQuoteDetail | null> {
  const [quote] = await db.select().from(quotes).where(eq(quotes.id, id)).limit(1);

  if (!quote) return null;

  const itemRows = await db
    .select()
    .from(quoteItems)
    .where(eq(quoteItems.quoteId, quote.id))
    .orderBy(asc(quoteItems.sortOrder), asc(quoteItems.createdAt));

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
    discountRateOverride:
      quote.discountRateOverride !== null ? Number(quote.discountRateOverride) : null,
    discountAmount: Number(quote.discountAmount),
    shippingFee: Number(quote.shippingFee),
    extraFee: Number(quote.extraFee),
    totalAmount: Number(quote.totalAmount),
    buyerNotes: quote.buyerNotes,
    internalNotes: quote.internalNotes,
    validUntil: quote.validUntil,
    submittedAt: quote.submittedAt ? quote.submittedAt.toISOString() : null,
    quotedAt: quote.quotedAt ? quote.quotedAt.toISOString() : null,
    acceptedAt: quote.acceptedAt ? quote.acceptedAt.toISOString() : null,
    createdAt: quote.createdAt.toISOString(),
    hasUnpricedItems: items.some((i) => i.unitPrice === null),
    items,
  };
}

export async function updateAdminQuote(
  db: AppDb,
  id: string,
  input: UpdateAdminQuoteInput,
  options: { now?: Date } = {},
): Promise<AdminQuoteDetail> {
  const existing = await getAdminQuoteById(db, id);
  if (!existing) {
    throw new QuoteNotFoundError();
  }

  const targetStatus = input.status ?? existing.status;
  if (!VALID_STATUSES.has(targetStatus)) {
    throw new QuoteValidationError("無效的報價單狀態");
  }

  if (
    existing.status === "accepted" &&
    targetStatus !== "accepted" &&
    targetStatus !== "cancelled"
  ) {
    throw new QuoteStateError("已確認的報價單不可退回未確認狀態");
  }

  if (existing.status === "cancelled" && targetStatus !== "cancelled") {
    throw new QuoteStateError("已取消的報價單不可變更為其他狀態");
  }

  // Merge updated items with existing items
  const patchMap = new Map((input.items ?? []).map((p) => [p.id, p]));
  const mergedItems = existing.items.map((item) => {
    const patch = patchMap.get(item.id);
    if (!patch) return item;

    const quantity =
      patch.quantity !== undefined ? Math.floor(Number(patch.quantity)) : item.quantity;
    if (!Number.isFinite(quantity) || quantity < 1) {
      throw new QuoteValidationError(`品項 ${item.skuCodeSnapshot} 的數量必須大於 0`);
    }

    const unitPrice =
      patch.unitPrice !== undefined
        ? patch.unitPrice === null
          ? null
          : Number(patch.unitPrice)
        : item.unitPrice;
    if (unitPrice !== null && (!Number.isFinite(unitPrice) || unitPrice < 0)) {
      throw new QuoteValidationError(`品項 ${item.skuCodeSnapshot} 的單價無效`);
    }

    const addonFee = patch.addonFee !== undefined ? Number(patch.addonFee) : item.addonFee;
    if (!Number.isFinite(addonFee) || addonFee < 0) {
      throw new QuoteValidationError(`品項 ${item.skuCodeSnapshot} 的加價金額無效`);
    }

    return {
      ...item,
      quantity,
      unitPrice,
      addonFee,
      customRequest:
        patch.customRequest !== undefined ? patch.customRequest.trim() : item.customRequest,
    };
  });

  if (
    (targetStatus === "quoted" || targetStatus === "accepted") &&
    mergedItems.some((i) => i.unitPrice === null)
  ) {
    throw new QuoteValidationError("尚有未標價品項（需詢價），請先補齊所有單價再送出正式報價");
  }

  const shippingFee =
    input.shippingFee !== undefined ? Number(input.shippingFee) : existing.shippingFee;
  const extraFee = input.extraFee !== undefined ? Number(input.extraFee) : existing.extraFee;
  if (
    !Number.isFinite(shippingFee) ||
    shippingFee < 0 ||
    !Number.isFinite(extraFee) ||
    extraFee < 0
  ) {
    throw new QuoteValidationError("運費與額外費用必須為非負數");
  }

  const autoTotals = calculateQuoteTotals(
    mergedItems.map((i) => ({
      unitPrice: i.unitPrice,
      quantity: i.quantity,
      isDiscountEligible: i.isDiscountEligibleSnapshot,
      addonFee: i.addonFee,
    })),
    { shippingFee, extraFee },
  );

  let effectiveDiscountRateOverride: number | null = existing.discountRateOverride;
  if (input.discountRateOverride === null) {
    effectiveDiscountRateOverride = null;
  } else if (input.discountRateOverride !== undefined) {
    const override = Number(input.discountRateOverride);
    if (!Number.isFinite(override) || override <= 0 || override > 1) {
      throw new QuoteValidationError("折數必須介於 0.01 至 1.00 之間");
    }
    effectiveDiscountRateOverride = override;
  }

  const discountRate =
    effectiveDiscountRateOverride !== null
      ? effectiveDiscountRateOverride
      : autoTotals.discountRate;
  const discountAmount =
    effectiveDiscountRateOverride !== null
      ? Math.round(autoTotals.subtotalEligible * (1 - discountRate))
      : autoTotals.discountAmount;

  const totalAmount =
    autoTotals.subtotalEligible -
    discountAmount +
    autoTotals.subtotalIneligible +
    shippingFee +
    extraFee;

  const now = options.now ?? new Date();
  let quotedAt: Date | null = existing.quotedAt ? new Date(existing.quotedAt) : null;
  let acceptedAt: Date | null = existing.acceptedAt ? new Date(existing.acceptedAt) : null;
  let validUntil = input.validUntil !== undefined ? input.validUntil : existing.validUntil;

  if (targetStatus === "quoted" && !quotedAt) {
    quotedAt = now;
  }
  if (targetStatus === "quoted" && !validUntil) {
    validUntil = defaultValidUntilDate(now);
  }
  if (targetStatus === "accepted") {
    if (!quotedAt) quotedAt = now;
    if (!acceptedAt) acceptedAt = now;
  }

  await db.transaction(async (tx) => {
    for (const item of mergedItems) {
      if (patchMap.has(item.id)) {
        await tx
          .update(quoteItems)
          .set({
            quantity: item.quantity,
            unitPrice: item.unitPrice !== null ? item.unitPrice.toFixed(2) : null,
            addonFee: item.addonFee.toFixed(2),
            customRequest: item.customRequest,
          })
          .where(and(eq(quoteItems.id, item.id), eq(quoteItems.quoteId, id)));
      }
    }

    await tx
      .update(quotes)
      .set({
        status: targetStatus,
        subtotalEligible: autoTotals.subtotalEligible.toFixed(2),
        subtotalIneligible: autoTotals.subtotalIneligible.toFixed(2),
        discountRate: discountRate.toFixed(4),
        discountRateOverride:
          effectiveDiscountRateOverride !== null ? effectiveDiscountRateOverride.toFixed(4) : null,
        discountAmount: discountAmount.toFixed(2),
        shippingFee: shippingFee.toFixed(2),
        extraFee: extraFee.toFixed(2),
        totalAmount: totalAmount.toFixed(2),
        paymentMethod:
          input.paymentMethod !== undefined ? input.paymentMethod : existing.paymentMethod,
        validUntil: validUntil || null,
        buyerNotes: input.buyerNotes !== undefined ? input.buyerNotes.trim() : existing.buyerNotes,
        internalNotes:
          input.internalNotes !== undefined ? input.internalNotes.trim() : existing.internalNotes,
        quotedAt,
        acceptedAt,
        updatedAt: now,
      })
      .where(eq(quotes.id, id));
  });

  const refreshed = await getAdminQuoteById(db, id);
  if (!refreshed) {
    throw new QuoteNotFoundError();
  }
  return refreshed;
}
