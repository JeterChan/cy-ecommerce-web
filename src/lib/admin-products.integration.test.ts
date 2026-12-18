import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "@/db";
import {
  catalogEditions,
  catalogItems,
  products,
  productVariants,
  quoteItems,
  quotes,
} from "@/db/schema";
import { listCatalogProducts } from "@/lib/catalog";
import { createSubmittedQuote, getQuoteByShareToken } from "@/lib/quotes";
import {
  AdminProductNotFoundError,
  AdminProductValidationError,
  listAdminProducts,
  updateAdminProduct,
  updateAdminVariant,
} from "@/lib/admin-products";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://cy_admin:cy_dev_password@localhost:5432/cy_ecommerce_test";

const { db, pool } = createDb(TEST_DB_URL);

async function resetTables() {
  await db.delete(quoteItems);
  await db.delete(quotes);
  await db.delete(catalogItems);
  await db.delete(catalogEditions);
  await db.delete(productVariants);
  await db.delete(products);
}

describe("admin-products (against real PostgreSQL)", () => {
  beforeEach(async () => {
    await resetTables();
  });

  afterAll(async () => {
    await resetTables();
    await pool.end();
  });

  it("filters by sku_code, product name, catalog edition, and status", async () => {
    const [edSpring] = await db
      .insert(catalogEditions)
      .values({ code: "2026_spring", title: "2026 春節特刊", isActive: true })
      .returning();

    const [p1] = await db
      .insert(products)
      .values({ slug: "p-lantern", name: "春節大紅燈籠", isActive: true })
      .returning();
    const [v1] = await db
      .insert(productVariants)
      .values({
        productId: p1.id,
        skuCode: "SPR-100",
        salePrice: "500.00",
        status: "active",
      })
      .returning();

    const [p2] = await db
      .insert(products)
      .values({ slug: "p-bell", name: "聖誕鈴鐺", isActive: true })
      .returning();
    await db.insert(productVariants).values({
      productId: p2.id,
      skuCode: "XMAS-200",
      salePrice: "300.00",
      status: "clearance",
    });

    await db.insert(catalogItems).values({
      editionId: edSpring.id,
      variantId: v1.id,
      editionProductCode: "SPR-100",
      sourceFile: "page01.jpg",
      pageNumber: 1,
    });

    const byEdition = await listAdminProducts(db, { edition: "2026_spring" });
    expect(byEdition.items).toHaveLength(1);
    expect(byEdition.items[0].skuCode).toBe("SPR-100");

    const byStatus = await listAdminProducts(db, { status: "clearance" });
    expect(byStatus.items).toHaveLength(1);
    expect(byStatus.items[0].skuCode).toBe("XMAS-200");

    const byQuery = await listAdminProducts(db, { q: "燈籠" });
    expect(byQuery.items).toHaveLength(1);
    expect(byQuery.items[0].skuCode).toBe("SPR-100");
  });

  it("reflects product toggle and variant price/discount updates immediately in storefront and quote calculation", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "live-sync-prod", name: "特選禮品組", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "SYNC-01",
        salePrice: "1000.00",
        listPrice: "1200.00",
        isDiscountEligible: true,
        status: "active",
      })
      .returning();

    // 1. Reject negative price
    await expect(updateAdminVariant(db, variant.id, { salePrice: -50 })).rejects.toThrow(
      AdminProductValidationError,
    );

    // 2. Update price to 2000, mark discount-ineligible, add notes
    const updatedVar = await updateAdminVariant(db, variant.id, {
      salePrice: 2000,
      listPrice: 2500,
      isDiscountEligible: false,
      status: "clearance",
      notes: "售完不補",
    });
    expect(updatedVar.salePrice).toBe(2000);
    expect(updatedVar.isDiscountEligible).toBe(false);
    expect(updatedVar.status).toBe("clearance");

    // Storefront immediately sees new price
    const catalog1 = await listCatalogProducts(db, { q: "SYNC-01" });
    expect(catalog1.items).toHaveLength(1);
    expect(catalog1.items[0].salePrice).toBe(2000);
    expect(catalog1.items[0].isDiscountEligible).toBe(false);

    // Quote submission immediately uses new price & ineligible flag (no discount at 10 * 2000 = 20,000)
    const quote1 = await createSubmittedQuote(db, {
      customerType: "company",
      contactName: "林先生",
      phone: "0912-123-456",
      email: "lin@example.com",
      shippingAddress: "彰化市測試路 10 號",
      items: [{ variantId: variant.id, quantity: 10 }],
    });
    expect(quote1.totals.subtotalEligible).toBe(0);
    expect(quote1.totals.subtotalIneligible).toBe(20_000);
    expect(quote1.totals.discountAmount).toBe(0);
    expect(quote1.totals.estimatedTotal).toBe(20_000);

    // 3. Clear salePrice to null => Unpriced Variant
    const unpricedVar = await updateAdminVariant(db, variant.id, {
      salePrice: null,
    });
    expect(unpricedVar.salePrice).toBeNull();

    const quote2 = await createSubmittedQuote(db, {
      customerType: "company",
      contactName: "林先生",
      phone: "0912-123-456",
      email: "lin@example.com",
      shippingAddress: "彰化市測試路 10 號",
      items: [{ variantId: variant.id, quantity: 2 }],
    });
    expect(quote2.totals.hasUnpricedItems).toBe(true);
    expect(quote2.totals.estimatedTotal).toBe(0);

    // 4. Deactivate product => hidden from storefront
    await updateAdminProduct(db, prod.id, { isActive: false });
    const catalogHidden = await listCatalogProducts(db, { q: "SYNC-01" });
    expect(catalogHidden.items).toHaveLength(0);

    // Re-activate => visible again
    await updateAdminProduct(db, prod.id, { isActive: true });
    const catalogRestored = await listCatalogProducts(db, { q: "SYNC-01" });
    expect(catalogRestored.items).toHaveLength(1);
  });

  it("validates invalid inputs, throws NotFound for missing IDs, and does not retroactively alter historical quote snapshots", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "snapshot-prod", name: "歷史快照測試商品", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "SNAP-01",
        salePrice: "1000.00",
        listPrice: "1200.00",
        isDiscountEligible: true,
        status: "active",
      })
      .returning();

    // Submit quote at original price 1000 * 3 = 3000
    const historicalQuote = await createSubmittedQuote(db, {
      customerType: "company",
      contactName: "蔡小姐",
      phone: "0912-999-888",
      email: "tsai@example.com",
      shippingAddress: "彰化市快照路 1 號",
      items: [{ variantId: variant.id, quantity: 3 }],
    });

    // Update variant price to 2500 and deactivate product
    await updateAdminVariant(db, variant.id, { salePrice: 2500, isDiscountEligible: false });
    await updateAdminProduct(db, prod.id, { isActive: false });

    // Historical quote snapshot MUST remain unchanged (unitPrice = 1000, totalAmount = 3000)
    const snapshot = await getQuoteByShareToken(db, historicalQuote.shareToken);
    expect(snapshot).not.toBeNull();
    expect(snapshot?.totalAmount).toBe(3000);
    expect(snapshot?.items[0].unitPrice).toBe(1000);
    expect(snapshot?.items[0].lineTotal).toBe(3000);
    expect(snapshot?.items[0].isDiscountEligibleSnapshot).toBe(true);

    // Invalid status enum & negative listPrice
    await expect(
      updateAdminVariant(db, variant.id, {
        // @ts-expect-error testing invalid enum at runtime
        status: "invalid_status",
      }),
    ).rejects.toThrow(AdminProductValidationError);

    await expect(updateAdminVariant(db, variant.id, { listPrice: -100 })).rejects.toThrow(
      AdminProductValidationError,
    );

    // Missing productId / variantId
    const missingId = "00000000-0000-0000-0000-000000000000";
    await expect(updateAdminProduct(db, missingId, { isActive: false })).rejects.toThrow(
      AdminProductNotFoundError,
    );
    await expect(updateAdminVariant(db, missingId, { salePrice: 500 })).rejects.toThrow(
      AdminProductNotFoundError,
    );
  });
});
