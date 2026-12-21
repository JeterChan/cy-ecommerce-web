import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { staffUsers } from "@/db/schema";
import { authenticateStaff, upsertStaffUser } from "@/lib/admin-auth";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://cy_admin:cy_dev_password@localhost:5432/cy_ecommerce_test";

const { db, pool } = createDb(TEST_DB_URL);

describe("admin-auth integration (real PostgreSQL)", () => {
  beforeEach(async () => {
    await db.delete(staffUsers);
  });

  afterAll(async () => {
    await db.delete(staffUsers);
    await pool.end();
  });

  it("upserts staff_users, normalizes email, and resets password", async () => {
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

    expect(await authenticateStaff(db, "owner@junying.tw", "InitialPassword123!")).toBeNull();
    const ok2 = await authenticateStaff(db, "owner@junying.tw", "NewPassword456!");
    expect(ok2?.name).toBe("駿英老闆娘");
  });

  it("rejects blank credentials and inactive staff accounts", async () => {
    const created = await upsertStaffUser(db, {
      email: "disabled@junying.tw",
      password: "SecretPassword123!",
      name: "停用帳號",
    });

    expect(await authenticateStaff(db, "", "SecretPassword123!")).toBeNull();
    expect(await authenticateStaff(db, "disabled@junying.tw", "")).toBeNull();

    await db.update(staffUsers).set({ isActive: false }).where(eq(staffUsers.id, created.id));
    expect(await authenticateStaff(db, "disabled@junying.tw", "SecretPassword123!")).toBeNull();
  });
});
