-- ============================================================================
-- 駿英企業社 B2B 電商平台與詢價/報價系統 PostgreSQL Schema
-- 適用版本：PostgreSQL 15+
-- 設計依據：2026_春節 / 2025_聖誕節 / 駿英-202609 三份 EDM 實務資料（共 2,730 筆）
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ----------------------------------------------------------------------------
-- 1. ENUM 定義
-- ----------------------------------------------------------------------------

CREATE TYPE sku_status AS ENUM (
    'active',         -- 正常販售 / 可詢價
    'out_of_stock',   -- 暫時缺貨
    'clearance',      -- 出清 / 售完為止
    'discontinued'    -- 已停售 / 下架
);

CREATE TYPE customer_type AS ENUM (
    'individual',     -- 個人
    'company',        -- 私人機構 / 企業
    'government'      -- 公家機關 / 學校
);

CREATE TYPE quote_status AS ENUM (
    'draft',          -- 詢價草稿（買家尚未送出）
    'submitted',      -- 已送出詢價（待業務報價）
    'quoted',         -- 業務已正式報價（待買家確認）
    'accepted',       -- 買家已確認報價
    'expired',        -- 報價已過期
    'cancelled'       -- 已取消
);

CREATE TYPE payment_method AS ENUM (
    'cod',            -- 貨到付款（個人/私人機構常用）
    'postal_giro',    -- 貨到再劃撥（公家機關常用）
    'bank_transfer',  -- 電匯
    'check'           -- 支票
);

CREATE TYPE media_type AS ENUM (
    'image',
    'video',
    'spec_sheet'
);

-- ----------------------------------------------------------------------------
-- 2. 共用 updated_at 自動更新觸發函式
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 3. 分類與標籤（樹狀分類 + 多對多 + 獨立標籤）
-- ----------------------------------------------------------------------------

