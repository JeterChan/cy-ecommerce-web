import { beforeEach, describe, expect, it } from "vitest";
import {
  catalogEditions,
  catalogItems,
  categories,
  productCategories,
  products,
  productTags,
  productVariants,
  tags,
} from "@/db/schema";
import { GET } from "@/app/api/products/route";
import { getTestDb, resetAllTestTables } from "@/test-utils/integration-db";

describe("GET /api/products", () => {
  const db = getTestDb();

  beforeEach(async () => {
    await resetAllTestTables(db);
  });

  it("passes query params (q, edition, category, tags, unpriced, page) and returns 20-item paginated JSON", async () => {
    const [edition] = await db
      .insert(catalogEditions)
      .values({ code: "2026_spring", title: "2026 春節 EDM" })
      .returning();
    const [cat] = await db
      .insert(categories)
      .values({ name: "春節掛飾", slug: "spring-hang" })
      .returning();
    const [tag] = await db
      .insert(tags)
      .values({ name: "台灣製造", slug: "made-in-taiwan", tagGroup: "origin" })
      .returning();

    for (let i = 1; i <= 22; i++) {
      const code = `P-${String(i).padStart(2, "0")}`;
      const [p] = await db
        .insert(products)
        .values({ slug: `prod-${i}`, name: `春節商品 ${i}`, isActive: true })
        .returning();
      const [v] = await db
        .insert(productVariants)
        .values({
          productId: p.id,
          skuCode: code,
          salePrice: i === 1 ? null : String(i * 100),
          status: "active",
        })
        .returning();
      await db.insert(catalogItems).values({
        editionId: edition.id,
        variantId: v.id,
        editionProductCode: code,
        sourceFile: "01.jpg",
        pageNumber: 1,
      });
      await db.insert(productCategories).values({
        productId: p.id,
        categoryId: cat.id,
        isPrimary: true,
      });
      if (i === 1) {
        await db.insert(productTags).values({ productId: p.id, tagId: tag.id });
      }
    }

    // Default page 1 returns 20 items out of 22
    const page1Res = await GET(new Request("http://localhost:3000/api/products"));
    expect(page1Res.status).toBe(200);
    const page1 = await page1Res.json();
    expect(page1.total).toBe(22);
    expect(page1.pageSize).toBe(20);
    expect(page1.totalPages).toBe(2);
    expect(page1.items).toHaveLength(20);

    // Combined query filters narrow down to P-01
    const filteredRes = await GET(
      new Request(
        "http://localhost:3000/api/products?q=P-01&edition=2026_spring&category=spring-hang&tags=made-in-taiwan&unpriced=1",
      ),
    );
    expect(filteredRes.status).toBe(200);
    const filtered = await filteredRes.json();
    expect(filtered.total).toBe(1);
    expect(filtered.items[0].skuCode).toBe("P-01");
    expect(filtered.items[0].salePrice).toBeNull();
  });
});
