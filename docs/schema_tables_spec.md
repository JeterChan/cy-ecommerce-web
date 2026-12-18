# 駿英企業社 B2B 電商平台資料庫欄位規格書

本文件對應 [schema.sql](./schema.sql)（PostgreSQL 15+），完整列出全部 **5 組 ENUM 型別**與 **12 張資料表**的欄位名稱、資料型別、約束條件與業務用途說明。

---

## ENUM 列舉型別

| ENUM 名稱        | 允許值                                                             | 說明                                               |
| ---------------- | ------------------------------------------------------------------ | -------------------------------------------------- |
| `sku_status`     | `active`, `out_of_stock`, `clearance`, `discontinued`              | SKU 銷售狀態（正常 / 缺貨 / 出清售完為止 / 停售）  |
| `customer_type`  | `individual`, `company`, `government`                              | 客戶類型（個人 / 私人機構與企業 / 公家機關與學校） |
| `quote_status`   | `draft`, `submitted`, `quoted`, `accepted`, `expired`, `cancelled` | 詢價與報價單狀態生命週期                           |
| `payment_method` | `cod`, `postal_giro`, `bank_transfer`, `check`                     | 付款方式（貨到付款 / 貨到再劃撥 / 電匯 / 支票）    |
| `media_type`     | `image`, `video`, `spec_sheet`                                     | 媒體檔案類型                                       |

---

## 1. `categories`（樹狀商品分類）

| 欄位名稱                       | 型別           | 約束 / 預設值              | 說明                                                               |
| ------------------------------ | -------------- | -------------------------- | ------------------------------------------------------------------ |
| `id`                           | `UUID`         | PK, `gen_random_uuid()`    | 主鍵                                                               |
| `parent_id`                    | `UUID`         | FK → `categories.id`, 可空 | 父分類 ID（`NULL` 表頂層分類）                                     |
| `name`                         | `VARCHAR(100)` | NOT NULL                   | 分類名稱                                                           |
| `slug`                         | `VARCHAR(120)` | NOT NULL, UNIQUE           | 網址代稱                                                           |
| `description`                  | `TEXT`         | NOT NULL, `''`             | 分類描述                                                           |
| `is_discount_eligible_default` | `BOOLEAN`      | NOT NULL, `TRUE`           | 該分類商品預設是否適用滿額折扣（如電子/擴音機/垃圾子車設 `FALSE`） |
| `sort_order`                   | `INTEGER`      | NOT NULL, `0`              | 顯示排序                                                           |
| `is_active`                    | `BOOLEAN`      | NOT NULL, `TRUE`           | 是否啟用                                                           |
| `created_at`                   | `TIMESTAMPTZ`  | NOT NULL, `NOW()`          | 建立時間                                                           |
| `updated_at`                   | `TIMESTAMPTZ`  | NOT NULL, `NOW()`          | 更新時間（自動觸發更新）                                           |

---

## 2. `tags`（商品篩選標籤）

| 欄位名稱     | 型別          | 約束 / 預設值           | 說明                                                                    |
| ------------ | ------------- | ----------------------- | ----------------------------------------------------------------------- |
| `id`         | `UUID`        | PK, `gen_random_uuid()` | 主鍵                                                                    |
| `name`       | `VARCHAR(60)` | NOT NULL, UNIQUE        | 標籤名稱（如：售完為止、隨機出貨、台灣製造）                            |
| `slug`       | `VARCHAR(80)` | NOT NULL, UNIQUE        | 網址代稱                                                                |
| `tag_group`  | `VARCHAR(40)` | NOT NULL, `'general'`   | 標籤群組（`festival` / `fulfillment` / `origin` / `promo` / `general`） |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, `NOW()`       | 建立時間                                                                |

---

## 3. `products`（商品主檔 SPU）

| 欄位名稱              | 型別           | 約束 / 預設值              | 說明                                    |
| --------------------- | -------------- | -------------------------- | --------------------------------------- |
| `id`                  | `UUID`         | PK, `gen_random_uuid()`    | 主鍵                                    |
| `slug`                | `VARCHAR(160)` | NOT NULL, UNIQUE           | 網址代稱                                |
| `name`                | `VARCHAR(200)` | NOT NULL                   | 商品名稱（建立 `pg_trgm` 模糊搜尋索引） |
| `subtitle`            | `VARCHAR(255)` | NOT NULL, `''`             | 副標題 / 簡短賣點                       |
| `description`         | `TEXT`         | NOT NULL, `''`             | 商品詳細介紹                            |
| `default_category_id` | `UUID`         | FK → `categories.id`, 可空 | 預設主分類                              |
| `is_active`           | `BOOLEAN`      | NOT NULL, `TRUE`           | 前台是否上架                            |
| `created_at`          | `TIMESTAMPTZ`  | NOT NULL, `NOW()`          | 建立時間                                |
| `updated_at`          | `TIMESTAMPTZ`  | NOT NULL, `NOW()`          | 更新時間（自動觸發更新）                |

