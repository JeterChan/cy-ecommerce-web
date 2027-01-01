import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import pg from "pg";
import { E2E_DATABASE_URL, E2E_FIXTURES, E2E_STAFF } from "./e2e-db";

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function getAdminConnectionInfo(targetUrl: string): { adminUrl: string; dbName: string } {
  const parsed = new URL(targetUrl);
  const dbName = parsed.pathname.replace(/^\/+/, "");
  if (!dbName || !/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error(`Invalid E2E database name: ${dbName}`);
  }
  parsed.pathname = "/postgres";
  return { adminUrl: parsed.toString(), dbName };
}

async function ensureDatabaseExists(targetUrl: string): Promise<void> {
  const { adminUrl, dbName } = getAdminConnectionInfo(targetUrl);
  const adminPool = new pg.Pool({ connectionString: adminUrl });
  try {
    const existing = await adminPool.query("SELECT 1 FROM pg_database WHERE datname = $1", [
      dbName,
    ]);
    if (existing.rowCount === 0) {
      await adminPool.query(`CREATE DATABASE "${dbName}"`);
    }
  } finally {
    await adminPool.end();
  }
}

export async function ensureSchemaApplied(pool: pg.Pool): Promise<void> {
  const check = await pool.query(
    "SELECT to_regclass('public.__drizzle_migrations') AS mig_tbl, to_regclass('public.products') AS products_tbl",
  );
  const hasMigrationsTable = Boolean(check.rows[0]?.mig_tbl);
  const hasProducts = Boolean(check.rows[0]?.products_tbl);

  if (!hasMigrationsTable && hasProducts) {
    throw new Error(
      "E2E database contains legacy schema (public.products) without public.__drizzle_migrations. Recreate the E2E database or apply the baseline documented in docs/CLOUD_STAGING_DEPLOY.md before running E2E tests.",
    );
  }

  execFileSync("npx", ["drizzle-kit", "migrate"], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL },
  });
}

