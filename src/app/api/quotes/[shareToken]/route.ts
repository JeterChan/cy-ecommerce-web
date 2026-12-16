import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { getQuoteByShareToken } from "@/lib/quotes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ shareToken: string }> },
) {
  const { shareToken } = await context.params;
  const db = getDb();
  const quote = await getQuoteByShareToken(db, decodeURIComponent(shareToken));

  if (!quote) {
    return NextResponse.json({ error: "找不到對應的報價單" }, { status: 404 });
  }

  return NextResponse.json(quote);
}