---

## 4. `product_categories`（商品 ↔ 分類 多對多關聯）

| 欄位名稱      | 型別      | 約束 / 預設值                      | 說明           |
| ------------- | --------- | ---------------------------------- | -------------- |
| `product_id`  | `UUID`    | PK, FK → `products.id` (CASCADE)   | 商品 ID        |
| `category_id` | `UUID`    | PK, FK → `categories.id` (CASCADE) | 分類 ID        |
| `is_primary`  | `BOOLEAN` | NOT NULL, `FALSE`                  | 是否為主要分類 |

---

## 5. `product_tags`（商品 ↔ 標籤 多對多關聯）

| 欄位名稱     | 型別   | 約束 / 預設值                    | 說明    |
| ------------ | ------ | -------------------------------- | ------- |
| `product_id` | `UUID` | PK, FK → `products.id` (CASCADE) | 商品 ID |
| `tag_id`     | `UUID` | PK, FK → `tags.id` (CASCADE)     | 標籤 ID |

---

## 6. `product_variants`（規格變體 SKU）

| 欄位名稱               | 型別            | 約束 / 預設值                | 說明                                                                 |
| ---------------------- | --------------- | ---------------------------- | -------------------------------------------------------------------- |
| `id`                   | `UUID`          | PK, `gen_random_uuid()`      | 主鍵                                                                 |
| `product_id`           | `UUID`          | FK → `products.id` (CASCADE) | 所屬商品 SPU                                                         |
| `sku_code`             | `VARCHAR(80)`   | NOT NULL, UNIQUE             | 主庫唯一貨號（如 `A-04`、`KM-0846`）                                 |
| `variant_name`         | `VARCHAR(200)`  | NOT NULL, `''`               | 規格顯示名稱（如：`8吋 / 紅光 / 110V`）                              |
| `option_values`        | `JSONB`         | NOT NULL, `'{}'`             | 結構化規格選項（如 `{"size":"8吋","color":"紅"}`）                   |
| `list_price`           | `NUMERIC(12,2)` | 可空, `>= 0`                 | 市價 / 原價                                                          |
| `sale_price`           | `NUMERIC(12,2)` | 可空, `>= 0`                 | 特價（`NULL` 表示未標價、需詢價）                                    |
| `unit`                 | `VARCHAR(20)`   | NOT NULL, `'個'`             | 計價單位（個/對/組/支/串/碼/盒/入）                                  |
| `is_discount_eligible` | `BOOLEAN`       | NOT NULL, `TRUE`             | 是否適用滿額累進折扣                                                 |
| `length_cm`            | `NUMERIC(8,2)`  | 可空, `>= 0`                 | 長度（公分）                                                         |
| `width_cm`             | `NUMERIC(8,2)`  | 可空, `>= 0`                 | 寬度（公分）                                                         |
| `height_cm`            | `NUMERIC(8,2)`  | 可空, `>= 0`                 | 高度（公分）                                                         |
| `is_oversize_shipping` | `BOOLEAN`       | GENERATED STORED             | 長+寬+高 > 150cm 自動為 `TRUE`（需加收轉運費）                       |
| `specs_json`           | `JSONB`         | NOT NULL, `'{}'`             | 彈性結構化規格（材質、電壓、瓦數、燈數等）                           |
| `specs_text`           | `TEXT`          | NOT NULL, `''`               | 原始 EDM 完整規格文字                                                |
| `status`               | `sku_status`    | NOT NULL, `'active'`         | 銷售狀態（`active` / `out_of_stock` / `clearance` / `discontinued`） |
| `stock_qty`            | `INTEGER`       | 可空, `>= 0`                 | 庫存數（`NULL` 表不追蹤精確庫存）                                    |
| `min_order_qty`        | `INTEGER`       | NOT NULL, `1`, `>= 1`        | 最低訂購量                                                           |
| `is_random_style`      | `BOOLEAN`       | NOT NULL, `FALSE`            | 是否隨機出貨 / 不挑款                                                |
| `is_made_to_order`     | `BOOLEAN`       | NOT NULL, `FALSE`            | 是否為訂製品（不可退換貨）                                           |
| `notes`                | `TEXT`          | NOT NULL, `''`               | 注意事項（如不含電池、請勿裝於灑水器附近）                           |
| `sort_order`           | `INTEGER`       | NOT NULL, `0`                | SKU 顯示排序                                                         |
| `created_at`           | `TIMESTAMPTZ`   | NOT NULL, `NOW()`            | 建立時間                                                             |
| `updated_at`           | `TIMESTAMPTZ`   | NOT NULL, `NOW()`            | 更新時間（自動觸發更新）                                             |

