import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { requireAdminApiSession } from "@/lib/admin-auth";
import { listAdminQuotes } from "@/lib/admin-quotes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = requireAdminApiSession(request);
  if (!auth.ok) return auth.response;

  const sp = request.nextUrl.searchParams;
  const page = Number.parseInt(sp.get("page") ?? "1", 10);
  const pageSize = Number.parseInt(sp.get("pageSize") ?? "20", 10);

  const db = getDb();
  const result = await listAdminQuotes(db, {
    status: sp.get("status") ?? "all",
    q: sp.get("q") ?? undefined,
    page: Number.isNaN(page) ? 1 : page,
    pageSize: Number.isNaN(pageSize) ? 20 : pageSize,
  });

  return NextResponse.json(result);
}
