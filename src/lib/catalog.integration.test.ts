import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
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
  quoteItems,
  quotes,
  tags,
} from "@/db/schema";
import { getCatalogFilters, listCatalogProducts } from "@/lib/catalog";
import type { Pool } from "pg";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://cy_admin:cy_dev_password@localhost:5432/cy_ecommerce_test";

describe("Catalog product listing & filtering (seam: listCatalogProducts / getCatalogFilters)", () => {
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
      sql`TRUNCATE TABLE quote_items, quotes, catalog_items, product_media, product_tags, product_categories, product_variants, products, tags, categories, catalog_editions RESTART IDENTITY CASCADE`,
    );
  });

  it("returns 20 active products per page with accurate totals, excludes inactive products, and resolves media URLs via MEDIA_BASE_URL", async () => {
    const [edition] = await db
      .insert(catalogEditions)
      .values({
        code: "2026_spring",
        title: "2026 春節 EDM",
      })
      .returning();

    for (let i = 1; i <= 25; i++) {
      const code = `A-${String(i).padStart(2, "0")}`;
      const [prod] = await db
        .insert(products)
        .values({
          slug: `prod-${code.toLowerCase()}`,
          name: `測試商品 ${i}`,
          isActive: true,
        })
        .returning();

      const [variant] = await db
        .insert(productVariants)
        .values({
          productId: prod.id,
          skuCode: code,
          variantName: `測試商品 ${i}`,
          salePrice: i === 2 ? null : String(i * 100),
          unit: "個",
          status: i === 1 ? "clearance" : "active",
          specsText: `規格 ${i}`,
        })
        .returning();

      await db.insert(productMedia).values({
        productId: prod.id,
        url: `/media/2026_春節/cropped_images/01_${code}.jpg`,
        localPath: `2026_春節/cropped_images/01_${code}.jpg`,
        altText: `商品照片 ${i}`,
        isPrimary: true,
      });

      await db.insert(catalogItems).values({
        editionId: edition.id,
        variantId: variant.id,
        editionProductCode: code,
        sourceFile: "01.jpg",
        pageNumber: 1,
        editionPriceText: i === 2 ? "未標示（出清特價）" : `特價 ${i * 100} 元`,
      });
    }

    const [hidden] = await db
      .insert(products)
      .values({
        slug: "hidden-prod",
        name: "已下架商品",
        isActive: false,
      })
      .returning();

    await db.insert(productVariants).values({
      productId: hidden.id,
      skuCode: "Z-99",
      variantName: "已下架商品",
      salePrice: "500",
    });

    const page1 = await listCatalogProducts(db, {
      page: 1,
      pageSize: 20,
      mediaBaseUrl: "/api/media",
    });

    expect(page1.total).toBe(25);
    expect(page1.page).toBe(1);
    expect(page1.pageSize).toBe(20);
    expect(page1.totalPages).toBe(2);
    expect(page1.items).toHaveLength(20);
    expect(page1.items.some((x) => x.skuCode === "Z-99")).toBe(false);

    const first = page1.items.find((x) => x.skuCode === "A-01");
    expect(first).toMatchObject({
      skuCode: "A-01",
      name: "測試商品 1",
      salePrice: 100,
      status: "clearance",
      mediaUrl: "/api/media/2026_春節/cropped_images/01_A-01.jpg",
      editionTitle: "2026 春節 EDM",
      pageNumber: 1,
    });

    const unpriced = page1.items.find((x) => x.skuCode === "A-02");
    expect(unpriced?.salePrice).toBeNull();

    const page2 = await listCatalogProducts(db, {
      page: 2,
      pageSize: 20,
      mediaBaseUrl: "https://cdn.example.com",
    });

    expect(page2.items).toHaveLength(5);
    expect(page2.items[0].mediaUrl.startsWith("https://cdn.example.com/")).toBe(true);
  });

  it("filters by partial SKU or name, Catalog Edition, Category tree (including parent->child), Tag intersection, and Unpriced Variant", async () => {
    const [edSpring, edXmas] = await db
      .insert(catalogEditions)
      .values([
        { code: "2026_spring", title: "2026 春節 EDM" },
        { code: "2025_xmas", title: "2025 聖誕節 EDM" },
      ])
      .returning();

    const [catSpringRoot, catXmasRoot] = await db
      .insert(categories)
      .values([
        { name: "春節裝飾", slug: "spring-decor" },
        { name: "聖誕燈飾", slug: "xmas-lights" },
      ])
      .returning();

    const [catLantern] = await db
      .insert(categories)
      .values([{ name: "DIY燈籠", slug: "diy-lantern", parentId: catSpringRoot.id }])
      .returning();

    const [tagClearance, tagTaiwan] = await db
      .insert(tags)
      .values([
        { name: "售完為止", slug: "while-supplies-last", tagGroup: "fulfillment" },
        { name: "台灣製造", slug: "made-in-taiwan", tagGroup: "origin" },
      ])
      .returning();

    // Product 1: Spring + DIY燈籠 + clearance + taiwan + priced
    const [p1] = await db
      .insert(products)
      .values({ slug: "km-0846", name: "立體財神爺擺飾", defaultCategoryId: catLantern.id })
      .returning();
    const [v1] = await db
      .insert(productVariants)
      .values({
        productId: p1.id,
        skuCode: "KM-0846",
        variantName: "20cm",
        salePrice: "400",
        status: "clearance",
      })
      .returning();
    await db
      .insert(productCategories)
      .values({ productId: p1.id, categoryId: catLantern.id, isPrimary: true });
    await db.insert(productTags).values([
      { productId: p1.id, tagId: tagClearance.id },
      { productId: p1.id, tagId: tagTaiwan.id },
    ]);
    await db.insert(catalogItems).values({
      editionId: edSpring.id,
      variantId: v1.id,
      editionProductCode: "KM-0846",
      sourceFile: "02.jpg",
      pageNumber: 2,
    });

    // Product 2: Spring + 春節裝飾 root + clearance only + UNPRICED
    const [p2] = await db
      .insert(products)
      .values({ slug: "clear-201", name: "萬事如意對聯掛飾", defaultCategoryId: catSpringRoot.id })
      .returning();
    const [v2] = await db
      .insert(productVariants)
      .values({
        productId: p2.id,
        skuCode: "201",
        variantName: "一對",
        salePrice: null,
        status: "clearance",
      })
      .returning();
    await db
      .insert(productCategories)
      .values({ productId: p2.id, categoryId: catSpringRoot.id, isPrimary: true });
    await db.insert(productTags).values({ productId: p2.id, tagId: tagClearance.id });
    await db.insert(catalogItems).values({
      editionId: edSpring.id,
      variantId: v2.id,
      editionProductCode: "201",
      sourceFile: "483087_0.jpg",
      pageNumber: null,
    });

    // Product 3: Xmas + 聖誕燈飾 + taiwan only + priced
    const [p3] = await db
      .insert(products)
      .values({ slug: "xmas-led", name: "LED 聖誕樹燈串", defaultCategoryId: catXmasRoot.id })
      .returning();
    const [v3] = await db
      .insert(productVariants)
      .values({
        productId: p3.id,
        skuCode: "X-100",
        variantName: "暖光",
        salePrice: "850",
        status: "active",
      })
      .returning();
    await db
      .insert(productCategories)
      .values({ productId: p3.id, categoryId: catXmasRoot.id, isPrimary: true });
    await db.insert(productTags).values({ productId: p3.id, tagId: tagTaiwan.id });
    await db.insert(catalogItems).values({
      editionId: edXmas.id,
      variantId: v3.id,
      editionProductCode: "X-100",
      sourceFile: "01.jpg",
      pageNumber: 1,
    });

    // 1. Partial SKU search
    const bySku = await listCatalogProducts(db, { q: "0846" });
    expect(bySku.items.map((x) => x.skuCode)).toEqual(["KM-0846"]);

    // 2. Chinese name search
    const byName = await listCatalogProducts(db, { q: "聖誕樹" });
    expect(byName.items.map((x) => x.skuCode)).toEqual(["X-100"]);

    // 3. Edition filter
    const byEdition = await listCatalogProducts(db, { edition: "2026_spring" });
    expect(byEdition.total).toBe(2);
    expect(byEdition.items.map((x) => x.skuCode).sort()).toEqual(["201", "KM-0846"]);

    // 4. Parent category includes child category products
    const byParentCat = await listCatalogProducts(db, { category: "spring-decor" });
    expect(byParentCat.total).toBe(2);

    // 5. Child category narrows down
    const byChildCat = await listCatalogProducts(db, { category: "diy-lantern" });
    expect(byChildCat.items.map((x) => x.skuCode)).toEqual(["KM-0846"]);

    // 6. Tag intersection (must match BOTH tags)
    const byTags = await listCatalogProducts(db, {
      tags: ["while-supplies-last", "made-in-taiwan"],
    });
    expect(byTags.items.map((x) => x.skuCode)).toEqual(["KM-0846"]);

    // 7. Unpriced Variant filter
    const byUnpriced = await listCatalogProducts(db, { unpricedOnly: true });
    expect(byUnpriced.items.map((x) => x.skuCode)).toEqual(["201"]);

    // 8. Facet metadata helper reflects selected edition counts
    const filters = await getCatalogFilters(db, { edition: "2026_spring" });
    expect(filters.editions).toHaveLength(2);
    expect(filters.tags.map((t) => t.slug)).toContain("while-supplies-last");
    const lanternCat = filters.categories.find((c) => c.slug === "diy-lantern");
    expect(lanternCat?.productCount).toBe(1);
    const xmasCat = filters.categories.find((c) => c.slug === "xmas-lights");
    expect(xmasCat).toBeUndefined();

    // 9. Multi-condition intersection (q + edition + category + tags + unpricedOnly)
    const combined = await listCatalogProducts(db, {
      q: "對聯",
      edition: "2026_spring",
      category: "spring-decor",
      tags: ["while-supplies-last"],
      unpricedOnly: true,
    });
    expect(combined.total).toBe(1);
    expect(combined.items.map((x) => x.skuCode)).toEqual(["201"]);

    // 10. Mixed Chinese + English search (case-insensitive)
    const mixedSearch = await listCatalogProducts(db, { q: "led 聖誕樹" });
    expect(mixedSearch.items.map((x) => x.skuCode)).toEqual(["X-100"]);

    // 11. Page clamping (out-of-range & non-positive) and unknown category
    const clampedHigh = await listCatalogProducts(db, { page: 999, pageSize: 2 });
    expect(clampedHigh.page).toBe(clampedHigh.totalPages);
    expect(clampedHigh.items.length).toBeGreaterThan(0);

    const clampedLow = await listCatalogProducts(db, { page: -3, pageSize: 2 });
    expect(clampedLow.page).toBe(1);

    const unknownCat = await listCatalogProducts(db, { category: "non-existent-category" });
    expect(unknownCat.total).toBe(0);
    expect(unknownCat.items).toEqual([]);
  });

  it("finds variants by cross-edition catalog_items.edition_product_code", async () => {
    const [ed2027, ed202609] = await db
      .insert(catalogEditions)
      .values([
        { code: "2027_01", title: "春節 EDM" },
        { code: "2026_09", title: "辦公展示、獎盃與清潔擴音 EDM" },
      ])
      .returning();

    const [prod] = await db
      .insert(products)
      .values({
        slug: "a-19-彩繪燈",
        name: "彩繪燈",
        isActive: true,
      })
      .returning();

    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "A-19-08-W",
        variantName: "8吋-白",
        salePrice: "22",
        unit: "個",
        status: "active",
        specsText: "8吋（約20.3cm）・白色",
      })
      .returning();

    await db.insert(catalogItems).values([
      {
        editionId: ed2027.id,
        variantId: variant.id,
        editionProductCode: "A-19",
        sourceFile: "640296_0.jpg",
        pageNumber: 1,
      },
      {
        editionId: ed202609.id,
        variantId: variant.id,
        editionProductCode: "I-01",
        sourceFile: "09.jpg",
        pageNumber: 9,
      },
    ]);

    const byI01 = await listCatalogProducts(db, { q: "I-01" });
    expect(byI01.total).toBe(1);
    expect(byI01.items.map((x) => x.skuCode)).toEqual(["A-19-08-W"]);

    const byA19 = await listCatalogProducts(db, { q: "A-19" });
    expect(byA19.total).toBe(1);
    expect(byA19.items.map((x) => x.skuCode)).toEqual(["A-19-08-W"]);
  });

  it("idempotently cleans up retired editions and exclusive products while preserving quotes and quote_items snapshots", async () => {
    const KEPT_ED_2027_ID = "48c3da6f-9201-5ca8-b8c7-075c10c1783d";
    const KEPT_ED_202609_ID = "0349299a-6f2d-5252-949c-20fc491b7e14";
    const KEPT_PROD_A01_ID = "fb4b88c2-9f7b-57ff-b9f8-22752860bee3";
    const KEPT_VAR_A01_ID = "c41937a1-d09b-5394-b6d4-bebc18707041";

    const [edLegacySpring, edLegacyXmas, edKept2027, edKept202609] = await db
      .insert(catalogEditions)
      .values([
        { code: "2026_spring", title: "駿英企業社 2026 春節 EDM", publishedAt: "2026-01-01" },
        { code: "2025_xmas", title: "駿英企業社 2025 聖誕節 EDM", publishedAt: "2025-10-01" },
        {
          id: KEPT_ED_2027_ID,
          code: "2027_01",
          title: "駿英企業社 2027.01 春節 EDM",
          publishedAt: "2027-01-01",
        },
        {
          id: KEPT_ED_202609_ID,
          code: "2026_09",
          title: "駿英企業社 2026.09 綜合目錄 EDM",
          publishedAt: "2026-09-01",
        },
      ])
      .returning();

    const [keptProdA01] = await db
      .insert(products)
      .values({
        id: KEPT_PROD_A01_ID,
        slug: "a-01-小型音樂花燈-不挑款",
        name: "小型音樂花燈(不挑款)",
        isActive: true,
      })
      .returning();
    const [keptVarA01] = await db
      .insert(productVariants)
      .values({
        id: KEPT_VAR_A01_ID,
        productId: keptProdA01.id,
        skuCode: "A-01",
        variantName: "小型音樂花燈(不挑款)",
        salePrice: "55",
        unit: "個",
      })
      .returning();

    const [oldProd] = await db
      .insert(products)
      .values({ slug: "legacy-xmas-tree-only", name: "舊聖誕專屬測試樹", isActive: true })
      .returning();
    const [oldVariant] = await db
      .insert(productVariants)
      .values({
        productId: oldProd.id,
        skuCode: "LEGACY-XMAS-999",
        variantName: "舊聖誕專屬測試樹",
        salePrice: "999",
        unit: "棵",
      })
      .returning();
    await db.insert(catalogItems).values([
      {
        editionId: edLegacySpring.id,
        variantId: oldVariant.id,
        editionProductCode: "LEGACY-S",
        sourceFile: "01.jpg",
        pageNumber: 1,
      },
      {
        editionId: edLegacyXmas.id,
        variantId: oldVariant.id,
        editionProductCode: "LEGACY-X",
        sourceFile: "01.jpg",
        pageNumber: 1,
      },
    ]);

    const [keptQuote] = await db
      .insert(quotes)
      .values({
        quoteNumber: "Q-TEST-SEED-001",
        status: "quoted",
        contactName: "測試窗口",
        totalAmount: "2053",
      })
      .returning();
    await db.insert(quoteItems).values([
      {
        quoteId: keptQuote.id,
        variantId: oldVariant.id,
        skuCodeSnapshot: "LEGACY-XMAS-999",
        productNameSnapshot: "舊聖誕專屬測試樹",
        variantNameSnapshot: "舊聖誕專屬測試樹",
        unitSnapshot: "棵",
        quantity: 2,
        unitPrice: "999",
        sortOrder: 0,
      },
      {
        quoteId: keptQuote.id,
        variantId: keptVarA01.id,
        skuCodeSnapshot: "A-01",
        productNameSnapshot: "小型音樂花燈(不挑款)",
        variantNameSnapshot: "小型音樂花燈(不挑款)",
        unitSnapshot: "個",
        quantity: 1,
        unitPrice: "55",
        sortOrder: 1,
      },
    ]);

    const seedSql = readFileSync(path.resolve(process.cwd(), "db/02_seed_edm.sql"), "utf-8");
    const client = await pool.connect();
    try {
      await client.query(seedSql);
      // Re-run to verify idempotency
      await client.query(seedSql);
    } finally {
      client.release();
    }

    // Editions updated in place and retired editions removed
    expect(edKept2027.code).toBe("2027_01");
    expect(edKept202609.code).toBe("2026_09");
    const filters = await getCatalogFilters(db);
    expect(filters.editions.map((e) => e.title)).toEqual([
      "春節 EDM",
      "辦公展示、獎盃與清潔擴音 EDM",
    ]);

    // Legacy exclusive product disappears from catalog
    const allResult = await listCatalogProducts(db, { edition: "all", q: "LEGACY-XMAS-999" });
    expect(allResult.total).toBe(0);

    // Exact expected row counts
    const prodCount = await db.execute(sql<{ c: number }>`SELECT count(*)::int AS c FROM products`);
    const varCount = await db.execute(
      sql<{ c: number }>`SELECT count(*)::int AS c FROM product_variants`,
    );
    expect(Number(prodCount.rows[0].c)).toBe(1466);
    expect(Number(varCount.rows[0].c)).toBe(1481);

    // Existing quote & quote_items snapshots remain intact; removed variantId decoupled via ON DELETE SET NULL, kept variantId preserved
    const [reloadedQuote] = await db.select().from(quotes).where(eq(quotes.id, keptQuote.id));
    expect(reloadedQuote.quoteNumber).toBe("Q-TEST-SEED-001");
    expect(Number(reloadedQuote.totalAmount)).toBe(2053);

    const reloadedItems = await db
      .select()
      .from(quoteItems)
      .where(eq(quoteItems.quoteId, keptQuote.id));
    const legacyItem = reloadedItems.find((i) => i.skuCodeSnapshot === "LEGACY-XMAS-999");
    const keptItem = reloadedItems.find((i) => i.skuCodeSnapshot === "A-01");
    expect(legacyItem?.variantId).toBeNull();
    expect(legacyItem?.productNameSnapshot).toBe("舊聖誕專屬測試樹");
    expect(legacyItem?.quantity).toBe(2);
    expect(Number(legacyItem?.unitPrice)).toBe(999);
    expect(keptItem?.variantId).toBe(KEPT_VAR_A01_ID);
    expect(keptItem?.productNameSnapshot).toBe("小型音樂花燈(不挑款)");
  });
});
