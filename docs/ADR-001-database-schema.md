# ADR-001：B2B 電商平台資料庫 Schema 架構決策紀錄

- **日期**：2026-12-16
- **狀態**：已確認（Accepted）
- **相關檔案**：[`db/01_schema.sql`](../db/01_schema.sql)、[`docs/schema_design.md`](./schema_design.md)、[`docs/schema_tables_spec.md`](./schema_tables_spec.md)

---

## 背景（Context）

本專案以駿英企業社三份已解析之 EDM 目錄（`2026_春節` 681 筆、`2025_聖誕節` 1,326 筆、`駿英-202609` 723 筆，共計 2,730 筆商品與裁切圖片）為基礎建置電商平台資料庫。原始資料具備以下業務特性：

1. **跨期重複與頁碼前綴**：31 組商品編號跨期出現，且貨號英文字母前綴（`A-`、`B-`…）會隨當期 EDM 頁碼變動。
2. **多規格與未標價品項**：63 筆商品於單一編號下含多種尺寸／顏色／電壓價位；24 筆出清品無標示價格。
3. **批發商業規則**：滿額累進折扣（滿 1 萬 96 折～滿 12 萬 8 折，排除電子產品／擴音機／垃圾子車／單價 ≥ 10,000 元）、材積運費（長+寬+高 > 150cm 加收轉運費）、買家區分個人／企業／公家機關。

---

## 決策紀錄（Decisions）

| # | 決策項目 | 最終決定 | 理由與取捨 |
|---|---|---|---|
| 1 | 資料庫引擎 | **PostgreSQL 15+**（UUID 主鍵 + `JSONB` + `pg_trgm`） | 兼顧嚴格關聯約束與高度異質商品規格（燈飾/春聯/白板/獎盃）的彈性查詢需求。 |
| 2 | 系統業務邊界 | **B2B 商品目錄 + 詢價／報價單流程**（不含線上金流） | 貼合駿英企業社以批發、學校與公家機關採購為主的真實交易流程。 |
| 3 | 商品層級 | **兩層模型 `products` (SPU) + `product_variants` (SKU)** | 前台以商品頁展示，每個可詢價之規格組合擁有獨立貨號、價格、單位與規格屬性。 |
| 4 | 跨期 EDM 關聯 | **統一主商品庫 + `catalog_editions` / `catalog_items`** | 避免跨期重複建檔，同時完整保留每期 EDM 頁碼、當期印刷編號、歷史價與裁切座標 `bbox_1000`。 |
| 5 | 分類與標籤 | **樹狀 `categories` + 多對多 `product_categories` + `tags`** | 支援商品同時歸屬「節慶主題」與「商品品類」，並透過 `is_discount_eligible_default` 管理滿額折扣排除類別。 |
| 6 | 定價與優惠 | **精簡定價模型** | SKU 僅保留 `list_price`、`sale_price`（`NULL` 表需詢價）、`unit`、`is_discount_eligible`；滿額累進折數與印字客製加價由應用層或報價單明細處理，避免過度設計。 |
| 7 | 規格與媒體 | **混合規格（獨立長寬高 + `specs_json` + `specs_text`）+ 獨立 `product_media` 表** | 抽離 `length_cm` / `width_cm` / `height_cm` 並以 Generated Column `is_oversize_shipping` 自動判斷 > 150cm 材積；媒體表支援一商品多圖與 SKU 專屬圖。 |
| 8 | 庫存與銷售限制 | **輕量狀態 `status` + 可空 `stock_qty` + 結構化旗標** | 未串接 ERP 前不強迫維護庫存流水，但以 `clearance`、`is_random_style`、`is_made_to_order` 精準表達 EDM 實務限制。 |
| 9 | 客戶模型 | **支援免登入訪客詢價 + 選填 `customers` 主檔** | 降低初次 B2B 詢價門檻，同時支援回購企業／公家機關保存統編、發票抬頭與常用付款方式。 |
| 10 | 詢價／報價生命週期 | **單一 `quotes` + `quote_items` 生命週期表** | 以 `status` 串接 `draft → submitted → quoted → accepted → expired/cancelled`，透過快照欄位確保歷史報價不受日後改價影響。 |
