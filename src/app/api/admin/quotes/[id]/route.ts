import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { requireAdminApiSession } from "@/lib/admin-auth";
import { logger } from "@/lib/logger";
import { notifyQuoteAccepted, notifyQuoteQuoted } from "@/lib/notifications/quote-notifications";
import {
  getAdminQuoteById,
  updateAdminQuote,
  type UpdateAdminQuoteInput,
} from "@/lib/admin-quotes";
import { QuoteNotFoundError, QuoteStateError, QuoteValidationError } from "@/lib/quotes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = requireAdminApiSession(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const quote = await getAdminQuoteById(db, id);
  if (!quote) {
    return NextResponse.json({ error: "找不到對應的報價單" }, { status: 404 });
  }
  return NextResponse.json(quote);
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = requireAdminApiSession(request);
  if (!auth.ok) return auth.response;

  let body: UpdateAdminQuoteInput;
  try {
    body = (await request.json()) as UpdateAdminQuoteInput;
  } catch {
    return NextResponse.json({ error: "無效的 JSON 請求格式" }, { status: 400 });
  }

  const { id } = await context.params;
  const db = getDb();

  try {
    const existing = await getAdminQuoteById(db, id);
    if (!existing) {
      return NextResponse.json({ error: "找不到對應的報價單" }, { status: 404 });
    }
    const previousStatus = existing.status;

    const updated = await updateAdminQuote(db, id, body);
    logger.info(
      {
        event: "admin.quote_updated",
        staffId: auth.session.staffId,
        quoteId: updated.id,
        quoteNumber: updated.quoteNumber,
        status: updated.status,
        totalAmount: updated.totalAmount,
      },
      "Staff updated quote",
    );

    const baseUrl = process.env.APP_BASE_URL || request.nextUrl.origin;
    const snapshot = {
      id: updated.id,
      quoteNumber: updated.quoteNumber,
      shareToken: updated.shareToken,
      status: updated.status,
      companyName: updated.companyName,
      contactName: updated.contactName,
      phone: updated.phone,
      email: updated.email,
      itemCount: updated.items.length,
      totalAmount: updated.totalAmount,
      validUntil: updated.validUntil,
      hasUnpricedItems: updated.hasUnpricedItems,
    };

    const transitionedToQuoted = previousStatus !== "quoted" && updated.status === "quoted";
    const explicitResendQuoted = body.sendQuoteNotification === true && updated.status === "quoted";
    if (transitionedToQuoted || explicitResendQuoted) {
      await notifyQuoteQuoted(snapshot, { baseUrl });
    }

    const transitionedToAccepted = previousStatus !== "accepted" && updated.status === "accepted";
    if (transitionedToAccepted) {
      await notifyQuoteAccepted(snapshot, { baseUrl, includeOwnerNotifications: false });
    }

    return NextResponse.json(updated);
  } catch (err) {
    if (err instanceof QuoteNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    if (err instanceof QuoteValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof QuoteStateError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    logger.error(
      { err, event: "admin.quote_update_failed", quoteId: id },
      "Failed to update admin quote",
    );
    return NextResponse.json({ error: "更新報價單時發生伺服器錯誤" }, { status: 500 });
  }
}
