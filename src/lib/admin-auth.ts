import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import type { AppDb } from "@/db";
import { staffUsers } from "@/db/schema";

export const ADMIN_SESSION_COOKIE = "cy_admin_session";
const DEFAULT_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface StaffSession {
  staffId: string;
  email: string;
  name: string;
  exp: number;
}

const DEV_FALLBACK_SECRET = "cy-ecommerce-dev-session-secret-change-in-prod";
const INSECURE_SECRETS = new Set<string>([
  DEV_FALLBACK_SECRET,
  "change-this-to-a-long-random-secret",
]);

function getSessionSecret(override?: string): string {
  if (override !== undefined) {
    return override;
  }

  const secret = (process.env.ADMIN_SESSION_SECRET ?? "").trim();
  if (process.env.NODE_ENV === "production") {
    if (!secret || secret.length < 32 || INSECURE_SECRETS.has(secret)) {
      throw new Error(
        "Production environment requires a strong ADMIN_SESSION_SECRET (>= 32 chars)",
      );
    }
    return secret;
  }

  return secret || DEV_FALLBACK_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function signPayload(encodedPayload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

export function createSessionToken(
  user: { staffId: string; email: string; name: string },
  options: { secret?: string; ttlSeconds?: number; nowMs?: number } = {},
): string {
  const secret = getSessionSecret(options.secret);
  const nowSec = Math.floor((options.nowMs ?? Date.now()) / 1000);
  const payload: StaffSession = {
    staffId: user.staffId,
    email: user.email,
    name: user.name,
    exp: nowSec + (options.ttlSeconds ?? DEFAULT_TTL_SECONDS),
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(encoded, secret);
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined | null,
  options: { secret?: string; nowMs?: number } = {},
): StaffSession | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const secret = getSessionSecret(options.secret);
  const expectedSig = signPayload(encoded, secret);
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as StaffSession;
    const nowSec = Math.floor((options.nowMs ?? Date.now()) / 1000);
    if (!parsed.staffId || !parsed.email || typeof parsed.exp !== "number") {
      return null;
    }
    if (parsed.exp <= nowSec) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function upsertStaffUser(
  db: AppDb,
  input: { email: string; password: string; name: string },
): Promise<{ id: string; email: string; name: string }> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim() || "駿英業主";
  const passwordHash = hashPassword(input.password);
  const now = new Date();

  const [row] = await db
    .insert(staffUsers)
    .values({
      email,
      passwordHash,
      name,
      isActive: true,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: staffUsers.email,
      set: {
        passwordHash,
        name,
        isActive: true,
        updatedAt: now,
      },
    })
    .returning({
      id: staffUsers.id,
      email: staffUsers.email,
      name: staffUsers.name,
    });

  return row;
}

export async function authenticateStaff(
  db: AppDb,
  email: string,
  password: string,
): Promise<{ staffId: string; email: string; name: string } | null> {
  const normalizedEmail = (email ?? "").trim().toLowerCase();
  if (!normalizedEmail || !password) return null;

  const [staff] = await db
    .select()
    .from(staffUsers)
    .where(and(eq(staffUsers.email, normalizedEmail), eq(staffUsers.isActive, true)))
    .limit(1);

  if (!staff) return null;
  if (!verifyPassword(password, staff.passwordHash)) return null;

  return {
    staffId: staff.id,
    email: staff.email,
    name: staff.name,
  };
}

export function getAdminSessionFromRequest(request: NextRequest): StaffSession | null {
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  return verifySessionToken(token);
}

export async function getAdminSessionFromCookies(): Promise<StaffSession | null> {
  const store = await cookies();
  const token = store.get(ADMIN_SESSION_COOKIE)?.value;
  return verifySessionToken(token);
}

export function requireAdminApiSession(
  request: NextRequest,
): { ok: true; session: StaffSession } | { ok: false; response: NextResponse } {
  const session = getAdminSessionFromRequest(request);
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json({ error: "未授權存取，請先登入業主後台" }, { status: 401 }),
    };
  }
  return { ok: true, session };
}

export function setAdminSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DEFAULT_TTL_SECONDS,
  });
}

export function clearAdminSessionCookie(response: NextResponse): void {
  response.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
