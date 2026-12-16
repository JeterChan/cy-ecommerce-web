import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getProductDetailBySlug } from "@/lib/product-detail";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const decodedSlug = decodeURIComponent(slug);
  const detail = await getProductDetailBySlug(getDb(), decodedSlug);
  if (!detail) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
  return NextResponse.json(detail);
}
