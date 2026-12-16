import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { requireAdminApiSession } from "@/lib/admin-auth";
import { listAdminProducts } from "@/lib/admin-products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = requireAdminApiSession(request);
  if (!auth.ok) return auth.response;

  const sp = request.nextUrl.searchParams;
  const page = Number.parseInt(sp.get("page") ?? "1", 10);
  const pageSize = Number.parseInt(sp.get("pageSize") ?? "25", 10);
  const activeParam = sp.get("active");
  const active =
    activeParam === "active" || activeParam === "inactive"
      ? activeParam
      : "all";

  const db = getDb();
  const result = await listAdminProducts(db, {
    q: sp.get("q") ?? undefined,
    edition: sp.get("edition") ?? "all",
    status: sp.get("status") ?? "all",
    active,
    page: Number.isNaN(page) ? 1 : page,
    pageSize: Number.isNaN(pageSize) ? 25 : pageSize,
  });

  return NextResponse.json(result);
}
