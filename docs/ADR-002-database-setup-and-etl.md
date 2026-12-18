# ADR-002：本地 PostgreSQL 環境建置與 EDM 資料匯入（ETL）決策紀錄

- **日期**：2026-12-16
- **狀態**：已完成並驗證（Implemented & Verified）
- **相關檔案**：[`docker-compose.yml`](../docker-compose.yml)、[`db/01_schema.sql`](../db/01_schema.sql)、[`db/02_seed_edm.sql`](../db/02_seed_edm.sql)、[`scripts/import_edm.py`](../scripts/import_edm.py)

---

## 1. 資料庫執行環境決策

- **容器化部署**：採用 `postgres:16-alpine` 搭配 Docker Compose（OrbStack），對外對應本地 `localhost:5432`。
- **自動初始化**：將 `db/01_schema.sql` 與 `db/02_seed_edm.sql` 掛載至 `/docker-entrypoint-initdb.d/`，確保日後於全新機器執行 `docker compose up -d` 即可自動完成建表與 2,730 筆資料匯入。
- **連線資訊（本地開發用）**：
  - Host：`localhost:5432`
  - Database：`cy_ecommerce`
  - User：`cy_admin`
  - Password：`cy_dev_password`

---

## 2. ETL 清洗與匯入規則決策

### A. 純標準庫生成 SQL Seed（無外部套件依賴）

- **決策**：`scripts/import_edm.py` 僅使用 Python 標準庫，輸出單一交易包裝（`BEGIN; ... COMMIT;`）的 `db/02_seed_edm.sql`，再透過 `psql -v ON_ERROR_STOP=1` 匯入。
- **理由**：免去開發機安裝 `psycopg2` 等驅動依賴，且 SQL 檔具備可審計性、可重現性（採用固定 Namespace 之 UUIDv5）與原子性。

### B. 跨期重複貨號合併策略

- **同名或名稱高度重疊（如 `A-50301` 迷你龍跨期出現）**：合併對應至同一筆 `product_variants` 主庫 SKU，並在 `catalog_items` 中各自留存每期 EDM 的頁碼、原價文字與 `bbox_1000`（本次自動合併 **94 筆**）。
- **同號異物（因頁碼字母前綴重疊）**：於主庫 `sku_code` 自動加註 `__{edition_code}_{index}` 後綴以確保唯一性，同時於 `catalog_items.edition_product_code` 忠實保留原期別印刷編號。
- **無印刷編號商品**：自動產生 `EDM-{edition_code}-P{page}-{index}` 作為主庫貨號。

### C. 自動資料清洗與商業規則標記

- **價格與單位解析**：自動拆解 `list_price`（市價/原價）、`sale_price`（特價）與 `unit`（個/對/組/支/串/碼等）；未標價之出清品將 `sale_price` 設為 `NULL`（共 **30 筆**，前台顯示「需詢價」）。
- **滿額折扣排除（`is_discount_eligible = FALSE`）**：凡分類、品名或規格含「電子／擴音機／垃圾子車／麥克風／音響／喇叭／擴大機」或單價 `>= 10,000` 元者自動標記不適用滿額折扣（共 **119 筆**）。
- **超材運費判斷（`is_oversize_shipping`）**：自動從規格抽離 `length_cm` / `width_cm` / `height_cm`，由 PostgreSQL Generated Column 自動計算 `長+寬+高 > 150cm`（共 **315 筆**）。
- **銷售狀態與限制旗標**：含「售完為止／出清」→ `status = 'clearance'`（共 **166 筆**）；含「隨機／不挑」→ `is_random_style = TRUE`；含「訂製／不可退換」→ `is_made_to_order = TRUE`。
- **圖片路徑**：`product_media.local_path` 記錄對應之裁切圖相對路徑（如 `2026_春節/cropped_images/01_A-04.jpg`），`url` 先預設為 `/media/...`，後續決定前後端架構與物件儲存方案時可一鍵替換網域。

---

## 3. 匯入驗證結果（PostgreSQL 實測）

| 資料表 / 驗證指標                                | 實測筆數 | 備註                                         |
| ------------------------------------------------ | -------: | -------------------------------------------- |
| `catalog_editions`                               |        3 | `2026_spring`、`2025_xmas`、`2026_09`        |
| `categories`                                     |      141 | 3 個頂層大類 + 138 個子分類                  |
| `tags`                                           |        9 | 節慶、銷售限制、產地與促銷標籤               |
| `products`                                       |    2,636 | 去重合併後主商品數                           |
| `product_variants`                               |    2,636 | 主庫獨立 SKU 數（含 94 筆跨期合併）          |
| `product_media`                                  |    2,636 | 對應所有高解析裁切圖片                       |
| `catalog_items`                                  |    2,730 | 100% 完整保留三份 EDM 原始紀錄與 `bbox_1000` |
| 超材商品（`is_oversize_shipping = TRUE`）        |      315 | 自動觸發 >150cm 轉運費提醒                   |
| 未標價需詢價（`sale_price IS NULL`）             |       30 | 含出清特價頁 24 筆及無單價品項               |
| 出清／售完為止（`status = 'clearance'`）         |      166 | —                                            |
| 不適用滿額折扣（`is_discount_eligible = FALSE`） |      119 | 電子／擴音機／垃圾子車／單價 ≥ 10,000        |

---

## 4. 後續待討論事項（下一階段）

- 前後端技術棧選型與架構設計（ADR-003）
- 裁切圖片（共 2,730 張）之靜態託管／物件儲存方案（如 Cloudflare R2 / S3 / 本地靜態服務）
- 前台商品瀏覽／詢價車與後台報價管理介面規劃
