import { beforeEach, describe, expect, it } from "vitest";
import { staffUsers } from "@/db/schema";
import { ADMIN_SESSION_COOKIE, hashPassword } from "@/lib/admin-auth";
import { POST } from "@/app/api/admin/auth/login/route";
import { createJsonRequest, getTestDb, resetAllTestTables } from "@/test-utils/integration-db";

describe("POST /api/admin/auth/login", () => {
  const db = getTestDb();

  beforeEach(async () => {
    await resetAllTestTables(db);
  });

  it("returns 200 with HttpOnly SameSite=Lax cookie on valid credentials", async () => {
    await db.insert(staffUsers).values({
      email: "owner@junying.tw",
      name: "駿英店長",
      passwordHash: hashPassword("SecretPass123!"),
      isActive: true,
    });

    const req = createJsonRequest("http://localhost:3000/api/admin/auth/login", {
      method: "POST",
      body: { email: "OWNER@junying.tw", password: "SecretPass123!" },
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.staff.email).toBe("owner@junying.tw");
    expect(data.staff.name).toBe("駿英店長");

    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${ADMIN_SESSION_COOKIE}=`);
    expect(setCookie.toLowerCase()).toContain("httponly");
    expect(setCookie.toLowerCase()).toContain("samesite=lax");
  });

  it("returns 401 on wrong password or inactive account", async () => {
    await db.insert(staffUsers).values([
      {
        email: "owner@junying.tw",
        name: "駿英店長",
        passwordHash: hashPassword("CorrectPass!"),
        isActive: true,
      },
      {
        email: "disabled@junying.tw",
        name: "停用帳號",
        passwordHash: hashPassword("CorrectPass!"),
        isActive: false,
      },
    ]);

    const wrongPwRes = await POST(
      createJsonRequest("http://localhost:3000/api/admin/auth/login", {
        method: "POST",
        body: { email: "owner@junying.tw", password: "WrongPassword" },
      }),
    );
    expect(wrongPwRes.status).toBe(401);
    expect(wrongPwRes.headers.get("set-cookie")).toBeNull();

    const inactiveRes = await POST(
      createJsonRequest("http://localhost:3000/api/admin/auth/login", {
        method: "POST",
        body: { email: "disabled@junying.tw", password: "CorrectPass!" },
      }),
    );
    expect(inactiveRes.status).toBe(401);
  });

  it("returns 400 on malformed JSON", async () => {
    const res = await POST(
      createJsonRequest("http://localhost:3000/api/admin/auth/login", {
        method: "POST",
        rawBody: "{not-valid-json",
      }),
    );
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBeTruthy();
  });
});
