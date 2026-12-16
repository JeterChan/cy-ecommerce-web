import {
  boolean,
  date,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const skuStatusEnum = pgEnum("sku_status", [
  "active",
  "out_of_stock",
  "clearance",
  "discontinued",
]);

export const customerTypeEnum = pgEnum("customer_type", [
  "individual",
  "company",
  "government",
]);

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

export const mediaTypeEnum = pgEnum("media_type", [
  "image",
  "video",
  "spec_sheet",
]);

export const categories = pgTable("categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  parentId: uuid("parent_id"),
  name: varchar("name", { length: 100 }).notNull(),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  description: text("description").notNull().default(""),
  isDiscountEligibleDefault: boolean("is_discount_eligible_default")
    .notNull()
    .default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tags = pgTable("tags", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 60 }).notNull().unique(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  tagGroup: varchar("tag_group", { length: 40 }).notNull().default("general"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const products = pgTable("products", {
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
});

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
  (table) => [primaryKey({ columns: [table.productId, table.categoryId] })],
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
  (table) => [primaryKey({ columns: [table.productId, table.tagId] })],
);

export const productVariants = pgTable("product_variants", {
  id: uuid("id").defaultRandom().primaryKey(),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  skuCode: varchar("sku_code", { length: 80 }).notNull().unique(),
  variantName: varchar("variant_name", { length: 200 }).notNull().default(""),
  optionValues: jsonb("option_values")
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  listPrice: numeric("list_price", { precision: 12, scale: 2 }),
  salePrice: numeric("sale_price", { precision: 12, scale: 2 }),
  unit: varchar("unit", { length: 20 }).notNull().default("個"),
  isDiscountEligible: boolean("is_discount_eligible").notNull().default(true),
  lengthCm: numeric("length_cm", { precision: 8, scale: 2 }),
  widthCm: numeric("width_cm", { precision: 8, scale: 2 }),
  heightCm: numeric("height_cm", { precision: 8, scale: 2 }),
  isOversizeShipping: boolean("is_oversize_shipping"),
  specsJson: jsonb("specs_json")
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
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
});

export const productMedia = pgTable("product_media", {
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
});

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

export const catalogItems = pgTable("catalog_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  editionId: uuid("edition_id")
    .notNull()
    .references(() => catalogEditions.id, { onDelete: "cascade" }),
  variantId: uuid("variant_id")
    .notNull()
    .references(() => productVariants.id, { onDelete: "cascade" }),
  editionProductCode: varchar("edition_product_code", { length: 80 })
    .notNull()
    .default(""),
  sourceFile: varchar("source_file", { length: 120 }).notNull(),
  pageNumber: integer("page_number"),
  editionCategory: varchar("edition_category", { length: 150 }).notNull().default(""),
  editionPriceText: text("edition_price_text").notNull().default(""),
  bbox1000: smallint("bbox_1000").array(),
  sourceImagePath: text("source_image_path").notNull().default(""),
  rawPayload: jsonb("raw_payload")
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const customers = pgTable("customers", {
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
});

export const staffUsers = pgTable("staff_users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: varchar("email", { length: 160 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: varchar("name", { length: 100 }).notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const quotes = pgTable("quotes", {
  id: uuid("id").defaultRandom().primaryKey(),
  quoteNumber: varchar("quote_number", { length: 40 }).notNull().unique(),
  status: quoteStatusEnum("status").notNull().default("draft"),
  shareToken: varchar("share_token", { length: 64 }).notNull().unique(),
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
  discountRate: numeric("discount_rate", { precision: 5, scale: 4 })
    .notNull()
    .default("1.0000"),
  discountAmount: numeric("discount_amount", { precision: 12, scale: 2 })
    .notNull()
    .default("0"),
  shippingFee: numeric("shipping_fee", { precision: 12, scale: 2 })
    .notNull()
    .default("0"),
  extraFee: numeric("extra_fee", { precision: 12, scale: 2 }).notNull().default("0"),
  totalAmount: numeric("total_amount", { precision: 12, scale: 2 })
    .notNull()
    .default("0"),
  buyerNotes: text("buyer_notes").notNull().default(""),
  internalNotes: text("internal_notes").notNull().default(""),
  validUntil: date("valid_until"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  quotedAt: timestamp("quoted_at", { withTimezone: true }),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const quoteItems = pgTable("quote_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  quoteId: uuid("quote_id")
    .notNull()
    .references(() => quotes.id, { onDelete: "cascade" }),
  variantId: uuid("variant_id").references(() => productVariants.id, {
    onDelete: "set null",
  }),
  skuCodeSnapshot: varchar("sku_code_snapshot", { length: 80 }).notNull(),
  productNameSnapshot: varchar("product_name_snapshot", { length: 200 }).notNull(),
  variantNameSnapshot: varchar("variant_name_snapshot", { length: 200 })
    .notNull()
    .default(""),
  unitSnapshot: varchar("unit_snapshot", { length: 20 }).notNull().default("個"),
  isDiscountEligibleSnapshot: boolean("is_discount_eligible_snapshot")
    .notNull()
    .default(true),
  quantity: integer("quantity").notNull(),
  unitPrice: numeric("unit_price", { precision: 12, scale: 2 }),
  addonFee: numeric("addon_fee", { precision: 12, scale: 2 }).notNull().default("0"),
  lineTotal: numeric("line_total", { precision: 12, scale: 2 }),
  customRequest: text("custom_request").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
