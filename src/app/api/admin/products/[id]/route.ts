import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { requireAdminApiSession } from "@/lib/admin-auth";
import { logger } from "@/lib/logger";
import {
  AdminProductNotFoundError,
  AdminProductValidationError,
  updateAdminProduct,
  type UpdateAdminProductInput,
} from "@/lib/admin-products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = requireAdminApiSession(request);
  if (!auth.ok) return auth.response;

  let body: UpdateAdminProductInput;
  try {
    body = (await request.json()) as UpdateAdminProductInput;
  } catch {
    return NextResponse.json({ error: "無效的 JSON 格式" }, { status: 400 });
  }

  const { id } = await context.params;
  const db = getDb();

  try {
    const updated = await updateAdminProduct(db, id, body);
    return NextResponse.json(updated);
  } catch (err) {
    if (err instanceof AdminProductValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof AdminProductNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    logger.error(
      { err, event: "admin.product_update_failed", productId: id },
      "Failed to update admin product",
    );
    return NextResponse.json({ error: "更新商品上下架狀態失敗" }, { status: 500 });
  }
}
