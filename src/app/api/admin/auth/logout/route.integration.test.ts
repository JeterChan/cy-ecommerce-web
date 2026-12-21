import { describe, expect, it } from "vitest";
import { ADMIN_SESSION_COOKIE } from "@/lib/admin-auth";
import { POST } from "@/app/api/admin/auth/logout/route";

describe("POST /api/admin/auth/logout", () => {
  it("returns 200 and clears the admin session cookie", async () => {
    const res = await POST();
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data).toEqual({ ok: true });

    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${ADMIN_SESSION_COOKIE}=;`);
    expect(setCookie).toContain("Max-Age=0");
  });
});
