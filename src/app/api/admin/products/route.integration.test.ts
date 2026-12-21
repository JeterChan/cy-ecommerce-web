import { beforeEach, describe, expect, it } from "vitest";
import { catalogEditions, catalogItems, products, productVariants } from "@/db/schema";
import { GET } from "@/app/api/admin/products/route";
import {
  createAdminSessionCookieHeader,
  createJsonRequest,
  getTestDb,
  resetAllTestTables,
} from "@/test-utils/integration-db";

describe("GET /api/admin/products", () => {
  const db = getTestDb();

  beforeEach(async () => {
    await resetAllTestTables(db);
  });

  it("returns 401 when unauthenticated", async () => {
    const res = await GET(createJsonRequest("http://localhost:3000/api/admin/products"));
    expect(res.status).toBe(401);
  });

  it("returns filtered admin product rows when authenticated", async () => {
    const [edition] = await db
      .insert(catalogEditions)
      .values({ code: "2026_spring", title: "2026 春節特刊", isActive: true })
      .returning();

    const [p1] = await db
      .insert(products)
      .values({ slug: "adm-p1", name: "發財樹擺飾", isActive: true })
      .returning();
    const [v1] = await db
      .insert(productVariants)
      .values({ productId: p1.id, skuCode: "ADMP-01", salePrice: "800.00", status: "active" })
      .returning();
    await db.insert(catalogItems).values({
      editionId: edition.id,
      variantId: v1.id,
      editionProductCode: "ADMP-01",
      sourceFile: "01.jpg",
      pageNumber: 1,
    });

    const [p2] = await db
      .insert(products)
      .values({ slug: "adm-p2", name: "已停用擺飾", isActive: false })
      .returning();
    await db.insert(productVariants).values({
      productId: p2.id,
      skuCode: "ADMP-02",
      salePrice: "400.00",
      status: "clearance",
    });

    const cookie = createAdminSessionCookieHeader();

    const inactiveRes = await GET(
      createJsonRequest("http://localhost:3000/api/admin/products?active=inactive", { cookie }),
    );
    expect(inactiveRes.status).toBe(200);
    const inactiveData = await inactiveRes.json();
    expect(inactiveData.items).toHaveLength(1);
    expect(inactiveData.items[0].skuCode).toBe("ADMP-02");

    const editionRes = await GET(
      createJsonRequest("http://localhost:3000/api/admin/products?edition=2026_spring&q=發財樹", {
        cookie,
      }),
    );
    expect(editionRes.status).toBe(200);
    const editionData = await editionRes.json();
    expect(editionData.items).toHaveLength(1);
    expect(editionData.items[0].skuCode).toBe("ADMP-01");
  });
});