async function seedE2eFixtures(pool: pg.Pool): Promise<void> {
  await pool.query(`
    TRUNCATE TABLE
      quote_items,
      quotes,
      catalog_items,
      product_media,
      product_tags,
      product_categories,
      product_variants,
      products,
      tags,
      categories,
      catalog_editions,
      staff_users
    RESTART IDENTITY CASCADE
  `);

  // 1. Staff account
  await pool.query(
    `INSERT INTO staff_users (email, name, password_hash, is_active)
     VALUES ($1, $2, $3, true)`,
    [E2E_STAFF.email, E2E_STAFF.name, hashPassword(E2E_STAFF.password)],
  );

  // 2. Catalog Editions
  const { rows: editionRows } = await pool.query<{ id: string; code: string }>(
    `INSERT INTO catalog_editions (code, title, published_at, is_active)
     VALUES
       ('2027_01', '春節 EDM', '2027-01-01', true),
       ('2026_09', '辦公展示、獎盃與清潔擴音 EDM', '2026-09-01', true)
     RETURNING id, code`,
  );
  const edSpringId = editionRows.find((r) => r.code === "2027_01")!.id;
  const edGeneralId = editionRows.find((r) => r.code === "2026_09")!.id;

  // 3. Categories (parent -> child tree)
  const { rows: rootCats } = await pool.query<{ id: string; slug: string }>(
    `INSERT INTO categories (name, slug, is_active)
     VALUES
       ('春節裝飾', 'spring-decor', true),
       ('辦公展示', 'office-display', true)
     RETURNING id, slug`,
  );
  const catSpringId = rootCats.find((r) => r.slug === "spring-decor")!.id;
  const catOfficeId = rootCats.find((r) => r.slug === "office-display")!.id;

  const { rows: childCats } = await pool.query<{ id: string }>(
    `INSERT INTO categories (parent_id, name, slug, is_active)
     VALUES ($1, 'DIY燈籠', 'diy-lantern', true)
     RETURNING id`,
    [catSpringId],
  );
  const catLanternId = childCats[0].id;

  // 4. Tags
  const { rows: tagRows } = await pool.query<{ id: string; slug: string }>(
    `INSERT INTO tags (name, slug, tag_group)
     VALUES
       ('售完為止', 'while-supplies-last', 'fulfillment'),
       ('台灣製造', 'made-in-taiwan', 'origin')
     RETURNING id, slug`,
  );
  const tagClearanceId = tagRows.find((r) => r.slug === "while-supplies-last")!.id;
  const tagTaiwanId = tagRows.find((r) => r.slug === "made-in-taiwan")!.id;

  // 5. Multi-variant + Oversize + MOQ product
  const mv = E2E_FIXTURES.multiVariantProduct;
  const { rows: mvProdRows } = await pool.query<{ id: string }>(
    `INSERT INTO products (slug, name, subtitle, default_category_id, is_active)
     VALUES ($1, $2, '雙規格展示・含超材尺寸與最低訂購量', $3, true)
     RETURNING id`,
    [mv.slug, mv.name, catLanternId],
  );
  const mvProdId = mvProdRows[0].id;

  const { rows: mvVarRows } = await pool.query<{ id: string; sku_code: string }>(
    `INSERT INTO product_variants
       (product_id, sku_code, variant_name, sale_price, list_price, unit, min_order_qty,
        length_cm, width_cm, height_cm, is_discount_eligible, status, specs_text)
     VALUES
       ($1, $2, '標準小號', $3, 650, '組', $4, 30, 30, 30, true, 'active', '30x30x30cm 標準款'),
       ($1, $5, '大型超材款', $6, 1500, '組', $7, 80, 50, 40, true, 'active', '80x50x40cm 大型超材')
     RETURNING id, sku_code`,
    [mvProdId, mv.smallSku, mv.smallPrice, mv.smallMoq, mv.largeSku, mv.largePrice, mv.largeMoq],
  );
  const mvSmallVarId = mvVarRows.find((v) => v.sku_code === mv.smallSku)!.id;
  const mvLargeVarId = mvVarRows.find((v) => v.sku_code === mv.largeSku)!.id;

  await pool.query(
    `INSERT INTO product_categories (product_id, category_id, is_primary) VALUES ($1, $2, true)`,
    [mvProdId, catLanternId],
  );
  await pool.query(`INSERT INTO product_tags (product_id, tag_id) VALUES ($1, $2), ($1, $3)`, [
    mvProdId,
    tagClearanceId,
    tagTaiwanId,
  ]);
  await pool.query(
    `INSERT INTO catalog_items (edition_id, variant_id, edition_product_code, source_file, page_number)
     VALUES ($1, $2, $3, '01.jpg', 1), ($1, $4, $5, '01.jpg', 1)`,
    [edSpringId, mvSmallVarId, mv.smallSku, mvLargeVarId, mv.largeSku],
  );

  // 6. Unpriced Variant product
  const unp = E2E_FIXTURES.unpricedProduct;
  const { rows: unpProdRows } = await pool.query<{ id: string }>(
    `INSERT INTO products (slug, name, default_category_id, is_active)
     VALUES ($1, $2, $3, true) RETURNING id`,
    [unp.slug, unp.name, catSpringId],
  );
  const unpProdId = unpProdRows[0].id;
  const { rows: unpVarRows } = await pool.query<{ id: string }>(
    `INSERT INTO product_variants
       (product_id, sku_code, variant_name, sale_price, unit, min_order_qty, status, specs_text)
     VALUES ($1, $2, '客製雷雕款', NULL, '座', 1, 'active', '需業主人工補價')
     RETURNING id`,
    [unpProdId, unp.sku],
  );
  await pool.query(
    `INSERT INTO product_categories (product_id, category_id, is_primary) VALUES ($1, $2, true)`,
    [unpProdId, catSpringId],
  );
  await pool.query(
    `INSERT INTO catalog_items (edition_id, variant_id, edition_product_code, source_file, page_number)
     VALUES ($1, $2, $3, '02.jpg', 2)`,
    [edSpringId, unpVarRows[0].id, unp.sku],
  );

  // 7. General Catalog Edition product
  const gen = E2E_FIXTURES.generalCatalogProduct;
  const { rows: genProdRows } = await pool.query<{ id: string }>(
    `INSERT INTO products (slug, name, default_category_id, is_active)
     VALUES ($1, $2, $3, true) RETURNING id`,
    [gen.slug, gen.name, catOfficeId],
  );
  const genProdId = genProdRows[0].id;
  const { rows: genVarRows } = await pool.query<{ id: string }>(
    `INSERT INTO product_variants
       (product_id, sku_code, variant_name, sale_price, unit, min_order_qty, status, specs_text)
     VALUES ($1, $2, 'A4 壓克力展示架', $3, '組', 1, 'active', '辦公展示立牌')
     RETURNING id`,
    [genProdId, gen.sku, gen.price],
  );
  await pool.query(
    `INSERT INTO product_categories (product_id, category_id, is_primary) VALUES ($1, $2, true)`,
    [genProdId, catOfficeId],
  );
  await pool.query(`INSERT INTO product_tags (product_id, tag_id) VALUES ($1, $2)`, [
    genProdId,
    tagTaiwanId,
  ]);
  await pool.query(
    `INSERT INTO catalog_items (edition_id, variant_id, edition_product_code, source_file, page_number)
     VALUES ($1, $2, $3, '01.jpg', 1)`,
    [edGeneralId, genVarRows[0].id, gen.sku],
  );

  // 8. Admin-managed product (for toggling active & price update E2E test)
  const adm = E2E_FIXTURES.adminManagedProduct;
  const { rows: admProdRows } = await pool.query<{ id: string }>(
    `INSERT INTO products (slug, name, default_category_id, is_active)
     VALUES ($1, $2, $3, true) RETURNING id`,
    [adm.slug, adm.name, catSpringId],
  );
  const admProdId = admProdRows[0].id;
  const { rows: admVarRows } = await pool.query<{ id: string }>(
    `INSERT INTO product_variants
       (product_id, sku_code, variant_name, sale_price, list_price, unit, min_order_qty, status, specs_text)
     VALUES ($1, $2, '標準禮盒', $3, 750, '盒', 1, 'active', '後台上下架與改價測試用')
     RETURNING id`,
    [admProdId, adm.sku, adm.initialPrice],
  );
  await pool.query(
    `INSERT INTO product_categories (product_id, category_id, is_primary) VALUES ($1, $2, true)`,
    [admProdId, catSpringId],
  );
  await pool.query(
    `INSERT INTO catalog_items (edition_id, variant_id, edition_product_code, source_file, page_number)
     VALUES ($1, $2, $3, '03.jpg', 3)`,
    [edSpringId, admVarRows[0].id, adm.sku],
  );

  // 9. Bulk filler products so page 1 (20) & page 2 (20) are both full
  for (let i = 1; i <= 38; i++) {
    const code = `E2E-BULK-${String(i).padStart(2, "0")}`;
    const { rows: pRows } = await pool.query<{ id: string }>(
      `INSERT INTO products (slug, name, default_category_id, is_active)
       VALUES ($1, $2, $3, true) RETURNING id`,
      [`e2e-bulk-${i}`, `E2E 節慶商品 ${i}`, catSpringId],
    );
    const { rows: vRows } = await pool.query<{ id: string }>(
      `INSERT INTO product_variants
         (product_id, sku_code, variant_name, sale_price, unit, min_order_qty, status, specs_text)
       VALUES ($1, $2, '標準款', $3, '個', 1, 'active', '一般展示規格')
       RETURNING id`,
      [pRows[0].id, code, 100 + i * 10],
    );
    await pool.query(
      `INSERT INTO product_categories (product_id, category_id, is_primary) VALUES ($1, $2, true)`,
      [pRows[0].id, catSpringId],
    );
    await pool.query(
      `INSERT INTO catalog_items (edition_id, variant_id, edition_product_code, source_file, page_number)
       VALUES ($1, $2, $3, '04.jpg', 4)`,
      [edSpringId, vRows[0].id, code],
    );
  }

  // 10. Pre-seeded expired & cancelled quotes for edge-case E2E tests
  const { rows: expiredQuoteRows } = await pool.query<{ id: string }>(
    `INSERT INTO quotes
       (quote_number, status, share_token, customer_type, company_name, contact_name,
        phone, email, shipping_address, subtotal_eligible, total_amount, valid_until, quoted_at)
     VALUES
       ('QT-20200101-EXP001', 'quoted', $1, 'company', '過期測試企業', '陳過期',
        '0911-000-001', 'expired@example.com', '彰化市過期路 1 號', 1000, 1000, '2020-01-01', NOW())
     RETURNING id`,
    [E2E_FIXTURES.expiredQuoteToken],
  );
  await pool.query(
    `INSERT INTO quote_items
       (quote_id, variant_id, sku_code_snapshot, product_name_snapshot, variant_name_snapshot,
        unit_snapshot, is_discount_eligible_snapshot, quantity, unit_price, addon_fee, sort_order)
     VALUES ($1, $2, $3, $4, '標準小號', '組', true, 2, 500, 0, 0)`,
    [expiredQuoteRows[0].id, mvSmallVarId, mv.smallSku, mv.name],
  );

  const { rows: cancelledQuoteRows } = await pool.query<{ id: string }>(
    `INSERT INTO quotes
       (quote_number, status, share_token, customer_type, company_name, contact_name,
        phone, email, shipping_address, subtotal_eligible, total_amount)
     VALUES
       ('QT-20200101-CAN002', 'cancelled', $1, 'company', '取消測試企業', '林取消',
        '0911-000-002', 'cancelled@example.com', '彰化市取消路 2 號', 500, 500)
     RETURNING id`,
    [E2E_FIXTURES.cancelledQuoteToken],
  );
  await pool.query(
    `INSERT INTO quote_items
       (quote_id, variant_id, sku_code_snapshot, product_name_snapshot, variant_name_snapshot,
        unit_snapshot, is_discount_eligible_snapshot, quantity, unit_price, addon_fee, sort_order)
     VALUES ($1, $2, $3, $4, '標準小號', '組', true, 1, 500, 0, 0)`,
    [cancelledQuoteRows[0].id, mvSmallVarId, mv.smallSku, mv.name],
  );
}

export default async function globalSetup(): Promise<void> {
  await ensureDatabaseExists(E2E_DATABASE_URL);
  const pool = new pg.Pool({ connectionString: E2E_DATABASE_URL });
  try {
    await ensureSchemaApplied(pool);
    await seedE2eFixtures(pool);
  } finally {
    await pool.end();
  }
}
