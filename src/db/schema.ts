import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const skuStatusEnum = pgEnum("sku_status", [
  "active",
  "out_of_stock",
  "clearance",
  "discontinued",
]);

export const customerTypeEnum = pgEnum("customer_type", ["individual", "company", "government"]);

export const quoteStatusEnum = pgEnum("quote_status", [
  "draft",
  "submitted",
  "quoted",
  "accepted",
  "expired",
  "cancelled",
]);

export const paymentMethodEnum = pgEnum("payment_method", [
  "cod",
  "postal_giro",
  "bank_transfer",
  "check",
]);

export const mediaTypeEnum = pgEnum("media_type", ["image", "video", "spec_sheet"]);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    parentId: uuid("parent_id").references((): AnyPgColumn => categories.id, {
      onDelete: "set null",
    }),
    name: varchar("name", { length: 100 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull().unique(),
    description: text("description").notNull().default(""),
    isDiscountEligibleDefault: boolean("is_discount_eligible_default").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_categories_parent").on(table.parentId, table.sortOrder)],
);

export const tags = pgTable("tags", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 60 }).notNull().unique(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  tagGroup: varchar("tag_group", { length: 40 }).notNull().default("general"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const products = pgTable(
  "products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 160 }).notNull().unique(),
    name: varchar("name", { length: 200 }).notNull(),
    subtitle: varchar("subtitle", { length: 255 }).notNull().default(""),
    description: text("description").notNull().default(""),
    defaultCategoryId: uuid("default_category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_products_active").on(table.isActive),
    index("idx_products_name_trgm").using("gin", table.name.op("gin_trgm_ops")),
  ],
);

export const productCategories = pgTable(
  "product_categories",
  {
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    isPrimary: boolean("is_primary").notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.productId, table.categoryId] }),
    index("idx_product_categories_cat").on(table.categoryId),
  ],
);

export const productTags = pgTable(
  "product_tags",
  {
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.productId, table.tagId] }),
    index("idx_product_tags_tag").on(table.tagId),
  ],
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    skuCode: varchar("sku_code", { length: 80 }).notNull().unique(),
    variantName: varchar("variant_name", { length: 200 }).notNull().default(""),
    optionValues: jsonb("option_values").$type<Record<string, unknown>>().notNull().default({}),
    listPrice: numeric("list_price", { precision: 12, scale: 2 }),
    salePrice: numeric("sale_price", { precision: 12, scale: 2 }),
    unit: varchar("unit", { length: 20 }).notNull().default("個"),
    isDiscountEligible: boolean("is_discount_eligible").notNull().default(true),
    lengthCm: numeric("length_cm", { precision: 8, scale: 2 }),
    widthCm: numeric("width_cm", { precision: 8, scale: 2 }),
    heightCm: numeric("height_cm", { precision: 8, scale: 2 }),
    isOversizeShipping: boolean("is_oversize_shipping").generatedAlwaysAs(
      sql`(COALESCE("length_cm", 0) + COALESCE("width_cm", 0) + COALESCE("height_cm", 0)) > 150`,
    ),
    specsJson: jsonb("specs_json").$type<Record<string, unknown>>().notNull().default({}),
    specsText: text("specs_text").notNull().default(""),
    status: skuStatusEnum("status").notNull().default("active"),
    stockQty: integer("stock_qty"),
    minOrderQty: integer("min_order_qty").notNull().default(1),
    isRandomStyle: boolean("is_random_style").notNull().default(false),
    isMadeToOrder: boolean("is_made_to_order").notNull().default(false),
    notes: text("notes").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_variants_product").on(table.productId, table.sortOrder),
    index("idx_variants_status").on(table.status),
    index("idx_variants_sku_trgm").using("gin", table.skuCode.op("gin_trgm_ops")),
    index("idx_variants_specs_gin").using("gin", table.specsJson),
    index("idx_variants_options_gin").using("gin", table.optionValues),
    check("chk_variants_list_price", sql`${table.listPrice} IS NULL OR ${table.listPrice} >= 0`),
    check("chk_variants_sale_price", sql`${table.salePrice} IS NULL OR ${table.salePrice} >= 0`),
    check("chk_variants_length_cm", sql`${table.lengthCm} IS NULL OR ${table.lengthCm} >= 0`),
    check("chk_variants_width_cm", sql`${table.widthCm} IS NULL OR ${table.widthCm} >= 0`),
    check("chk_variants_height_cm", sql`${table.heightCm} IS NULL OR ${table.heightCm} >= 0`),
    check("chk_variants_stock_qty", sql`${table.stockQty} IS NULL OR ${table.stockQty} >= 0`),
    check("chk_variants_min_order_qty", sql`${table.minOrderQty} >= 1`),
  ],
);

