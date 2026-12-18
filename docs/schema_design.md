# 駿英企業社 B2B 電商平台資料庫 Schema 設計文件

本設計依據我們收斂的 10 項架構決策，並針對已解析之三份 EDM（`2026_春節` 681 筆、`2025_聖誕節` 1,326 筆、`駿英-202609` 723 筆，合計 **2,730 筆**）實務資料特性所規劃，適用 **PostgreSQL 15+**。

完整可執行 DDL 檔案：[schema.sql](file:///Users/jeterchan/Desktop/%E9%A7%BF%E8%8B%B1EDM/schema.sql)

---

## 1. ER 關聯圖

```mermaid
erDiagram
    categories ||--o{ categories : "parent_id"
    categories ||--o{ products : "default_category_id"
    products ||--o{ product_categories : "belongs_to"
    categories ||--o{ product_categories : "contains"
    products ||--o{ product_tags : "tagged"
    tags ||--o{ product_tags : "applied_to"

    products ||--|{ product_variants : "has_skus"
    products ||--o{ product_media : "has_media"
    product_variants ||--o{ product_media : "variant_media"

    catalog_editions ||--o{ catalog_items : "publishes"
    product_variants ||--o{ catalog_items : "listed_in"

    customers ||--o{ quotes : "submits"
    quotes ||--|{ quote_items : "contains"
    product_variants ||--o{ quote_items : "referenced_by"
```

---

## 2. 資料表架構總覽（共 12 張表）

### A. 分類與標籤域

| 資料表               | 核心職責                             | 設計重點                                                                                               |
| -------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `categories`         | 樹狀商品分類（支援多層父子分類）     | 內建 `is_discount_eligible_default`，方便將「電子產品」「擴音機系列」「垃圾子車」預設為不適用滿額折扣  |
| `tags`               | 橫向篩選標籤（節慶、產地、銷售限制） | 以 `tag_group` 區分群組（如 `festival` 春節/聖誕、`fulfillment` 售完為止/隨機出貨、`origin` 台灣製造） |
| `product_categories` | 商品與分類多對多關聯                 | 允許商品同時歸屬「節慶：春節」與「品類：LED造型燈」，以 `is_primary` 標記主分類                        |
| `product_tags`       | 商品與標籤多對多關聯                 | 支援前台多條件標籤交集篩選                                                                             |

### B. 商品主檔與媒體域

| 資料表             | 核心職責              | 設計重點                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------ | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `products`         | 商品主檔（SPU）       | 前台展示單位，使用 `pg_trgm` 建立 `name` 模糊搜尋索引，支援繁體中文關鍵字檢索                                                                                                                                                                                                                                                                                                          |
| `product_variants` | 可詢價規格變體（SKU） | 儲存 `sku_code`、`option_values`（JSONB）、`list_price`、`sale_price`（`NULL` 表未標價需詢價）、`unit`、`is_discount_eligible`、物流材積 `length_cm`/`width_cm`/`height_cm` 與**自動計算欄位 `is_oversize_shipping`（長+寬+高 > 150cm）**、`specs_json`（JSONB）+ `specs_text`，以及輕量庫存 `status`/`stock_qty` 與銷售旗標（`is_random_style`、`is_made_to_order`、`min_order_qty`） |
| `product_media`    | 商品與 SKU 獨立媒體表 | 支援一商品多圖、排序與主圖唯一約束（partial unique index）；`variant_id` 為 `NULL` 代表商品共用圖，有值代表該 SKU 專屬圖                                                                                                                                                                                                                                                               |

### C. 跨期 EDM 溯源域

| 資料表             | 核心職責            | 設計重點                                                                                                                                                                          |
| ------------------ | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `catalog_editions` | EDM 期別主檔        | 管理每一期 EDM（如 `2026_spring`、`2025_xmas`、`2026_09`）與當期滿額折扣公告                                                                                                      |
| `catalog_items`    | SKU 與 EDM 期別關聯 | 記錄同一個 SKU 出現在哪些期別、當期印刷編號 `edition_product_code`（解決頁碼字母前綴隨期別變動問題）、頁碼、當期價格文字、`bbox_1000` 裁切座標與 `raw_payload` 原始匯入 JSON 備份 |

### D. B2B 客戶與詢價／報價域

| 資料表        | 核心職責                           | 設計重點                                                                                                                                                                                                                                |
| ------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `customers`   | B2B／個人客戶主檔（選填註冊）      | 區分 `individual` / `company` / `government`，保存統編 `tax_id`、發票抬頭、LINE ID 與常用付款方式                                                                                                                                       |
| `quotes`      | 詢價單與正式報價單（統一生命週期） | 狀態流轉 `draft` → `submitted` → `quoted` → `accepted` → `expired` / `cancelled`；`customer_id` 可為 `NULL`（支援免登入訪客詢價）並保存當次聯絡人快照；拆分 `subtotal_eligible` 與 `subtotal_ineligible` 方便應用層精準計算滿額累進折扣 |
| `quote_items` | 詢價／報價明細                     | 保存商品編號、名稱、單位與折扣資格快照；`unit_price` 允許在詢價階段為 `NULL`（對應未標價出清品），待業務填價後由 `line_total` 自動計算 `(unit_price * quantity) + addon_fee`；`custom_request` 記錄印字、電壓或顏色需求                 |

---

## 3. 現有 EDM JSON 匯入對應指南（ETL Mapping）

已產出的三份 JSON 檔案（`edm_2026_products.json`、`edm_2025_聖誕節_products.json`、`edm_202609_products.json`）可直接依下表對應寫入：

| 來源 JSON 欄位                                                 | 目標資料表與欄位                                                                        | 轉換規則說明                                                                                                                       |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `catalog` / `source_folder`                                    | `catalog_editions.title` / `source_folder`                                              | 每份 EDM 建立 1 筆 `catalog_editions`                                                                                              |
| `product_id`                                                   | `product_variants.sku_code` & `catalog_items.edition_product_code`                      | 若跨期同物（如 `A-50301`）對應至同一 `variant_id`；若遇無編號品項（15 筆）自動生成 `EDM-{edition}-{page}-{index}`                  |
| `product_name`                                                 | `products.name` / `product_variants.variant_name`                                       | 同系列多尺寸（如 `KM-0846`–`KM-0853` 財神）可歸入同一 `product_id`，各自獨立建 `product_variants`                                  |
| `price`                                                        | `product_variants.list_price`、`sale_price`、`unit`、`catalog_items.edition_price_text` | 解析市價/特價數值與單位；「未標示（出清特價）」將 `sale_price` 設為 `NULL`；多價位字串（63 筆）展開為多筆 `product_variants`       |
| `specs`                                                        | `product_variants.specs_text`、`specs_json`、`length_cm`/`width_cm`/`height_cm`         | 正則抽取長/寬/高（cm）、電壓、瓦數、材質寫入結構化欄位，原文完整保留於 `specs_text`                                                |
| `notes`                                                        | `product_variants.status`、`is_random_style`、`is_made_to_order`、`product_tags`        | 含「售完為止」→ `status='clearance'`；含「隨機出貨/不挑款」→ `is_random_style=TRUE`；含「訂製品不可退換」→ `is_made_to_order=TRUE` |
| `cropped_image_file` / `cropped_size_px` / `photo_description` | `product_media.local_path`、`width_px`、`height_px`、`alt_text`                         | 上傳至 S3/R2 後填入 `url` 並設 `is_primary=TRUE`                                                                                   |
| `source_file` / `page` / `bbox_1000` / 整筆物件                | `catalog_items.source_file`、`page_number`、`bbox_1000`、`raw_payload`                  | 完整保留原始 EDM 頁碼與裁切座標供日後追溯                                                                                          |