---

## 7. `product_media`（商品與 SKU 圖片媒體）

| 欄位名稱     | 型別          | 約束 / 預設值                              | 說明                                                  |
| ------------ | ------------- | ------------------------------------------ | ----------------------------------------------------- |
| `id`         | `UUID`        | PK, `gen_random_uuid()`                    | 主鍵                                                  |
| `product_id` | `UUID`        | FK → `products.id` (CASCADE)               | 所屬商品                                              |
| `variant_id` | `UUID`        | FK → `product_variants.id` (CASCADE), 可空 | `NULL` 表商品共用圖；有值表該 SKU 專屬圖              |
| `media_type` | `media_type`  | NOT NULL, `'image'`                        | `image` / `video` / `spec_sheet`                      |
| `url`        | `TEXT`        | NOT NULL                                   | 雲端物件儲存網址（S3 / R2 / GCS）                     |
| `local_path` | `TEXT`        | NOT NULL, `''`                             | 本地裁切圖相對路徑（如 `cropped_images/01_A-04.jpg`） |
| `alt_text`   | `TEXT`        | NOT NULL, `''`                             | 圖片替代文字（對應原 `photo_description`）            |
| `width_px`   | `INTEGER`     | 可空, `> 0`                                | 圖片寬度（px）                                        |
| `height_px`  | `INTEGER`     | 可空, `> 0`                                | 圖片高度（px）                                        |
| `is_primary` | `BOOLEAN`     | NOT NULL, `FALSE`                          | 是否為主圖（每商品唯一約束）                          |
| `sort_order` | `INTEGER`     | NOT NULL, `0`                              | 圖片排序                                              |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, `NOW()`                          | 建立時間                                              |

---

## 8. `catalog_editions`（EDM 期別主檔）

| 欄位名稱               | 型別           | 約束 / 預設值           | 說明                                                 |
| ---------------------- | -------------- | ----------------------- | ---------------------------------------------------- |
| `id`                   | `UUID`         | PK, `gen_random_uuid()` | 主鍵                                                 |
| `code`                 | `VARCHAR(50)`  | NOT NULL, UNIQUE        | 期別代碼（如 `2026_spring`、`2025_xmas`、`2026_09`） |
| `title`                | `VARCHAR(150)` | NOT NULL                | 期別標題（如 `駿英企業社 2026 春節 EDM`）            |
| `published_at`         | `DATE`         | 可空                    | 發布日期                                             |
| `source_folder`        | `TEXT`         | NOT NULL, `''`          | 原始 EDM 資料夾路徑                                  |
| `discount_policy_note` | `TEXT`         | NOT NULL, `''`          | 當期滿額折扣與運費公告文字                           |
| `is_active`            | `BOOLEAN`      | NOT NULL, `TRUE`        | 是否為有效顯示期別                                   |
| `created_at`           | `TIMESTAMPTZ`  | NOT NULL, `NOW()`       | 建立時間                                             |

---

## 9. `catalog_items`（EDM 期別 ↔ SKU 來源溯源）

| 欄位名稱               | 型別           | 約束 / 預設值                        | 說明                                              |
| ---------------------- | -------------- | ------------------------------------ | ------------------------------------------------- |
| `id`                   | `UUID`         | PK, `gen_random_uuid()`              | 主鍵                                              |
| `edition_id`           | `UUID`         | FK → `catalog_editions.id` (CASCADE) | 所屬 EDM 期別                                     |
| `variant_id`           | `UUID`         | FK → `product_variants.id` (CASCADE) | 對應主庫 SKU                                      |
| `edition_product_code` | `VARCHAR(80)`  | NOT NULL, `''`                       | 當期 EDM 印刷編號（保留頁碼前綴）                 |
| `source_file`          | `VARCHAR(120)` | NOT NULL                             | 來源圖檔名稱（如 `01.jpg`、`483087_0.jpg`）       |
| `page_number`          | `INTEGER`      | 可空                                 | 所在頁碼                                          |
| `edition_category`     | `VARCHAR(150)` | NOT NULL, `''`                       | 當期 EDM 頁面上的原始分類標題                     |
| `edition_price_text`   | `TEXT`         | NOT NULL, `''`                       | 當期 EDM 原始價格文字（保留歷史價）               |
| `bbox_1000`            | `SMALLINT[4]`  | 可空, CHECK 0–1000                   | 圖片裁切座標 `[ymin, xmin, ymax, xmax]`（0–1000） |
| `source_image_path`    | `TEXT`         | NOT NULL, `''`                       | 原始整頁圖檔路徑                                  |
| `raw_payload`          | `JSONB`        | NOT NULL, `'{}'`                     | 該筆匯入 JSON 原文備份                            |
| `created_at`           | `TIMESTAMPTZ`  | NOT NULL, `NOW()`                    | 建立時間                                          |

