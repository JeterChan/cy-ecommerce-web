import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { createDb } from "@/db";
import { staffUsers } from "@/db/schema";
import {
  ADMIN_SESSION_COOKIE,
  authenticateStaff,
  createSessionToken,
  hashPassword,
  requireAdminApiSession,
  upsertStaffUser,
  verifyPassword,
  verifySessionToken,
} from "@/lib/admin-auth";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://cy_admin:cy_dev_password@localhost:5432/cy_ecommerce_test";

const { db, pool } = createDb(TEST_DB_URL);

describe("admin-auth (scrypt + signed session + real PostgreSQL)", () => {
  beforeEach(async () => {
    await db.delete(staffUsers);
  });

  afterAll(async () => {
    await db.delete(staffUsers);
    await pool.end();
  });

  it("hashes and verifies passwords with scrypt", () => {
    const hash = hashPassword("Junying#2026");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("Junying#2026", hash)).toBe(true);
    expect(verifyPassword("wrong-password", hash)).toBe(false);
  });

  it("signs, verifies, and rejects tampered or expired session tokens", () => {
    const secret = "test-session-secret";
    const token = createSessionToken(
      { staffId: "staff-1", email: "owner@junying.tw", name: "駿英業主" },
      { secret, ttlSeconds: 3600 },
    );

    const valid = verifySessionToken(token, { secret });
    expect(valid?.staffId).toBe("staff-1");
    expect(valid?.email).toBe("owner@junying.tw");

    // Tampered token
    const [body, sig] = token.split(".");
    const tampered = `${body}x.${sig}`;
    expect(verifySessionToken(tampered, { secret })).toBeNull();

    // Expired token
    const expired = createSessionToken(
      { staffId: "staff-1", email: "owner@junying.tw", name: "駿英業主" },
      { secret, ttlSeconds: -10 },
    );
    expect(verifySessionToken(expired, { secret })).toBeNull();
  });

  it("upserts staff_users and authenticates against PostgreSQL", async () => {
    await upsertStaffUser(db, {
      email: "Owner@Junying.tw",
      password: "InitialPassword123!",
      name: "駿英老闆",
    });

    const ok = await authenticateStaff(db, "owner@junying.tw", "InitialPassword123!");
    expect(ok).not.toBeNull();
    expect(ok?.name).toBe("駿英老闆");

    const badPw = await authenticateStaff(db, "owner@junying.tw", "wrong");
    expect(badPw).toBeNull();

    // Reset password via upsertStaffUser
    await upsertStaffUser(db, {
      email: "owner@junying.tw",
      password: "NewPassword456!",
      name: "駿英老闆娘",
    });

    expect(
      await authenticateStaff(db, "owner@junying.tw", "InitialPassword123!"),
    ).toBeNull();
    const ok2 = await authenticateStaff(db, "owner@junying.tw", "NewPassword456!");
    expect(ok2?.name).toBe("駿英老闆娘");
  });

  it("returns 401 when admin API request has no valid session cookie", () => {
    const unauthReq = new NextRequest("http://localhost:3000/api/admin/quotes");
    const unauthResult = requireAdminApiSession(unauthReq);
    expect(unauthResult.ok).toBe(false);
    if (!unauthResult.ok) {
      expect(unauthResult.response.status).toBe(401);
    }

    const token = createSessionToken({
      staffId: "staff-1",
      email: "owner@junying.tw",
      name: "駿英業主",
    });
    const authReq = new NextRequest("http://localhost:3000/api/admin/quotes", {
      headers: {
        cookie: `${ADMIN_SESSION_COOKIE}=${token}`,
      },
    });
    const authResult = requireAdminApiSession(authReq);
    expect(authResult.ok).toBe(true);
  });
});
