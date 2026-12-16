import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { logger } from "@/lib/logger";
import {
  confirmQuoteByShareToken,
  QuoteNotFoundError,
  QuoteStateError,
} from "@/lib/quotes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ shareToken: string }> },
) {
  const { shareToken } = await context.params;
  const db = getDb();

  try {
    const confirmed = await confirmQuoteByShareToken(
      db,
      decodeURIComponent(shareToken),
    );
    logger.info(
      {
        event: "quote.confirmed_by_customer",
        quoteId: confirmed.id,
        quoteNumber: confirmed.quoteNumber,
      },
      "Customer confirmed quote",
    );
    return NextResponse.json(confirmed);
  } catch (err) {
    if (err instanceof QuoteNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    if (err instanceof QuoteStateError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    logger.error({ err, event: "quote.confirm_failed" }, "Failed to confirm quote");
    return NextResponse.json(
      { error: "確認報價單時發生伺服器錯誤，請稍後再試" },
      { status: 500 },
    );
  }
}
