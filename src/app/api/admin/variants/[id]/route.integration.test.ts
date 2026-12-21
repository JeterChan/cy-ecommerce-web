import { beforeEach, describe, expect, it } from "vitest";
import { products, productVariants } from "@/db/schema";
import { PATCH } from "@/app/api/admin/variants/[id]/route";
import {
  createAdminSessionCookieHeader,
  createJsonRequest,
  getTestDb,
  resetAllTestTables,
} from "@/test-utils/integration-db";

const MISSING_UUID = "00000000-0000-0000-0000-000000000000";

describe("PATCH /api/admin/variants/[id]", () => {
  const db = getTestDb();

  beforeEach(async () => {
    await resetAllTestTables(db);
  });

  it("returns 401 when unauthenticated", async () => {
    const res = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/variants/${MISSING_UUID}`, {
        method: "PATCH",
        body: { salePrice: 999 },
      }),
      { params: Promise.resolve({ id: MISSING_UUID }) },
    );
    expect(res.status).toBe(401);
  });

  it("updates variant fields with 200 and maps validation/JSON errors to 400 and missing variant to 404", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "var-api-prod", name: "規格測試商品", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "VAR-01",
        salePrice: "500.00",
        listPrice: "600.00",
        isDiscountEligible: true,
        status: "active",
      })
      .returning();

    const cookie = createAdminSessionCookieHeader();

    // Valid update -> 200
    const okRes = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/variants/${variant.id}`, {
        method: "PATCH",
        cookie,
        body: {
          salePrice: 750,
          listPrice: 900,
          status: "clearance",
          isDiscountEligible: false,
          notes: "限量特價",
        },
      }),
      { params: Promise.resolve({ id: variant.id }) },
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({
      id: variant.id,
      salePrice: 750,
      listPrice: 900,
      status: "clearance",
      isDiscountEligible: false,
      notes: "限量特價",
    });

    // Malformed JSON -> 400
    const badJson = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/variants/${variant.id}`, {
        method: "PATCH",
        cookie,
        rawBody: "{bad",
      }),
      { params: Promise.resolve({ id: variant.id }) },
    );
    expect(badJson.status).toBe(400);

    // Negative salePrice -> 400
    const negPrice = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/variants/${variant.id}`, {
        method: "PATCH",
        cookie,
        body: { salePrice: -10 },
      }),
      { params: Promise.resolve({ id: variant.id }) },
    );
    expect(negPrice.status).toBe(400);

    // Invalid status enum -> 400
    const badStatus = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/variants/${variant.id}`, {
        method: "PATCH",
        cookie,
        body: { status: "bogus" },
      }),
      { params: Promise.resolve({ id: variant.id }) },
    );
    expect(badStatus.status).toBe(400);

    // Missing variant -> 404
    const notFound = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/variants/${MISSING_UUID}`, {
        method: "PATCH",
        cookie,
        body: { salePrice: 300 },
      }),
      { params: Promise.resolve({ id: MISSING_UUID }) },
    );
    expect(notFound.status).toBe(404);
  });
});