export const productMedia = pgTable(
  "product_media",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id").references(() => productVariants.id, {
      onDelete: "cascade",
    }),
    mediaType: mediaTypeEnum("media_type").notNull().default("image"),
    url: text("url").notNull(),
    localPath: text("local_path").notNull().default(""),
    altText: text("alt_text").notNull().default(""),
    widthPx: integer("width_px"),
    heightPx: integer("height_px"),
    isPrimary: boolean("is_primary").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_media_product").on(table.productId, table.sortOrder),
    index("idx_media_variant")
      .on(table.variantId, table.sortOrder)
      .where(sql`${table.variantId} IS NOT NULL`),
    uniqueIndex("uq_media_product_primary")
      .on(table.productId)
      .where(sql`${table.variantId} IS NULL AND ${table.isPrimary} = TRUE`),
    check("chk_media_width_px", sql`${table.widthPx} IS NULL OR ${table.widthPx} > 0`),
    check("chk_media_height_px", sql`${table.heightPx} IS NULL OR ${table.heightPx} > 0`),
  ],
);

export const catalogEditions = pgTable("catalog_editions", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: varchar("code", { length: 50 }).notNull().unique(),
  title: varchar("title", { length: 150 }).notNull(),
  publishedAt: date("published_at"),
  sourceFolder: text("source_folder").notNull().default(""),
  discountPolicyNote: text("discount_policy_note").notNull().default(""),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const catalogItems = pgTable(
  "catalog_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    editionId: uuid("edition_id")
      .notNull()
      .references(() => catalogEditions.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    editionProductCode: varchar("edition_product_code", { length: 80 }).notNull().default(""),
    sourceFile: varchar("source_file", { length: 120 }).notNull(),
    pageNumber: integer("page_number"),
    editionCategory: varchar("edition_category", { length: 150 }).notNull().default(""),
    editionPriceText: text("edition_price_text").notNull().default(""),
    bbox1000: smallint("bbox_1000").array(),
    sourceImagePath: text("source_image_path").notNull().default(""),
    rawPayload: jsonb("raw_payload").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_catalog_items_edition_page").on(table.editionId, table.pageNumber),
    index("idx_catalog_items_variant").on(table.variantId),
    index("idx_catalog_items_code").on(table.editionId, table.editionProductCode),
    check(
      "chk_catalog_items_bbox_1000",
      sql`${table.bbox1000} IS NULL OR (array_length(${table.bbox1000}, 1) = 4 AND ${table.bbox1000}[1] >= 0 AND ${table.bbox1000}[1] < ${table.bbox1000}[3] AND ${table.bbox1000}[3] <= 1000 AND ${table.bbox1000}[2] >= 0 AND ${table.bbox1000}[2] < ${table.bbox1000}[4] AND ${table.bbox1000}[4] <= 1000)`,
    ),
  ],
);

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    customerType: customerTypeEnum("customer_type").notNull().default("company"),
    companyName: varchar("company_name", { length: 200 }).notNull().default(""),
    contactName: varchar("contact_name", { length: 100 }).notNull(),
    taxId: varchar("tax_id", { length: 20 }).notNull().default(""),
    invoiceTitle: varchar("invoice_title", { length: 200 }).notNull().default(""),
    phone: varchar("phone", { length: 40 }).notNull().default(""),
    landlinePhone: varchar("landline_phone", { length: 40 }).notNull().default(""),
    fax: varchar("fax", { length: 40 }).notNull().default(""),
    email: varchar("email", { length: 160 }).notNull().default(""),
    lineId: varchar("line_id", { length: 80 }).notNull().default(""),
    shippingAddress: text("shipping_address").notNull().default(""),
    defaultPaymentMethod: paymentMethodEnum("default_payment_method"),
    notes: text("notes").notNull().default(""),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_customers_tax_id")
      .on(table.taxId)
      .where(sql`${table.taxId} <> ''`),
    index("idx_customers_email")
      .on(table.email)
      .where(sql`${table.email} <> ''`),
    index("idx_customers_type").on(table.customerType),
  ],
);

