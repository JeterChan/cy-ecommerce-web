import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import {
  createSubmittedQuote,
  QuoteValidationError,
  type SubmitQuoteInput,
} from "@/lib/quotes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: SubmitQuoteInput;
  try {
    body = (await request.json()) as SubmitQuoteInput;
  } catch {
    return NextResponse.json({ error: "無效的 JSON 請求格式" }, { status: 400 });
  }

  try {
    const db = getDb();
    const result = await createSubmittedQuote(db, body);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof QuoteValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("Failed to create quote:", err);
    return NextResponse.json(
      { error: "建立詢價單時發生伺服器錯誤，請稍後再試" },
      { status: 500 },
    );
  }
}
