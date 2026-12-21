import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { requireAdminApiSession } from "@/lib/admin-auth";
import { logger } from "@/lib/logger";
import {
  AdminProductNotFoundError,
  AdminProductValidationError,
  updateAdminVariant,
  type UpdateAdminVariantInput,
} from "@/lib/admin-products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = requireAdminApiSession(request);
  if (!auth.ok) return auth.response;

  let body: UpdateAdminVariantInput;
  try {
    body = (await request.json()) as UpdateAdminVariantInput;
  } catch {
    return NextResponse.json({ error: "無效的 JSON 格式" }, { status: 400 });
  }

  const { id } = await context.params;
  const db = getDb();

  try {
    const updated = await updateAdminVariant(db, id, body);
    return NextResponse.json(updated);
  } catch (err) {
    if (err instanceof AdminProductValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof AdminProductNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    logger.error(
      { err, event: "admin.variant_update_failed", variantId: id },
      "Failed to update admin variant",
    );
    return NextResponse.json({ error: "更新規格資料失敗" }, { status: 500 });
  }
}
