import { sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import type { AppDb } from "@/db";

const MAX_KEY_LENGTH = 200;
const CLEANUP_PROBABILITY = 0.05;

export interface RateLimitOptions {
  namespace: string;
  clientIp: string;
  maxRequests: number;
  windowMs: number;
  now?: Date;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  hitCount: number;
  resetAt: Date;
}

export interface EnforceRateLimitOptions {
  namespace: string;
  maxRequests: number;
  windowMs: number;
  now?: Date;
}

function resolveEffectiveMaxRequests(defaultMax: number): number {
  const raw = process.env.RATE_LIMIT_MAX_OVERRIDE?.trim();
  if (!raw || !/^\d+$/.test(raw)) {
    return defaultMax;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultMax;
}

export function extractClientIp(request: NextRequest): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  return "unknown";
}

export async function checkRateLimit(
  db: AppDb,
  options: RateLimitOptions,
): Promise<RateLimitResult> {
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();
  const nextResetIso = new Date(now.getTime() + options.windowMs).toISOString();
  const effectiveMax = resolveEffectiveMaxRequests(options.maxRequests);
  const key = `${options.namespace}:${options.clientIp}`.slice(0, MAX_KEY_LENGTH);

  if (Math.random() < CLEANUP_PROBABILITY) {
    await db.execute(sql`DELETE FROM api_rate_limits WHERE reset_at <= ${nowIso}::timestamptz`);
  }

  const result = await db.execute<{ hit_count: number | string; reset_at: string | Date }>(sql`
    INSERT INTO api_rate_limits (key, hit_count, reset_at)
    VALUES (${key}, 1, ${nextResetIso}::timestamptz)
    ON CONFLICT (key) DO UPDATE
    SET
      hit_count = CASE
        WHEN api_rate_limits.reset_at <= ${nowIso}::timestamptz THEN 1
        ELSE api_rate_limits.hit_count + 1
      END,
      reset_at = CASE
        WHEN api_rate_limits.reset_at <= ${nowIso}::timestamptz THEN ${nextResetIso}::timestamptz
        ELSE api_rate_limits.reset_at
      END
    RETURNING hit_count, reset_at
  `);

  const row = result.rows[0];
  const hitCount = Number(row.hit_count);
  const resetAt = row.reset_at instanceof Date ? row.reset_at : new Date(row.reset_at);
  const allowed = hitCount <= effectiveMax;
  const remaining = Math.max(0, effectiveMax - hitCount);
  const retryAfterSeconds = allowed
    ? 0
    : Math.max(1, Math.ceil((resetAt.getTime() - now.getTime()) / 1000));

  return {
    allowed,
    remaining,
    retryAfterSeconds,
    hitCount,
    resetAt,
  };
}

export async function enforceRateLimit(
  db: AppDb,
  request: NextRequest,
  options: EnforceRateLimitOptions,
): Promise<NextResponse | null> {
  const clientIp = extractClientIp(request);
  const result = await checkRateLimit(db, {
    ...options,
    clientIp,
  });

  if (result.allowed) {
    return null;
  }

  return NextResponse.json(
    { error: "請求過於頻繁，請稍後再試" },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfterSeconds),
      },
    },
  );
}
