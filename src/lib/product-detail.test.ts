import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDb, type AppDb } from "@/db";
import {
  catalogEditions,
  catalogItems,
  categories,
  productCategories,
  productMedia,
  products,
  productTags,
  productVariants,
  tags,
} from "@/db/schema";
import { getProductDetailBySlug } from "@/lib/product-detail";
import type { Pool } from "pg";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://cy_admin:cy_dev_password@localhost:5432/cy_ecommerce_test";

describe("Product detail lookup (seam: getProductDetailBySlug)", () => {
  let pool: Pool;
  let db: AppDb;

  beforeAll(() => {
    const conn = createDb(TEST_DB_URL);
    pool = conn.pool;
    db = conn.db;
  });

  afterAll(async () => {
    await pool.end();
  });

  beforeEach(async () => {
    await db.execute(
      sql`TRUNCATE TABLE catalog_items, product_media, product_tags, product_categories, product_variants, products, tags, categories, catalog_editions RESTART IDENTITY CASCADE`,
    );
  });

  it("returns full product detail with multiple variants, media assets, categories, tags, oversize flag, and edition appearances", async () => {
    const [edition] = await db
      .insert(catalogEditions)
      .values({ code: "2026_spring", title: "2026 春節 EDM" })
      .returning();

    const [cat] = await db
      .insert(categories)
      .values({ name: "財神擺飾", slug: "god-of-wealth" })
      .returning();

    const [tag] = await db
      .insert(tags)
      .values({ name: "台灣製造", slug: "made-in-taiwan", tagGroup: "origin" })
      .returning();

    const [prod] = await db
      .insert(products)
      .values({
        slug: "god-of-wealth-series",
        name: "喜氣財神擺飾系列",
        description: "多尺寸立體紅袍財神爺",
        defaultCategoryId: cat.id,
        isActive: true,
      })
      .returning();

    await db
      .insert(productCategories)
      .values({ productId: prod.id, categoryId: cat.id, isPrimary: true });
    await db.insert(productTags).values({ productId: prod.id, tagId: tag.id });

    const [vSmall, vLarge] = await db
      .insert(productVariants)
      .values([
        {
          productId: prod.id,
          skuCode: "KM-0846",
          variantName: "20cm",
          salePrice: "400",
          listPrice: "550",
          unit: "個",
          lengthCm: "20",
          widthCm: "15",
          heightCm: "20",
          specsText: "高20cm",
          specsJson: { material: "絨布" },
          status: "active",
          minOrderQty: 2,
          sortOrder: 1,
        },
        {
          productId: prod.id,
          skuCode: "KM-0853",
          variantName: "145cm",
          salePrice: "14850",
          unit: "個",
          isDiscountEligible: false,
          lengthCm: "80",
          widthCm: "60",
          heightCm: "145",
          specsText: "高145cm，大型擺飾",
          status: "clearance",
          isMadeToOrder: true,
          notes: "單價超過萬元不適用滿額折扣",
          sortOrder: 2,
        },
      ])
      .returning();

    await db.insert(productMedia).values({
      productId: prod.id,
      url: "/media/2026_春節/cropped_images/02_KM-0846.jpg",
      localPath: "2026_春節/cropped_images/02_KM-0846.jpg",
      altText: "財神爺大合照",
      isPrimary: true,
    });

    await db.insert(catalogItems).values([
      {
        editionId: edition.id,
        variantId: vSmall.id,
        editionProductCode: "KM-0846",
        sourceFile: "02.jpg",
        pageNumber: 2,
        editionPriceText: "特價 400 元",
      },
      {
        editionId: edition.id,
        variantId: vLarge.id,
        editionProductCode: "KM-0853",
        sourceFile: "02.jpg",
        pageNumber: 2,
        editionPriceText: "特價 14850 元",
      },
    ]);

    const detail = await getProductDetailBySlug(db, "god-of-wealth-series", {
      mediaBaseUrl: "/api/media",
    });

    expect(detail).not.toBeNull();
    expect(detail?.name).toBe("喜氣財神擺飾系列");
    expect(detail?.categories.map((c) => c.slug)).toEqual(["god-of-wealth"]);
    expect(detail?.tags.map((t) => t.slug)).toEqual(["made-in-taiwan"]);
    expect(detail?.media).toHaveLength(1);
    expect(detail?.media[0].url).toBe(
      "/api/media/2026_春節/cropped_images/02_KM-0846.jpg",
    );
    expect(detail?.variants).toHaveLength(2);
    expect(detail?.variants[0]).toMatchObject({
      skuCode: "KM-0846",
      salePrice: 400,
      listPrice: 550,
      minOrderQty: 2,
      isOversizeShipping: false,
    });
    expect(detail?.variants[1]).toMatchObject({
      skuCode: "KM-0853",
      salePrice: 14850,
      isDiscountEligible: false,
      isOversizeShipping: true,
      isMadeToOrder: true,
      status: "clearance",
    });
    expect(detail?.variants[0].editions[0]).toMatchObject({
      editionTitle: "2026 春節 EDM",
      pageNumber: 2,
    });
  });

  it("returns null for inactive or nonexistent products", async () => {
    await db.insert(products).values({
      slug: "hidden-item",
      name: "下架商品",
      isActive: false,
    });

    expect(await getProductDetailBySlug(db, "hidden-item")).toBeNull();
    expect(await getProductDetailBySlug(db, "does-not-exist")).toBeNull();
  });
});
