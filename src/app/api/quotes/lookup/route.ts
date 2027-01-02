import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { lookupQuoteShareToken } from "@/lib/quotes";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const db = getDb();
  const rateLimitResponse = await enforceRateLimit(db, request, {
    namespace: "quotes_lookup",
    maxRequests: 10,
    windowMs: 5 * 60 * 1000,
  });
  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  let body: { quoteNumber?: string; contact?: string };
  try {
    body = (await request.json()) as { quoteNumber?: string; contact?: string };
  } catch {
    return NextResponse.json({ error: "無效的 JSON 請求格式" }, { status: 400 });
  }

  const quoteNumber = (body.quoteNumber ?? "").trim();
  const contact = (body.contact ?? "").trim();

  if (!quoteNumber || !contact) {
    return NextResponse.json({ error: "請填寫詢價單號與手機、市內電話或 E-mail" }, { status: 400 });
  }

  const found = await lookupQuoteShareToken(db, { quoteNumber, contact });
  if (!found) {
    return NextResponse.json(
      { error: "查無符合的詢價單，請確認單號與聯絡電話或 E-mail 是否正確" },
      { status: 404 },
    );
  }

  return NextResponse.json(found, { status: 200 });
}