---

## 10. `customers`（B2B / 個人客戶主檔，選填註冊）

| 欄位名稱                 | 型別             | 約束 / 預設值           | 說明                                                              |
| ------------------------ | ---------------- | ----------------------- | ----------------------------------------------------------------- |
| `id`                     | `UUID`           | PK, `gen_random_uuid()` | 主鍵                                                              |
| `customer_type`          | `customer_type`  | NOT NULL, `'company'`   | `individual` / `company` / `government`                           |
| `company_name`           | `VARCHAR(200)`   | NOT NULL, `''`          | 公司行號 / 機關學校名稱                                           |
| `contact_name`           | `VARCHAR(100)`   | NOT NULL                | 聯絡人姓名                                                        |
| `tax_id`                 | `VARCHAR(20)`    | NOT NULL, `''`          | 統一編號                                                          |
| `invoice_title`          | `VARCHAR(200)`   | NOT NULL, `''`          | 電子發票抬頭                                                      |
| `phone`                  | `VARCHAR(40)`    | NOT NULL, `''`          | 聯絡電話                                                          |
| `email`                  | `VARCHAR(160)`   | NOT NULL, `''`          | 電子郵件                                                          |
| `line_id`                | `VARCHAR(80)`    | NOT NULL, `''`          | LINE ID                                                           |
| `shipping_address`       | `TEXT`           | NOT NULL, `''`          | 預設收件地址                                                      |
| `default_payment_method` | `payment_method` | 可空                    | 預設付款方式（`cod` / `postal_giro` / `bank_transfer` / `check`） |
| `notes`                  | `TEXT`           | NOT NULL, `''`          | 客戶備註                                                          |
| `is_active`              | `BOOLEAN`        | NOT NULL, `TRUE`        | 是否啟用                                                          |
| `created_at`             | `TIMESTAMPTZ`    | NOT NULL, `NOW()`       | 建立時間                                                          |
| `updated_at`             | `TIMESTAMPTZ`    | NOT NULL, `NOW()`       | 更新時間（自動觸發更新）                                          |

---

## 11. `quotes`（詢價單 / 正式報價單主表）

