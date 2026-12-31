CREATE EXTENSION IF NOT EXISTS pgcrypto;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TYPE "public"."customer_type" AS ENUM('individual', 'company', 'government');--> statement-breakpoint
CREATE TYPE "public"."media_type" AS ENUM('image', 'video', 'spec_sheet');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('cod', 'postal_giro', 'bank_transfer', 'check');--> statement-breakpoint
CREATE TYPE "public"."quote_status" AS ENUM('draft', 'submitted', 'quoted', 'accepted', 'expired', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."sku_status" AS ENUM('active', 'out_of_stock', 'clearance', 'discontinued');--> statement-breakpoint
CREATE TABLE "catalog_editions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(50) NOT NULL,
	"title" varchar(150) NOT NULL,
	"published_at" date,
	"source_folder" text DEFAULT '' NOT NULL,
	"discount_policy_note" text DEFAULT '' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_editions_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "catalog_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"edition_product_code" varchar(80) DEFAULT '' NOT NULL,
	"source_file" varchar(120) NOT NULL,
	"page_number" integer,
	"edition_category" varchar(150) DEFAULT '' NOT NULL,
	"edition_price_text" text DEFAULT '' NOT NULL,
	"bbox_1000" smallint[],
	"source_image_path" text DEFAULT '' NOT NULL,
	"raw_payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_catalog_items_bbox_1000" CHECK ("catalog_items"."bbox_1000" IS NULL OR (array_length("catalog_items"."bbox_1000", 1) = 4 AND "catalog_items"."bbox_1000"[1] >= 0 AND "catalog_items"."bbox_1000"[1] < "catalog_items"."bbox_1000"[3] AND "catalog_items"."bbox_1000"[3] <= 1000 AND "catalog_items"."bbox_1000"[2] >= 0 AND "catalog_items"."bbox_1000"[2] < "catalog_items"."bbox_1000"[4] AND "catalog_items"."bbox_1000"[4] <= 1000))
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parent_id" uuid,
	"name" varchar(100) NOT NULL,
	"slug" varchar(120) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"is_discount_eligible_default" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_type" "customer_type" DEFAULT 'company' NOT NULL,
	"company_name" varchar(200) DEFAULT '' NOT NULL,
	"contact_name" varchar(100) NOT NULL,
	"tax_id" varchar(20) DEFAULT '' NOT NULL,
	"invoice_title" varchar(200) DEFAULT '' NOT NULL,
	"phone" varchar(40) DEFAULT '' NOT NULL,
	"landline_phone" varchar(40) DEFAULT '' NOT NULL,
	"fax" varchar(40) DEFAULT '' NOT NULL,
	"email" varchar(160) DEFAULT '' NOT NULL,
	"line_id" varchar(80) DEFAULT '' NOT NULL,
	"shipping_address" text DEFAULT '' NOT NULL,
	"default_payment_method" "payment_method",
	"notes" text DEFAULT '' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_categories" (
	"product_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	CONSTRAINT "product_categories_product_id_category_id_pk" PRIMARY KEY("product_id","category_id")
);
--> statement-breakpoint
CREATE TABLE "product_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid,
	"media_type" "media_type" DEFAULT 'image' NOT NULL,
	"url" text NOT NULL,
	"local_path" text DEFAULT '' NOT NULL,
	"alt_text" text DEFAULT '' NOT NULL,
	"width_px" integer,
	"height_px" integer,
	"is_primary" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_media_width_px" CHECK ("product_media"."width_px" IS NULL OR "product_media"."width_px" > 0),
	CONSTRAINT "chk_media_height_px" CHECK ("product_media"."height_px" IS NULL OR "product_media"."height_px" > 0)
);
--> statement-breakpoint
CREATE TABLE "product_tags" (
	"product_id" uuid NOT NULL,
	"tag_id" uuid NOT NULL,
	CONSTRAINT "product_tags_product_id_tag_id_pk" PRIMARY KEY("product_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "product_variants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"sku_code" varchar(80) NOT NULL,
	"variant_name" varchar(200) DEFAULT '' NOT NULL,
	"option_values" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"list_price" numeric(12, 2),
	"sale_price" numeric(12, 2),
	"unit" varchar(20) DEFAULT '個' NOT NULL,
	"is_discount_eligible" boolean DEFAULT true NOT NULL,
	"length_cm" numeric(8, 2),
	"width_cm" numeric(8, 2),
	"height_cm" numeric(8, 2),
	"is_oversize_shipping" boolean GENERATED ALWAYS AS ((COALESCE("length_cm", 0) + COALESCE("width_cm", 0) + COALESCE("height_cm", 0)) > 150) STORED,
	"specs_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"specs_text" text DEFAULT '' NOT NULL,
	"status" "sku_status" DEFAULT 'active' NOT NULL,
	"stock_qty" integer,
	"min_order_qty" integer DEFAULT 1 NOT NULL,
	"is_random_style" boolean DEFAULT false NOT NULL,
	"is_made_to_order" boolean DEFAULT false NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_variants_sku_code_unique" UNIQUE("sku_code"),
	CONSTRAINT "chk_variants_list_price" CHECK ("product_variants"."list_price" IS NULL OR "product_variants"."list_price" >= 0),
	CONSTRAINT "chk_variants_sale_price" CHECK ("product_variants"."sale_price" IS NULL OR "product_variants"."sale_price" >= 0),
	CONSTRAINT "chk_variants_length_cm" CHECK ("product_variants"."length_cm" IS NULL OR "product_variants"."length_cm" >= 0),
	CONSTRAINT "chk_variants_width_cm" CHECK ("product_variants"."width_cm" IS NULL OR "product_variants"."width_cm" >= 0),
	CONSTRAINT "chk_variants_height_cm" CHECK ("product_variants"."height_cm" IS NULL OR "product_variants"."height_cm" >= 0),
	CONSTRAINT "chk_variants_stock_qty" CHECK ("product_variants"."stock_qty" IS NULL OR "product_variants"."stock_qty" >= 0),
	CONSTRAINT "chk_variants_min_order_qty" CHECK ("product_variants"."min_order_qty" >= 1)
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(160) NOT NULL,
	"name" varchar(200) NOT NULL,
	"subtitle" varchar(255) DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"default_category_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "quote_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quote_id" uuid NOT NULL,
	"variant_id" uuid,
	"sku_code_snapshot" varchar(80) NOT NULL,
	"product_name_snapshot" varchar(200) NOT NULL,
	"variant_name_snapshot" varchar(200) DEFAULT '' NOT NULL,
	"unit_snapshot" varchar(20) DEFAULT '個' NOT NULL,
	"is_discount_eligible_snapshot" boolean DEFAULT true NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price" numeric(12, 2),
	"addon_fee" numeric(12, 2) DEFAULT '0' NOT NULL,
	"line_total" numeric(12, 2) GENERATED ALWAYS AS (CASE WHEN "unit_price" IS NULL THEN NULL ELSE ("unit_price" * "quantity") + "addon_fee" END) STORED,
	"custom_request" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_quote_items_quantity" CHECK ("quote_items"."quantity" >= 1),
	CONSTRAINT "chk_quote_items_unit_price" CHECK ("quote_items"."unit_price" IS NULL OR "quote_items"."unit_price" >= 0),
	CONSTRAINT "chk_quote_items_addon_fee" CHECK ("quote_items"."addon_fee" >= 0)
);
--> statement-breakpoint
CREATE TABLE "quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quote_number" varchar(40) NOT NULL,
	"status" "quote_status" DEFAULT 'draft' NOT NULL,
	"share_token" varchar(64) DEFAULT encode(gen_random_bytes(24), 'hex') NOT NULL,
	"customer_id" uuid,
	"customer_type" "customer_type" DEFAULT 'company' NOT NULL,
	"company_name" varchar(200) DEFAULT '' NOT NULL,
	"contact_name" varchar(100) NOT NULL,
	"tax_id" varchar(20) DEFAULT '' NOT NULL,
	"invoice_title" varchar(200) DEFAULT '' NOT NULL,
	"phone" varchar(40) DEFAULT '' NOT NULL,
	"landline_phone" varchar(40) DEFAULT '' NOT NULL,
	"fax" varchar(40) DEFAULT '' NOT NULL,
	"email" varchar(160) DEFAULT '' NOT NULL,
	"line_id" varchar(80) DEFAULT '' NOT NULL,
	"shipping_address" text DEFAULT '' NOT NULL,
	"payment_method" "payment_method",
	"subtotal_eligible" numeric(12, 2) DEFAULT '0' NOT NULL,
	"subtotal_ineligible" numeric(12, 2) DEFAULT '0' NOT NULL,
	"discount_rate" numeric(5, 4) DEFAULT '1.0000' NOT NULL,
	"discount_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"shipping_fee" numeric(12, 2) DEFAULT '0' NOT NULL,
	"extra_fee" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"buyer_notes" text DEFAULT '' NOT NULL,
	"internal_notes" text DEFAULT '' NOT NULL,
	"valid_until" date,
	"submitted_at" timestamp with time zone,
	"quoted_at" timestamp with time zone,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quotes_quote_number_unique" UNIQUE("quote_number"),
	CONSTRAINT "quotes_share_token_unique" UNIQUE("share_token"),
	CONSTRAINT "chk_quotes_subtotal_eligible" CHECK ("quotes"."subtotal_eligible" >= 0),
	CONSTRAINT "chk_quotes_subtotal_ineligible" CHECK ("quotes"."subtotal_ineligible" >= 0),
	CONSTRAINT "chk_quotes_discount_rate" CHECK ("quotes"."discount_rate" > 0 AND "quotes"."discount_rate" <= 1),
	CONSTRAINT "chk_quotes_discount_amount" CHECK ("quotes"."discount_amount" >= 0),
	CONSTRAINT "chk_quotes_shipping_fee" CHECK ("quotes"."shipping_fee" >= 0),
	CONSTRAINT "chk_quotes_extra_fee" CHECK ("quotes"."extra_fee" >= 0),
	CONSTRAINT "chk_quotes_total_amount" CHECK ("quotes"."total_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "staff_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(160) NOT NULL,
	"password_hash" text NOT NULL,
	"name" varchar(100) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(60) NOT NULL,
	"slug" varchar(80) NOT NULL,
	"tag_group" varchar(40) DEFAULT 'general' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tags_name_unique" UNIQUE("name"),
	CONSTRAINT "tags_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "catalog_items" ADD CONSTRAINT "catalog_items_edition_id_catalog_editions_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."catalog_editions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_items" ADD CONSTRAINT "catalog_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_parent_id_categories_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_media" ADD CONSTRAINT "product_media_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_media" ADD CONSTRAINT "product_media_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_tags" ADD CONSTRAINT "product_tags_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_tags" ADD CONSTRAINT "product_tags_tag_id_tags_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_default_category_id_categories_id_fk" FOREIGN KEY ("default_category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_catalog_items_edition_page" ON "catalog_items" USING btree ("edition_id","page_number");--> statement-breakpoint
CREATE INDEX "idx_catalog_items_variant" ON "catalog_items" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "idx_catalog_items_code" ON "catalog_items" USING btree ("edition_id","edition_product_code");--> statement-breakpoint
CREATE INDEX "idx_categories_parent" ON "categories" USING btree ("parent_id","sort_order");--> statement-breakpoint
CREATE INDEX "idx_customers_tax_id" ON "customers" USING btree ("tax_id") WHERE "customers"."tax_id" <> '';--> statement-breakpoint
CREATE INDEX "idx_customers_email" ON "customers" USING btree ("email") WHERE "customers"."email" <> '';--> statement-breakpoint
CREATE INDEX "idx_customers_type" ON "customers" USING btree ("customer_type");--> statement-breakpoint
CREATE INDEX "idx_product_categories_cat" ON "product_categories" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "idx_media_product" ON "product_media" USING btree ("product_id","sort_order");--> statement-breakpoint
CREATE INDEX "idx_media_variant" ON "product_media" USING btree ("variant_id","sort_order") WHERE "product_media"."variant_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_media_product_primary" ON "product_media" USING btree ("product_id") WHERE "product_media"."variant_id" IS NULL AND "product_media"."is_primary" = TRUE;--> statement-breakpoint
CREATE INDEX "idx_product_tags_tag" ON "product_tags" USING btree ("tag_id");--> statement-breakpoint
CREATE INDEX "idx_variants_product" ON "product_variants" USING btree ("product_id","sort_order");--> statement-breakpoint
CREATE INDEX "idx_variants_status" ON "product_variants" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_variants_sku_trgm" ON "product_variants" USING gin ("sku_code" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "idx_variants_specs_gin" ON "product_variants" USING gin ("specs_json");--> statement-breakpoint
CREATE INDEX "idx_variants_options_gin" ON "product_variants" USING gin ("option_values");--> statement-breakpoint
CREATE INDEX "idx_products_active" ON "products" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_products_name_trgm" ON "products" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "idx_quote_items_quote" ON "quote_items" USING btree ("quote_id","sort_order");--> statement-breakpoint
CREATE INDEX "idx_quote_items_variant" ON "quote_items" USING btree ("variant_id") WHERE "quote_items"."variant_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_quotes_status_created" ON "quotes" USING btree ("status","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_quotes_customer" ON "quotes" USING btree ("customer_id") WHERE "quotes"."customer_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_quotes_valid_until" ON "quotes" USING btree ("valid_until") WHERE "quotes"."status" = 'quoted';--> statement-breakpoint
CREATE TRIGGER "trg_categories_updated_at" BEFORE UPDATE ON "categories" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "trg_products_updated_at" BEFORE UPDATE ON "products" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "trg_product_variants_updated_at" BEFORE UPDATE ON "product_variants" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "trg_customers_updated_at" BEFORE UPDATE ON "customers" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "trg_quotes_updated_at" BEFORE UPDATE ON "quotes" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "trg_staff_users_updated_at" BEFORE UPDATE ON "staff_users" FOR EACH ROW EXECUTE FUNCTION set_updated_at();