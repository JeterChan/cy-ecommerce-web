import { beforeEach, describe, expect, it } from "vitest";
import { products, productVariants } from "@/db/schema";
import { GET } from "@/app/api/products/[slug]/route";
import { getTestDb, resetAllTestTables } from "@/test-utils/integration-db";

describe("GET /api/products/[slug]", () => {
  const db = getTestDb();

  beforeEach(async () => {
    await resetAllTestTables(db);
  });

  it("returns 200 with product detail and variants for an active product", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "lantern-deluxe", name: "豪華宮燈", isActive: true })
      .returning();
    await db.insert(productVariants).values([
      { productId: prod.id, skuCode: "LNT-S", variantName: "小號", salePrice: "500.00" },
      { productId: prod.id, skuCode: "LNT-L", variantName: "大號", salePrice: "900.00" },
    ]);

    const res = await GET(new Request("http://localhost:3000/api/products/lantern-deluxe"), {
      params: Promise.resolve({ slug: "lantern-deluxe" }),
    });
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.slug).toBe("lantern-deluxe");
    expect(data.name).toBe("豪華宮燈");
    expect(data.variants).toHaveLength(2);
  });

  it("returns 404 for inactive or non-existent slugs", async () => {
    await db
      .insert(products)
      .values({ slug: "hidden-lantern", name: "已下架宮燈", isActive: false });

    const inactiveRes = await GET(
      new Request("http://localhost:3000/api/products/hidden-lantern"),
      {
        params: Promise.resolve({ slug: "hidden-lantern" }),
      },
    );
    expect(inactiveRes.status).toBe(404);

    const missingRes = await GET(new Request("http://localhost:3000/api/products/no-such-slug"), {
      params: Promise.resolve({ slug: "no-such-slug" }),
    });
    expect(missingRes.status).toBe(404);
  });
});