CREATE TABLE categories (
    id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_id                    UUID REFERENCES categories(id) ON DELETE SET NULL,
    name                         VARCHAR(100) NOT NULL,
    slug                         VARCHAR(120) NOT NULL UNIQUE,
    description                  TEXT NOT NULL DEFAULT '',
    is_discount_eligible_default BOOLEAN NOT NULL DEFAULT TRUE, -- 電子產品/擴音機/垃圾子車等可預設為 FALSE
    sort_order                   INTEGER NOT NULL DEFAULT 0,
    is_active                    BOOLEAN NOT NULL DEFAULT TRUE,
    created_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_categories_parent ON categories(parent_id, sort_order);

CREATE TRIGGER trg_categories_updated_at
BEFORE UPDATE ON categories
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE tags (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(60) NOT NULL UNIQUE, -- 如：售完為止、隨機出貨、台灣製造、新品上市、春節、聖誕節
    slug        VARCHAR(80) NOT NULL UNIQUE,
    tag_group   VARCHAR(40) NOT NULL DEFAULT 'general', -- festival / fulfillment / origin / promo / general
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. 商品主檔 (SPU) 與 規格變體 (SKU)
-- ----------------------------------------------------------------------------

CREATE TABLE products (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug                VARCHAR(160) NOT NULL UNIQUE,
    name                VARCHAR(200) NOT NULL,
    subtitle            VARCHAR(255) NOT NULL DEFAULT '',
    description         TEXT NOT NULL DEFAULT '',
    default_category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_products_active ON products(is_active);
CREATE INDEX idx_products_name_trgm ON products USING GIN (name gin_trgm_ops);

CREATE TRIGGER trg_products_updated_at
BEFORE UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE product_categories (
    product_id  UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    is_primary  BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (product_id, category_id)
);

CREATE INDEX idx_product_categories_cat ON product_categories(category_id);

CREATE TABLE product_tags (
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    tag_id     UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (product_id, tag_id)
);

CREATE INDEX idx_product_tags_tag ON product_tags(tag_id);

CREATE TABLE product_variants (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id           UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    sku_code             VARCHAR(80) NOT NULL UNIQUE,      -- 主庫唯一貨號（如 A-04、KM-0846、Q-D-I-100A-暖光-110V）
    variant_name         VARCHAR(200) NOT NULL DEFAULT '', -- 規格顯示名稱（如：8吋 / 紅光 / 110V）
    option_values        JSONB NOT NULL DEFAULT '{}'::jsonb, -- 結構化選項，如 {"size":"8吋","color":"紅","voltage":"110V"}

    -- 精簡定價（NULL 代表「未標價 / 需詢價」，如出清特價頁 24 筆商品）
    list_price           NUMERIC(12, 2) CHECK (list_price IS NULL OR list_price >= 0),
    sale_price           NUMERIC(12, 2) CHECK (sale_price IS NULL OR sale_price >= 0),
    unit                 VARCHAR(20) NOT NULL DEFAULT '個', -- 個 / 對 / 組 / 支 / 串 / 碼 / 盒 / 入
    is_discount_eligible BOOLEAN NOT NULL DEFAULT TRUE,     -- 是否適用滿額累進折扣（電子/擴音機/垃圾子車/單價>=10000 設 FALSE）

    -- 物流材積尺寸（供自動判斷「長+寬+高 > 150cm」加收轉運費）
    length_cm            NUMERIC(8, 2) CHECK (length_cm IS NULL OR length_cm >= 0),
    width_cm             NUMERIC(8, 2) CHECK (width_cm IS NULL OR width_cm >= 0),
    height_cm            NUMERIC(8, 2) CHECK (height_cm IS NULL OR height_cm >= 0),
    is_oversize_shipping BOOLEAN GENERATED ALWAYS AS (
        (COALESCE(length_cm, 0) + COALESCE(width_cm, 0) + COALESCE(height_cm, 0)) > 150
    ) STORED,

    -- 彈性規格與原始文字
    specs_json           JSONB NOT NULL DEFAULT '{}'::jsonb, -- 如 {"material":"PP防水","voltage":"110V","watts":14,"led_count":100}
    specs_text           TEXT NOT NULL DEFAULT '',           -- 原始 EDM 完整規格文字

    -- 輕量庫存與銷售限制旗標
    status               sku_status NOT NULL DEFAULT 'active',
    stock_qty            INTEGER CHECK (stock_qty IS NULL OR stock_qty >= 0), -- NULL 表未追蹤精確庫存
    min_order_qty        INTEGER NOT NULL DEFAULT 1 CHECK (min_order_qty >= 1),
    is_random_style      BOOLEAN NOT NULL DEFAULT FALSE,     -- 隨機出貨 / 不挑款
    is_made_to_order     BOOLEAN NOT NULL DEFAULT FALSE,     -- 訂製品不可退換貨
    notes                TEXT NOT NULL DEFAULT '',           -- 其他注意事項（如：不含電池、請勿安裝於灑水器附近）

    sort_order           INTEGER NOT NULL DEFAULT 0,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_variants_product ON product_variants(product_id, sort_order);
CREATE INDEX idx_variants_status ON product_variants(status);
CREATE INDEX idx_variants_sku_trgm ON product_variants USING GIN (sku_code gin_trgm_ops);
CREATE INDEX idx_variants_specs_gin ON product_variants USING GIN (specs_json);
CREATE INDEX idx_variants_options_gin ON product_variants USING GIN (option_values);

CREATE TRIGGER trg_product_variants_updated_at
BEFORE UPDATE ON product_variants
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. 商品與 SKU 媒體表（支援一對多、主圖與排序）
-- ----------------------------------------------------------------------------

CREATE TABLE product_media (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id  UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_id  UUID REFERENCES product_variants(id) ON DELETE CASCADE, -- NULL 表示商品共用圖；有值表示特定 SKU 專屬圖
    media_type  media_type NOT NULL DEFAULT 'image',
    url         TEXT NOT NULL,               -- 上線後之物件儲存 URL（如 S3 / R2 / GCS）
    local_path  TEXT NOT NULL DEFAULT '',    -- 匯入前本地裁切圖路徑（如 cropped_images/01_A-04.jpg）
    alt_text    TEXT NOT NULL DEFAULT '',    -- 對應原 photo_description，供無障礙與 SEO
    width_px    INTEGER CHECK (width_px IS NULL OR width_px > 0),
    height_px   INTEGER CHECK (height_px IS NULL OR height_px > 0),
    is_primary  BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_media_product ON product_media(product_id, sort_order);
CREATE INDEX idx_media_variant ON product_media(variant_id, sort_order) WHERE variant_id IS NOT NULL;
-- 確保每個商品（未指定 variant）最多只有一張主圖
CREATE UNIQUE INDEX uq_media_product_primary
    ON product_media(product_id)
    WHERE variant_id IS NULL AND is_primary = TRUE;

-- ----------------------------------------------------------------------------
-- 6. EDM 期別與來源溯源表（支援跨期價格歷史與座標溯源）
-- ----------------------------------------------------------------------------

CREATE TABLE catalog_editions (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code                 VARCHAR(50) NOT NULL UNIQUE, -- 如：2026_spring、2025_xmas、2026_09
    title                VARCHAR(150) NOT NULL,       -- 如：駿英企業社 2026 春節 EDM
    published_at         DATE,
    source_folder        TEXT NOT NULL DEFAULT '',
    discount_policy_note TEXT NOT NULL DEFAULT '',
    is_active            BOOLEAN NOT NULL DEFAULT TRUE,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE catalog_items (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    edition_id           UUID NOT NULL REFERENCES catalog_editions(id) ON DELETE CASCADE,
    variant_id           UUID NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    edition_product_code VARCHAR(80) NOT NULL DEFAULT '', -- 當期 EDM 印刷編號（頁碼字母前綴可能隨期別異動）
    source_file          VARCHAR(120) NOT NULL,           -- 如：01.jpg、483087_0.jpg
    page_number          INTEGER,
    edition_category     VARCHAR(150) NOT NULL DEFAULT '',
    edition_price_text   TEXT NOT NULL DEFAULT '',        -- 當期 EDM 原始價格文字（保留歷史價）
    bbox_1000            SMALLINT[4] CHECK (
        bbox_1000 IS NULL OR (
            array_length(bbox_1000, 1) = 4
            AND bbox_1000[1] >= 0 AND bbox_1000[1] < bbox_1000[3] AND bbox_1000[3] <= 1000
            AND bbox_1000[2] >= 0 AND bbox_1000[2] < bbox_1000[4] AND bbox_1000[4] <= 1000
        )
    ),
    source_image_path    TEXT NOT NULL DEFAULT '',
    raw_payload          JSONB NOT NULL DEFAULT '{}'::jsonb, -- 完整保存該筆匯入 JSON 原文以利稽核
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_catalog_items_edition_page ON catalog_items(edition_id, page_number);
CREATE INDEX idx_catalog_items_variant ON catalog_items(variant_id);
CREATE INDEX idx_catalog_items_code ON catalog_items(edition_id, edition_product_code);

-- ----------------------------------------------------------------------------
-- 7. B2B 客戶主檔（選填註冊，亦支援免登入訪客詢價）
-- ----------------------------------------------------------------------------

CREATE TABLE customers (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_type          customer_type NOT NULL DEFAULT 'company',
    company_name           VARCHAR(200) NOT NULL DEFAULT '', -- 公司行號 / 機關學校名稱
    contact_name           VARCHAR(100) NOT NULL,
    tax_id                 VARCHAR(20) NOT NULL DEFAULT '',  -- 統一編號（8碼）
    invoice_title          VARCHAR(200) NOT NULL DEFAULT '', -- 電子發票抬頭
    phone                  VARCHAR(40) NOT NULL DEFAULT '',
    email                  VARCHAR(160) NOT NULL DEFAULT '',
    line_id                VARCHAR(80) NOT NULL DEFAULT '',
    shipping_address       TEXT NOT NULL DEFAULT '',
    default_payment_method payment_method,
    notes                  TEXT NOT NULL DEFAULT '',
    is_active              BOOLEAN NOT NULL DEFAULT TRUE,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_customers_tax_id ON customers(tax_id) WHERE tax_id <> '';
CREATE INDEX idx_customers_email ON customers(email) WHERE email <> '';
CREATE INDEX idx_customers_type ON customers(customer_type);

CREATE TRIGGER trg_customers_updated_at
BEFORE UPDATE ON customers
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. 詢價單 / 報價單主表與明細（統一生命週期）
-- ----------------------------------------------------------------------------

CREATE TABLE quotes (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quote_number         VARCHAR(40) NOT NULL UNIQUE, -- 業務單號，如 Q202609-0001
    status               quote_status NOT NULL DEFAULT 'draft',

    -- 客戶關聯（NULL 表示免登入訪客詢價）與當次聯絡人快照
    customer_id          UUID REFERENCES customers(id) ON DELETE SET NULL,
    customer_type        customer_type NOT NULL DEFAULT 'company',
    company_name         VARCHAR(200) NOT NULL DEFAULT '',
    contact_name         VARCHAR(100) NOT NULL,
    tax_id               VARCHAR(20) NOT NULL DEFAULT '',
    invoice_title        VARCHAR(200) NOT NULL DEFAULT '',
    phone                VARCHAR(40) NOT NULL DEFAULT '',
    email                VARCHAR(160) NOT NULL DEFAULT '',
    line_id              VARCHAR(80) NOT NULL DEFAULT '',
    shipping_address     TEXT NOT NULL DEFAULT '',
    payment_method       payment_method,

    -- 金額彙總（由應用層依滿額規則計算，業務可於報價階段覆寫）
    subtotal_eligible    NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (subtotal_eligible >= 0),   -- 適用滿額折扣商品小計
    subtotal_ineligible  NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (subtotal_ineligible >= 0), -- 不適用滿額折扣商品小計
    discount_rate        NUMERIC(5, 4) NOT NULL DEFAULT 1.0000 CHECK (discount_rate > 0 AND discount_rate <= 1), -- 如 0.9200 表 92 折
    discount_amount      NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    shipping_fee         NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (shipping_fee >= 0),        -- 含基本運費或超材/偏遠轉運費
    extra_fee            NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (extra_fee >= 0),           -- 整單客製/加急費
    total_amount         NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),

    buyer_notes          TEXT NOT NULL DEFAULT '', -- 買家詢價備註（交期、印字需求等）
    internal_notes       TEXT NOT NULL DEFAULT '', -- 業務內部備註
    valid_until          DATE,                     -- 正式報價有效期限
    submitted_at         TIMESTAMPTZ,
    quoted_at            TIMESTAMPTZ,
    accepted_at          TIMESTAMPTZ,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_quotes_status_created ON quotes(status, created_at DESC);
CREATE INDEX idx_quotes_customer ON quotes(customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX idx_quotes_valid_until ON quotes(valid_until) WHERE status = 'quoted';

CREATE TRIGGER trg_quotes_updated_at
BEFORE UPDATE ON quotes
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE quote_items (
    id                            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quote_id                      UUID NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
    variant_id                    UUID REFERENCES product_variants(id) ON DELETE SET NULL, -- 商品刪除仍保留報價歷史

    -- 下單/報價當下商品快照（防止日後改價或改名影響歷史報價單）
    sku_code_snapshot             VARCHAR(80) NOT NULL,
    product_name_snapshot         VARCHAR(200) NOT NULL,
    variant_name_snapshot         VARCHAR(200) NOT NULL DEFAULT '',
    unit_snapshot                 VARCHAR(20) NOT NULL DEFAULT '個',
    is_discount_eligible_snapshot BOOLEAN NOT NULL DEFAULT TRUE,

    quantity                      INTEGER NOT NULL CHECK (quantity >= 1),
    unit_price                    NUMERIC(12, 2) CHECK (unit_price IS NULL OR unit_price >= 0), -- 買家詢價時若原商品未標價可為 NULL，由業務填入
    addon_fee                     NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (addon_fee >= 0),     -- 單項客製加價（如伸縮帶印字 +560）
    line_total                    NUMERIC(12, 2) GENERATED ALWAYS AS (
        CASE WHEN unit_price IS NULL THEN NULL ELSE (unit_price * quantity) + addon_fee END
    ) STORED,

    custom_request                TEXT NOT NULL DEFAULT '', -- 單品客製需求（如：紅光 110V、印字內容「彰化縣政府」）
    sort_order                    INTEGER NOT NULL DEFAULT 0,
    created_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_quote_items_quote ON quote_items(quote_id, sort_order);
CREATE INDEX idx_quote_items_variant ON quote_items(variant_id) WHERE variant_id IS NOT NULL;
