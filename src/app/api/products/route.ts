import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { listCatalogProducts } from "@/lib/catalog";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const page = Number(searchParams.get("page") ?? "1") || 1;
  const q = searchParams.get("q") ?? undefined;
  const edition = searchParams.get("edition") ?? undefined;
  const category = searchParams.get("category") ?? undefined;
  const tagsParam = searchParams.get("tags");
  const tags = tagsParam ? tagsParam.split(",").filter(Boolean) : undefined;
  const unpricedOnly = searchParams.get("unpriced") === "1";

  const result = await listCatalogProducts(getDb(), {
    page,
    pageSize: 20,
    q,
    edition,
    category,
    tags,
    unpricedOnly,
  });
  return NextResponse.json(result);
}