export const staffUsers = pgTable("staff_users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: varchar("email", { length: 160 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: varchar("name", { length: 100 }).notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const quotes = pgTable(
  "quotes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    quoteNumber: varchar("quote_number", { length: 40 }).notNull().unique(),
    status: quoteStatusEnum("status").notNull().default("draft"),
    shareToken: varchar("share_token", { length: 64 })
      .notNull()
      .unique()
      .default(sql`encode(gen_random_bytes(24), 'hex')`),
    customerId: uuid("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    customerType: customerTypeEnum("customer_type").notNull().default("company"),
    companyName: varchar("company_name", { length: 200 }).notNull().default(""),
    contactName: varchar("contact_name", { length: 100 }).notNull(),
    taxId: varchar("tax_id", { length: 20 }).notNull().default(""),
    invoiceTitle: varchar("invoice_title", { length: 200 }).notNull().default(""),
    phone: varchar("phone", { length: 40 }).notNull().default(""),
    landlinePhone: varchar("landline_phone", { length: 40 }).notNull().default(""),
    fax: varchar("fax", { length: 40 }).notNull().default(""),
    email: varchar("email", { length: 160 }).notNull().default(""),
    lineId: varchar("line_id", { length: 80 }).notNull().default(""),
    shippingAddress: text("shipping_address").notNull().default(""),
    paymentMethod: paymentMethodEnum("payment_method"),
    subtotalEligible: numeric("subtotal_eligible", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    subtotalIneligible: numeric("subtotal_ineligible", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    discountRate: numeric("discount_rate", { precision: 5, scale: 4 }).notNull().default("1.0000"),
    discountRateOverride: numeric("discount_rate_override", { precision: 5, scale: 4 }),
    discountAmount: numeric("discount_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    shippingFee: numeric("shipping_fee", { precision: 12, scale: 2 }).notNull().default("0"),
    extraFee: numeric("extra_fee", { precision: 12, scale: 2 }).notNull().default("0"),
    totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    buyerNotes: text("buyer_notes").notNull().default(""),
    internalNotes: text("internal_notes").notNull().default(""),
    validUntil: date("valid_until"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    quotedAt: timestamp("quoted_at", { withTimezone: true }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_quotes_status_created").on(table.status, table.createdAt.desc()),
    index("idx_quotes_customer")
      .on(table.customerId)
      .where(sql`${table.customerId} IS NOT NULL`),
    index("idx_quotes_valid_until")
      .on(table.validUntil)
      .where(sql`${table.status} = 'quoted'`),
    check("chk_quotes_subtotal_eligible", sql`${table.subtotalEligible} >= 0`),
    check("chk_quotes_subtotal_ineligible", sql`${table.subtotalIneligible} >= 0`),
    check(
      "chk_quotes_discount_rate",
      sql`${table.discountRate} > 0 AND ${table.discountRate} <= 1`,
    ),
    check(
      "chk_quotes_discount_rate_override",
      sql`${table.discountRateOverride} IS NULL OR (${table.discountRateOverride} > 0 AND ${table.discountRateOverride} <= 1)`,
    ),
    check("chk_quotes_discount_amount", sql`${table.discountAmount} >= 0`),
    check("chk_quotes_shipping_fee", sql`${table.shippingFee} >= 0`),
    check("chk_quotes_extra_fee", sql`${table.extraFee} >= 0`),
    check("chk_quotes_total_amount", sql`${table.totalAmount} >= 0`),
  ],
);

export const quoteItems = pgTable(
  "quote_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    quoteId: uuid("quote_id")
      .notNull()
      .references(() => quotes.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id").references(() => productVariants.id, {
      onDelete: "set null",
    }),
    skuCodeSnapshot: varchar("sku_code_snapshot", { length: 80 }).notNull(),
    productNameSnapshot: varchar("product_name_snapshot", { length: 200 }).notNull(),
    variantNameSnapshot: varchar("variant_name_snapshot", { length: 200 }).notNull().default(""),
    unitSnapshot: varchar("unit_snapshot", { length: 20 }).notNull().default("個"),
    isDiscountEligibleSnapshot: boolean("is_discount_eligible_snapshot").notNull().default(true),
    quantity: integer("quantity").notNull(),
    unitPrice: numeric("unit_price", { precision: 12, scale: 2 }),
    addonFee: numeric("addon_fee", { precision: 12, scale: 2 }).notNull().default("0"),
    lineTotal: numeric("line_total", { precision: 12, scale: 2 }).generatedAlwaysAs(
      sql`CASE WHEN "unit_price" IS NULL THEN NULL ELSE ("unit_price" * "quantity") + "addon_fee" END`,
    ),
    customRequest: text("custom_request").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_quote_items_quote").on(table.quoteId, table.sortOrder),
    index("idx_quote_items_variant")
      .on(table.variantId)
      .where(sql`${table.variantId} IS NOT NULL`),
    check("chk_quote_items_quantity", sql`${table.quantity} >= 1`),
    check("chk_quote_items_unit_price", sql`${table.unitPrice} IS NULL OR ${table.unitPrice} >= 0`),
    check("chk_quote_items_addon_fee", sql`${table.addonFee} >= 0`),
  ],
);

export const apiRateLimits = pgTable(
  "api_rate_limits",
  {
    key: varchar("key", { length: 200 }).primaryKey(),
    hitCount: integer("hit_count").notNull(),
    resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("idx_api_rate_limits_reset_at").on(table.resetAt)],
);
