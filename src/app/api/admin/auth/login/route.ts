import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { authenticateStaff, createSessionToken, setAdminSessionCookie } from "@/lib/admin-auth";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const db = getDb();
  const rateLimitResponse = await enforceRateLimit(db, request, {
    namespace: "admin_login",
    maxRequests: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  let body: { email?: string; password?: string };
  try {
    body = (await request.json()) as { email?: string; password?: string };
  } catch {
    return NextResponse.json({ error: "無效的請求格式" }, { status: 400 });
  }

  const staff = await authenticateStaff(db, body.email ?? "", body.password ?? "");
  if (!staff) {
    return NextResponse.json({ error: "帳號或密碼錯誤，請重新確認" }, { status: 401 });
  }

  const token = createSessionToken(staff);
  const response = NextResponse.json({
    ok: true,
    staff,
  });
  setAdminSessionCookie(response, token);
  return response;
}
