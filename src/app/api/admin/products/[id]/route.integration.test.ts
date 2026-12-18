import { beforeEach, describe, expect, it } from "vitest";
import { products } from "@/db/schema";
import { PATCH } from "@/app/api/admin/products/[id]/route";
import {
  createAdminSessionCookieHeader,
  createJsonRequest,
  getTestDb,
  resetAllTestTables,
} from "@/test-utils/integration-db";

const MISSING_UUID = "00000000-0000-0000-0000-000000000000";

describe("PATCH /api/admin/products/[id]", () => {
  const db = getTestDb();

  beforeEach(async () => {
    await resetAllTestTables(db);
  });

  it("returns 401 when unauthenticated", async () => {
    const res = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/products/${MISSING_UUID}`, {
        method: "PATCH",
        body: { isActive: false },
      }),
      { params: Promise.resolve({ id: MISSING_UUID }) },
    );
    expect(res.status).toBe(401);
  });

  it("updates isActive with 200 and maps invalid JSON/body to 400 and missing product to 404", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "toggle-api-prod", name: "上下架測試商品", isActive: true })
      .returning();

    const cookie = createAdminSessionCookieHeader();

    // Valid update -> 200
    const okRes = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/products/${prod.id}`, {
        method: "PATCH",
        cookie,
        body: { isActive: false },
      }),
      { params: Promise.resolve({ id: prod.id }) },
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ id: prod.id, isActive: false });

    // Malformed JSON -> 400
    const badJson = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/products/${prod.id}`, {
        method: "PATCH",
        cookie,
        rawBody: "{bad",
      }),
      { params: Promise.resolve({ id: prod.id }) },
    );
    expect(badJson.status).toBe(400);

    // Non-boolean isActive -> 400
    const invalidType = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/products/${prod.id}`, {
        method: "PATCH",
        cookie,
        body: { isActive: "yes" },
      }),
      { params: Promise.resolve({ id: prod.id }) },
    );
    expect(invalidType.status).toBe(400);

    // Missing product -> 404
    const notFound = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/products/${MISSING_UUID}`, {
        method: "PATCH",
        cookie,
        body: { isActive: true },
      }),
      { params: Promise.resolve({ id: MISSING_UUID }) },
    );
    expect(notFound.status).toBe(404);
  });
});
