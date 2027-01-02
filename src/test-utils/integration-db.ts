import { sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { getDb, type AppDb } from "@/db";
import { ADMIN_SESSION_COOKIE, createSessionToken } from "@/lib/admin-auth";

export function getTestDb(): AppDb {
  return getDb();
}

export async function resetAllTestTables(db: AppDb = getDb()): Promise<void> {
  await db.execute(
    sql`TRUNCATE TABLE
      api_rate_limits,
      quote_items,
      quotes,
      catalog_items,
      product_media,
      product_tags,
      product_categories,
      product_variants,
      products,
      tags,
      categories,
      catalog_editions,
      staff_users
    RESTART IDENTITY CASCADE`,
  );
}

export function createAdminSessionCookieHeader(
  staff: { staffId?: string; email?: string; name?: string } = {},
): string {
  const token = createSessionToken({
    staffId: staff.staffId ?? "00000000-0000-0000-0000-000000000001",
    email: staff.email ?? "admin@junying.tw",
    name: staff.name ?? "測試管理員",
  });
  return `${ADMIN_SESSION_COOKIE}=${token}`;
}

export function createJsonRequest(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    rawBody?: string;
    cookie?: string;
    headers?: Record<string, string>;
  } = {},
): NextRequest {
  const headers = new Headers();
  if (options.headers) {
    for (const [key, value] of Object.entries(options.headers)) {
      headers.set(key, value);
    }
  }
  if (options.body !== undefined || options.rawBody !== undefined) {
    headers.set("content-type", "application/json");
  }
  if (options.cookie) {
    headers.set("cookie", options.cookie);
  }

  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body:
      options.rawBody !== undefined
        ? options.rawBody
        : options.body !== undefined
          ? JSON.stringify(options.body)
          : undefined,
  });
}