| 欄位名稱              | 型別             | 約束 / 預設值                        | 說明                                   |
| --------------------- | ---------------- | ------------------------------------ | -------------------------------------- |
| `id`                  | `UUID`           | PK, `gen_random_uuid()`              | 主鍵                                   |
| `quote_number`        | `VARCHAR(40)`    | NOT NULL, UNIQUE                     | 業務單號（如 `Q202609-0001`）          |
| `status`              | `quote_status`   | NOT NULL, `'draft'`                  | 生命週期狀態                           |
| `customer_id`         | `UUID`           | FK → `customers.id` (SET NULL), 可空 | 關聯客戶（`NULL` 表免登入訪客詢價）    |
| `customer_type`       | `customer_type`  | NOT NULL, `'company'`                | 當次客戶類型快照                       |
| `company_name`        | `VARCHAR(200)`   | NOT NULL, `''`                       | 當次公司 / 機關名稱快照                |
| `contact_name`        | `VARCHAR(100)`   | NOT NULL                             | 當次聯絡人快照                         |
| `tax_id`              | `VARCHAR(20)`    | NOT NULL, `''`                       | 當次統編快照                           |
| `invoice_title`       | `VARCHAR(200)`   | NOT NULL, `''`                       | 當次發票抬頭快照                       |
| `phone`               | `VARCHAR(40)`    | NOT NULL, `''`                       | 當次聯絡電話快照                       |
| `email`               | `VARCHAR(160)`   | NOT NULL, `''`                       | 當次電子郵件快照                       |
| `line_id`             | `VARCHAR(80)`    | NOT NULL, `''`                       | 當次 LINE ID 快照                      |
| `shipping_address`    | `TEXT`           | NOT NULL, `''`                       | 當次收件地址快照                       |
| `payment_method`      | `payment_method` | 可空                                 | 議定付款方式                           |
| `subtotal_eligible`   | `NUMERIC(12,2)`  | NOT NULL, `0`, `>= 0`                | 適用滿額折扣商品小計                   |
| `subtotal_ineligible` | `NUMERIC(12,2)`  | NOT NULL, `0`, `>= 0`                | 不適用滿額折扣商品小計                 |
| `discount_rate`       | `NUMERIC(5,4)`   | NOT NULL, `1.0000`, `(0, 1]`         | 套用折數（如 `0.9200` 表 92 折）       |
| `discount_amount`     | `NUMERIC(12,2)`  | NOT NULL, `0`, `>= 0`                | 折扣減免金額                           |
| `shipping_fee`        | `NUMERIC(12,2)`  | NOT NULL, `0`, `>= 0`                | 運費（含基本運費 / 超材 / 偏遠轉運費） |
| `extra_fee`           | `NUMERIC(12,2)`  | NOT NULL, `0`, `>= 0`                | 整單額外加價（急件 / 特殊處理）        |
| `total_amount`        | `NUMERIC(12,2)`  | NOT NULL, `0`, `>= 0`                | 報價總金額                             |
| `buyer_notes`         | `TEXT`           | NOT NULL, `''`                       | 買家詢價備註                           |
| `internal_notes`      | `TEXT`           | NOT NULL, `''`                       | 業務內部備註                           |
| `valid_until`         | `DATE`           | 可空                                 | 正式報價有效期限                       |
| `submitted_at`        | `TIMESTAMPTZ`    | 可空                                 | 買家送出詢價時間                       |
| `quoted_at`           | `TIMESTAMPTZ`    | 可空                                 | 業務回覆報價時間                       |
| `accepted_at`         | `TIMESTAMPTZ`    | 可空                                 | 買家確認報價時間                       |
| `created_at`          | `TIMESTAMPTZ`    | NOT NULL, `NOW()`                    | 建立時間                               |
| `updated_at`          | `TIMESTAMPTZ`    | NOT NULL, `NOW()`                    | 更新時間（自動觸發更新）               |

---

## 12. `quote_items`（詢價單 / 報價單明細）

| 欄位名稱                        | 型別            | 約束 / 預設值                               | 說明                                                                        |
| ------------------------------- | --------------- | ------------------------------------------- | --------------------------------------------------------------------------- |
| `id`                            | `UUID`          | PK, `gen_random_uuid()`                     | 主鍵                                                                        |
| `quote_id`                      | `UUID`          | FK → `quotes.id` (CASCADE)                  | 所屬詢價／報價單                                                            |
| `variant_id`                    | `UUID`          | FK → `product_variants.id` (SET NULL), 可空 | 關聯 SKU（商品刪除仍保留快照）                                              |
| `sku_code_snapshot`             | `VARCHAR(80)`   | NOT NULL                                    | 當下貨號快照                                                                |
| `product_name_snapshot`         | `VARCHAR(200)`  | NOT NULL                                    | 當下商品名稱快照                                                            |
| `variant_name_snapshot`         | `VARCHAR(200)`  | NOT NULL, `''`                              | 當下規格名稱快照                                                            |
| `unit_snapshot`                 | `VARCHAR(20)`   | NOT NULL, `'個'`                            | 當下計價單位快照                                                            |
| `is_discount_eligible_snapshot` | `BOOLEAN`       | NOT NULL, `TRUE`                            | 當下是否適用滿額折扣快照                                                    |
| `quantity`                      | `INTEGER`       | NOT NULL, `>= 1`                            | 詢價／購買數量                                                              |
| `unit_price`                    | `NUMERIC(12,2)` | 可空, `>= 0`                                | 報價單價（詢價時未標價品項可先 `NULL`，由業務填價）                         |
| `addon_fee`                     | `NUMERIC(12,2)` | NOT NULL, `0`, `>= 0`                       | 單項客製加價（如伸縮帶印字 +560）                                           |
| `line_total`                    | `NUMERIC(12,2)` | GENERATED STORED                            | `(unit_price * quantity) + addon_fee`（`unit_price` 為 `NULL` 時為 `NULL`） |
| `custom_request`                | `TEXT`          | NOT NULL, `''`                              | 單品客製需求（如指定紅光 110V、印字內容）                                   |
| `sort_order`                    | `INTEGER`       | NOT NULL, `0`                               | 明細排序                                                                    |
| `created_at`                    | `TIMESTAMPTZ`   | NOT NULL, `NOW()`                           | 建立時間                                                                    |
