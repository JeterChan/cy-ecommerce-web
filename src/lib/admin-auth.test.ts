import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  clearAdminSessionCookie,
  createSessionToken,
  hashPassword,
  requireAdminApiSession,
  setAdminSessionCookie,
  verifyPassword,
  verifySessionToken,
} from "@/lib/admin-auth";

describe("admin-auth unit (scrypt + signed session + cookies)", () => {
  it("hashes and verifies passwords with scrypt and rejects malformed hashes", () => {
    const hash = hashPassword("Junying#2026");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("Junying#2026", hash)).toBe(true);
    expect(verifyPassword("wrong-password", hash)).toBe(false);

    // Malformed hashes must fail safely without throwing
    expect(verifyPassword("Junying#2026", "")).toBe(false);
    expect(verifyPassword("Junying#2026", "bcrypt$abc$def")).toBe(false);
    expect(verifyPassword("Junying#2026", "scrypt$$abc")).toBe(false);
    expect(verifyPassword("Junying#2026", "scrypt$salt$deadbeef")).toBe(false);
  });

  it("signs, verifies, and rejects tampered, wrong-secret, malformed, or expired tokens", () => {
    const secret = "test-session-secret";
    const nowMs = 1_700_000_000_000;
    const token = createSessionToken(
      { staffId: "staff-1", email: "owner@junying.tw", name: "駿英業主" },
      { secret, ttlSeconds: 3600, nowMs },
    );

    const valid = verifySessionToken(token, { secret, nowMs: nowMs + 1_000 });
    expect(valid?.staffId).toBe("staff-1");
    expect(valid?.email).toBe("owner@junying.tw");
    expect(valid?.name).toBe("駿英業主");

    // Tampered payload
    const [body, sig] = token.split(".");
    expect(verifySessionToken(`${body}x.${sig}`, { secret, nowMs })).toBeNull();

    // Wrong secret
    expect(verifySessionToken(token, { secret: "other-secret", nowMs })).toBeNull();

    // Expired at exact boundary and after
    expect(verifySessionToken(token, { secret, nowMs: nowMs + 3600 * 1000 })).toBeNull();
    const expired = createSessionToken(
      { staffId: "staff-1", email: "owner@junying.tw", name: "駿英業主" },
      { secret, ttlSeconds: -10, nowMs },
    );
    expect(verifySessionToken(expired, { secret, nowMs })).toBeNull();

    // Malformed / missing token
    expect(verifySessionToken(undefined, { secret })).toBeNull();
    expect(verifySessionToken(null, { secret })).toBeNull();
    expect(verifySessionToken("no-dot-token", { secret })).toBeNull();
    expect(verifySessionToken("a.b.c", { secret })).toBeNull();
    expect(verifySessionToken(".sig", { secret })).toBeNull();
  });

  it("enforces session cookie in requireAdminApiSession", () => {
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
    if (authResult.ok) {
      expect(authResult.session.staffId).toBe("staff-1");
    }
  });

  it("sets and clears HttpOnly SameSite=Lax admin session cookies", () => {
    const setRes = NextResponse.json({ ok: true });
    setAdminSessionCookie(setRes, "sample-token");
    const cookie = setRes.cookies.get(ADMIN_SESSION_COOKIE);
    expect(cookie?.value).toBe("sample-token");
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("lax");
    expect(cookie?.path).toBe("/");
    expect(cookie?.maxAge).toBeGreaterThan(0);

    const clearRes = NextResponse.json({ ok: true });
    clearAdminSessionCookie(clearRes);
    const cleared = clearRes.cookies.get(ADMIN_SESSION_COOKIE);
    expect(cleared?.value).toBe("");
    expect(cleared?.maxAge).toBe(0);
    expect(cleared?.httpOnly).toBe(true);
  });
});

describe("admin-auth session secret security", () => {
  const sampleUser = {
    staffId: "staff-1",
    email: "owner@junying.tw",
    name: "駿英業主",
  };
  const originalSecret = process.env.ADMIN_SESSION_SECRET;
  const sampleToken = createSessionToken(sampleUser, {
    secret: "bootstrap-secret-for-verify-test-12345",
    ttlSeconds: 3600,
    nowMs: 1_700_000_000_000,
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    if (originalSecret === undefined) {
      delete process.env.ADMIN_SESSION_SECRET;
    } else {
      process.env.ADMIN_SESSION_SECRET = originalSecret;
    }
  });

  it("throws in production when ADMIN_SESSION_SECRET is unset or whitespace only", () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.ADMIN_SESSION_SECRET;

    expect(() => createSessionToken(sampleUser)).toThrow();
    expect(() => verifySessionToken(sampleToken, { nowMs: 1_700_000_001_000 })).toThrow();

    vi.stubEnv("ADMIN_SESSION_SECRET", "   \t\n  ");
    expect(() => createSessionToken(sampleUser)).toThrow();
    expect(() => verifySessionToken(sampleToken, { nowMs: 1_700_000_001_000 })).toThrow();
  });

  it("throws in production when ADMIN_SESSION_SECRET is a known placeholder", () => {
    vi.stubEnv("NODE_ENV", "production");

    for (const placeholder of [
      "cy-ecommerce-dev-session-secret-change-in-prod",
      "change-this-to-a-long-random-secret",
    ]) {
      vi.stubEnv("ADMIN_SESSION_SECRET", placeholder);
      expect(() => createSessionToken(sampleUser)).toThrow();
      expect(() => verifySessionToken(sampleToken, { nowMs: 1_700_000_001_000 })).toThrow();
    }
  });

  it("throws in production when ADMIN_SESSION_SECRET is shorter than 32 chars after trim", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_SESSION_SECRET", `  ${"a".repeat(31)}  `);

    expect(() => createSessionToken(sampleUser)).toThrow();
    expect(() => verifySessionToken(sampleToken, { nowMs: 1_700_000_001_000 })).toThrow();
  });

  it("succeeds and round-trips in production with a strong secret (>= 32 chars)", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_SESSION_SECRET", "prod-strong-random-secret-key-0123456789");

    const nowMs = 1_700_000_000_000;
    const token = createSessionToken(sampleUser, { ttlSeconds: 3600, nowMs });
    const session = verifySessionToken(token, { nowMs: nowMs + 1_000 });
    expect(session?.staffId).toBe(sampleUser.staffId);
    expect(session?.email).toBe(sampleUser.email);
    expect(session?.name).toBe(sampleUser.name);
  });

  it("uses development fallback consistently in development and test when unset", () => {
    const nowMs = 1_700_000_000_000;
    let devToken = "";

    for (const env of ["development", "test"] as const) {
      vi.stubEnv("NODE_ENV", env);
      delete process.env.ADMIN_SESSION_SECRET;

      const token = createSessionToken(sampleUser, { ttlSeconds: 3600, nowMs });
      if (!devToken) {
        devToken = token;
      } else {
        expect(token).toBe(devToken);
      }

      const session = verifySessionToken(token, { nowMs: nowMs + 1_000 });
      expect(session?.staffId).toBe(sampleUser.staffId);
      expect(session?.email).toBe(sampleUser.email);
    }
  });
});
