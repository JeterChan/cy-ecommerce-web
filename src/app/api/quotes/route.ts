import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { logger } from "@/lib/logger";
import { notifyQuoteSubmitted } from "@/lib/notifications/quote-notifications";
import { createSubmittedQuote, QuoteValidationError, type SubmitQuoteInput } from "@/lib/quotes";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const db = getDb();
  const rateLimitResponse = await enforceRateLimit(db, request, {
    namespace: "quotes_submit",
    maxRequests: 5,
    windowMs: 10 * 60 * 1000,
  });
  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  let body: SubmitQuoteInput;
  try {
    body = (await request.json()) as SubmitQuoteInput;
  } catch {
    return NextResponse.json({ error: "無效的 JSON 請求格式" }, { status: 400 });
  }

  try {
    const result = await createSubmittedQuote(db, body);
    logger.info(
      {
        event: "quote.submitted",
        quoteId: result.id,
        quoteNumber: result.quoteNumber,
        itemCount: result.itemCount,
        estimatedTotal: result.totals.estimatedTotal,
      },
      "Customer submitted quote",
    );

    await notifyQuoteSubmitted(
      {
        id: result.id,
        quoteNumber: result.quoteNumber,
        shareToken: result.shareToken,
        status: result.status,
        companyName: (body.companyName ?? "").trim(),
        contactName: (body.contactName ?? "").trim(),
        phone: (body.phone ?? "").trim(),
        email: (body.email ?? "").trim(),
        itemCount: result.itemCount,
        totalAmount: result.totals.estimatedTotal,
        validUntil: null,
        hasUnpricedItems: result.totals.hasUnpricedItems,
      },
      { baseUrl: process.env.APP_BASE_URL || request.nextUrl.origin },
    );

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof QuoteValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    logger.error({ err, event: "quote.submit_failed" }, "Failed to create quote");
    return NextResponse.json({ error: "建立詢價單時發生伺服器錯誤，請稍後再試" }, { status: 500 });
  }
}
