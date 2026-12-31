# cy-ecommerce-web 系統架構文件（System Architecture Document）

- **版本**：v1.0
- **最後更新**：2026-12-30
- **對應基準**：`4ce8b02+dirty`
- **相關文件**：[PRD.md](./PRD.md)、[GLOSSARY.md](../GLOSSARY.md)、[CLOUD_STAGING_DEPLOY.md](./CLOUD_STAGING_DEPLOY.md)、[ENV_SETUP.md](./ENV_SETUP.md)

---

## 1. 系統總覽與架構原則

`cy-ecommerce-web`（駿英企業社 B2B 商品目錄與詢價平台）採用 **Next.js 15 App Router 單體全端架構**，以單一 TypeScript 專案承載公開商品目錄、客戶詢價流程與業主後台。資料層透過 **Drizzle ORM + `pg`** 連接 PostgreSQL 16，外部媒體由 **Cloudflare R2** 託管，通知由 **SMTP（Nodemailer）與 LINE Messaging API** 雙通道負責，可觀測性採 **OpenTelemetry + Pino**。

### 核心架構原則

1. **零月費起步、平滑擴展**：雲端 `staging` 採 Vercel（`sin1`）+ Neon PostgreSQL 16（`aws-ap-southeast-1`）+ Cloudflare R2（`APAC`）+ Grafana Cloud 免費層，架構預留 `production` 自訂網域與 CDN 切換。
2. **薄路由、厚領域模組**：所有 HTTP 端點位於 `src/app/api/`，商業邏輯、權限檢查與交易統一收斂在 `src/lib/`，前後端共用計價函式與型別。
3. **非阻塞外部整合**：Email 與 LINE 推播皆採失敗捕獲與結構化日誌降級，不阻塞主要詢價或確認交易。
4. **單一 Schema 來源（定案目標）**：導入 `drizzle-kit` 管理版本化 Schema Migration（`__drizzle_migrations`），將結構演進與種子資料（`db/02_seed_edm.sql`、`scripts/seed-staff.mjs`）徹底分離。
5. **雙環境隔離**：Terraform 透過本機 state 搭配 workspace（`staging` / `production`），`staging` 先綁定 `main` 分支部署，`production` 待正式上線時再啟用。

### 完整前後端系統架構

```mermaid
flowchart LR
  subgraph Client["瀏覽器端"]
    Cust["Customer（免登入）"]
    Staff["Staff（業主 /admin）"]
  end

  subgraph Vercel["Vercel · Next.js 15 (sin1)"]
    Pages["App Router Pages (RSC)"]
    API["API Route Handlers"]
    Lib["領域服務層 (src/lib/)"]
    DBMod["Drizzle ORM (src/db/)"]
    OTel["OTel NodeSDK + Pino"]
  end

  subgraph Data["資料與媒體層"]
    Neon[("Neon PostgreSQL 16\naws-ap-southeast-1")]
    R2["Cloudflare R2 (APAC)\n*.r2.dev 公開讀取"]
  end

  subgraph External["外部服務"]
    SMTP["Gmail SMTP (587)"]
    LINE["LINE Messaging API"]
    Grafana["Grafana Cloud\nOTLP Traces / Loki"]
  end

  Cust & Staff -->|HTTPS| Pages & API
  Cust & Staff -->|讀取商品圖| R2
  Pages --> Lib
  API --> Lib
  Lib --> DBMod -->|"Pooler (PG_POOL_MAX=5)"| Neon
  API -.->|非同步通知| SMTP & LINE
  OTel -.->|"OTLP HTTP + Basic Auth"| Grafana
```

---

## 2. Infra 架構

### 2.1 雲端資源拓撲（Terraform IaC）

雲端資源統一由 `infra/terraform/` 管理，透過 **Terraform workspace** 隔離 `staging` 與 `production` 的本機 state。

| 資源           | Provider                       | 目標設定（Staging）                                                   | Production 預留                                  | 依據                                     |
| -------------- | ------------------------------ | --------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------- |
| 應用程式主機   | `vercel/vercel ~> 2.0`         | Next.js framework、區域 `sin1`、綁定 `main` 分支、`*.vercel.app`      | 自訂網域（`shop.junying.tw`）、獨立分支/部署開關 | `infra/terraform/main.tf`、`vercel.json` |
| 關聯式資料庫   | `kislerdm/neon ~> 0.6`         | PostgreSQL 16、`aws-ap-southeast-1`、Pooler + Direct 雙連線           | 獨立 Neon 專案與備份策略                         | `infra/terraform/main.tf`                |
| 媒體物件儲存   | `cloudflare/cloudflare ~> 5.0` | Bucket 位置 `APAC`、啟用 `*.r2.dev` 公開讀取（零 egress）             | 自訂網域（`cdn.junying.tw`）+ CDN/WAF            | `infra/terraform/main.tf`                |
| Session 密鑰   | `hashicorp/random ~> 3.6`      | 32-byte hex 寫入 `ADMIN_SESSION_SECRET`（sensitive）                  | 每環境獨立產生                                   | `infra/terraform/main.tf`                |
| 通知與遙測變數 | Vercel Env Vars                | Gmail SMTP、測試 LINE Channel、Grafana Cloud OTLP（待補 Auth Header） | 正式信箱、正式 LINE OA（`@066bmnnh`）            | `infra/terraform/variables.tf`           |

> **註**：`next.config.ts` 同時啟用 `output: "standalone"` 與 `images.unoptimized: true`，並備有三階段 `Dockerfile`（Node 22 Alpine），保留未來搬遷至容器平台的彈性。

### 2.2 資料庫 Migration 與種子資料策略

**目標設計（取代既有手動 SQL 編號檔）：**

1. **Schema Migration（`drizzle-kit`）**：以 `src/db/schema.ts` 為單一事實來源，產出 `drizzle/` SQL 遷移檔並由 `__drizzle_migrations` 追蹤版本。
2. **Seed Data 分離**：`db/02_seed_edm.sql`（商品與期別目錄）與 `scripts/seed-staff.mjs`（業主帳號）改為獨立的 seed 流程，不混入 Schema migration。
3. **執行時機**：由 CI/CD 或開發者手動透過 Neon **Direct URL** 執行 `drizzle-kit migrate`；Vercel 僅負責 Build & Deploy，避免多個 Serverless 實例併發搶跑 DDL。

### 2.3 本地開發與可觀測性

`docker-compose.yml` 提供兩層環境：

- **預設層**：`postgres:16-alpine`（Port `5432`），掛載本地資料卷供開發與測試。
- **`observability` profile**（按需啟動）：`tempo`（`3200`/`4317`/`4318`）、`loki`（`3100`）、`prometheus`（`9090`）、`grafana`（`3001`）。

應用程式端透過 `src/instrumentation.ts` → `src/instrumentation.node.ts` 啟動 OpenTelemetry `NodeSDK`，掛載 HTTP 與 `pg` 自動追蹤；`src/lib/logger.ts` 在 Pino `mixin()` 注入 `trace_id` 與 `span_id`，讓日誌與追蹤可互相關聯。

**Staging 目標調整**：將 `staging` 接入 **Grafana Cloud 免費層**（OTLP Traces / Loki Logs），並於 `src/instrumentation.node.ts` 補齊 `OTEL_EXPORTER_OTLP_HEADERS` 解析以支援 Basic Auth。

### 2.4 CI/CD 管線（GitHub Actions）

`.github/workflows/ci.yml` 於每次 Push / PR 至 `main` 時觸發 4 個 Job：

| Job               | 驗證內容                                                                         | 依賴關係                                |
| ----------------- | -------------------------------------------------------------------------------- | --------------------------------------- |
| `static-and-unit` | Prettier 檢查、ESLint、`tsc --noEmit`、`vitest --project unit`                   | 獨立並行                                |
| `integration`     | 啟動 PG 16 容器 → 套用 Migration → `vitest --project integration`                | 獨立並行                                |
| `terraform`       | `terraform fmt -check -recursive`、`init -backend=false`、`validate`             | 獨立並行                                |
| `e2e`             | 啟動 PG 16 容器 → `next build` → Playwright Chromium（`OTEL_SDK_DISABLED=true`） | 等待 `static-and-unit` 與 `integration` |

---

## 3. 後端架構

### 3.1 分層責任

| 層級               | 路徑                                           | 職責                                                                                                                                                                                        |
| ------------------ | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API Route Handlers | `src/app/api/**`                               | 解析 HTTP 請求、驗證 Session、呼叫領域函式、回傳 JSON 與狀態碼                                                                                                                              |
| 領域服務層         | `src/lib/*.ts`                                 | 目錄查詢（`catalog.ts`、`product-detail.ts`）、報價生命週期（`quotes.ts`、`admin-quotes.ts`）、定價引擎（`quote-pricing.ts`）、後台認證（`admin-auth.ts`）、商品維護（`admin-products.ts`） |
| 通知整合層         | `src/lib/notifications/`                       | `quote-notifications.ts` 編排情境，`email.ts`（Nodemailer）與 `line.ts`（LINE Push API）各自負責傳輸與降級                                                                                  |
| 資料存取層         | `src/db/`                                      | `index.ts` 管理 `globalThis` 單例 `pg.Pool`（預設 `max=5`）；`schema.ts` 定義資料表與 Enum                                                                                                  |
| 可觀測性           | `src/instrumentation*.ts`、`src/lib/logger.ts` | OTel Trace 收集與 Pino 結構化 JSON Log                                                                                                                                                      |

### 3.2 API 端點清單

| 端點                               | 方法                 | 權限     | 責任                                                 |
| ---------------------------------- | -------------------- | -------- | ---------------------------------------------------- |
| `/api/products`                    | `GET`                | 公開     | 商品目錄篩選、搜尋與每頁 20 筆分頁                   |
| `/api/products/[slug]`             | `GET`                | 公開     | 取得單一商品詳情與所有規格變體                       |
| `/api/quotes`                      | `POST`               | 公開     | 建立客戶詢價單（後端重查 DB 價格建立快照）並觸發通知 |
| `/api/quotes/lookup`               | `POST`               | 公開     | 依單號 + 電話/Email 查詢對應 `shareToken`            |
| `/api/quotes/[shareToken]`         | `GET`                | 持 Token | 取得客戶可檢視之報價單明細                           |
| `/api/quotes/[shareToken]/confirm` | `POST`               | 持 Token | 客戶確認 `quoted` 報價單轉為 `accepted` 並觸發通知   |
| `/api/media/[...path]`             | `GET`                | 公開     | 本地開發圖片代理（防路徑穿越、快取 24 小時）         |
| `/api/admin/auth/login`            | `POST`               | 公開     | 驗證 `scrypt` 密碼並核發 HMAC Session Cookie         |
| `/api/admin/auth/logout`           | `POST`               | 公開     | 清除 Session Cookie                                  |
| `/api/admin/products` / `[id]`     | `GET`/`POST`/`PATCH` | Staff    | 商品列表查詢與主檔異動                               |
| `/api/admin/variants/[id]`         | `PATCH`              | Staff    | 更新 SKU 價格、狀態、庫存與備註                      |
| `/api/admin/quotes` / `[id]`       | `GET`/`PATCH`        | Staff    | 報價單查詢與編輯；轉為 `quoted` 時寄發正式報價信     |

### 3.3 核心資料模型（ER）

```mermaid
erDiagram
  categories ||--o{ products : "categorizes"
  products ||--o{ product_variants : "has"
  products ||--o{ product_media : "displays"
  catalog_editions ||--o{ catalog_items : "contains"
  product_variants ||--o{ catalog_items : "listed_in"
  customers ||--o{ quotes : "requests"
  quotes ||--o{ quote_items : "includes"
  product_variants ||--o{ quote_items : "snapshots"
  products }o--o{ tags : "product_tags"
  products }o--o{ categories : "product_categories"
```

完整欄位定義位於 `src/db/schema.ts`，涵蓋 12 張核心表 + `staff_users`（另含 `product_categories`、`product_tags` 關聯表）：

- **商品域**：`categories`、`tags`、`products`、`product_categories`、`product_tags`、`product_variants`、`product_media`、`catalog_editions`、`catalog_items`
- **交易域**：`customers`、`quotes`、`quote_items`（保存價格、名稱、SKU、單位與折扣資格快照）
- **管理域**：`staff_users`（單人業主帳號，不設多業務員指派）

### 3.4 報價單狀態機與通知觸發

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> submitted: 客戶送出詢價（雙邊 Email + LINE 推播）
  submitted --> quoted: 業主完成報價（客戶 Email）
  quoted --> accepted: 客戶自助確認或業主手動標記（雙邊 Email + LINE 推播）
  submitted --> cancelled: 取消
  quoted --> expired: 超過效期
  quoted --> cancelled: 取消
  accepted --> [*]
```

---

## 4. 前端架構

前端採用 **Next.js 15 App Router + React 19 + Tailwind CSS v4**。資料讀取優先在 Server Components 完成，僅將瀏覽器狀態與互動區域標記為 `"use client"`。

### 4.1 頁面路由與渲染邊界

| 路由                   | 渲染模式                      | 權限     | 功能說明                                                            |
| ---------------------- | ----------------------------- | -------- | ------------------------------------------------------------------- |
| `/`                    | Dynamic SSR (`force-dynamic`) | 公開     | 商品目錄（Variant A）、期別頁籤、分類樹、標籤篩選、分頁（20 筆/頁） |
| `/products/[slug]`     | Dynamic SSR (`force-dynamic`) | 公開     | 商品大圖、規格表、多 SKU 選擇、注意事項與加入詢價                   |
| `/quotes/[shareToken]` | Dynamic SSR (`force-dynamic`) | 持 Token | 專屬報價單檢視、8 欄正式訂購單 `@media print` 列印 PDF、確認成單    |
| `/admin`               | Server Redirect               | Staff    | 未登入導向 `/admin/login`；已登入導向 `/admin/quotes`               |
| `/admin/login`         | SSR + Client Form             | 公開     | 業主登入頁面                                                        |
| `/admin/quotes`        | Dynamic SSR                   | Staff    | 詢價／報價單列表與狀態篩選                                          |
| `/admin/quotes/[id]`   | SSR + Client Editor           | Staff    | 補價、加價、運費、效期、備註編輯與發佈報價                          |
| `/admin/products`      | SSR + Client Table            | Staff    | 商品與 SKU 上下架、改價與狀態管理                                   |

### 4.2 全域狀態與元件分類

`RootLayout`（`src/app/layout.tsx`）以 `QuoteCartProvider` 包覆全站，並於掛載完成 hydration 後與 `localStorage`（鍵名 `cy_quote_draft_v1`）雙向同步，同時直接重用 `src/lib/quote-pricing.ts` 即時計算滿額折扣與提醒。

| 分類           | 元件（`src/components/`）                                                 | 職責                                        |
| -------------- | ------------------------------------------------------------------------- | ------------------------------------------- |
| 目錄與導流     | `CatalogSearchForm`、`ProductDetailView`、`LineOfficialCard`              | 關鍵字搜尋、規格切換與 LINE OA QR/按鈕      |
| 詢價購物車     | `QuoteCartProvider`、`QuoteCartButton`、`AddToQuoteButton`、`QuoteDrawer` | 跨頁草稿管理、客製備註、即時滿額試算與送單  |
| 客戶查詢與報價 | `QuoteLookupButton`、`PublicQuoteView`                                    | 單號查進度彈窗、報價單檢視、列印 PDF 與確認 |
| 業主後台       | `AdminHeader`、`AdminLoginForm`、`AdminQuoteEditor`、`AdminProductsTable` | 後台導覽、認證、報價編輯與商品 SKU 維護     |

---

## 5. 安全、非功能需求與已知風險

- **認證安全**：密碼採 `crypto.scryptSync` + 16-byte 隨機鹽雜湊；驗證使用 `crypto.timingSafeEqual`；Session Cookie 為 `HttpOnly`、`SameSite=Lax`、`Secure`（production），簽章演算法為 HMAC-SHA256，效期 7 天。
- **防爬蟲索引**：當 `ROBOTS_DISALLOW_ALL=true`（staging 預設），`/robots.txt` 回傳 `Disallow: /` 且全站輸出 `noindex, nofollow`。
- **防路徑穿越**：`/api/media/[...path]` 驗證每個路徑片段並確認解析後路徑仍在 `MEDIA_LOCAL_ROOT` 範圍內。
- **Serverless 連線保護**：`PG_POOL_MAX=5`、`PG_POOL_IDLE_TIMEOUT_MS=10000` 搭配 Neon Pooler，避免連線數耗盡。
- **防篡改定價**：客戶送出詢價時，後端強制重新查詢 DB 最新價格並建立 snapshot，不信任前端傳入金額。
- **已知風險（R2 圖片同步）**：現行 `scripts/sync-r2-media.mjs` 直接同步整個本機 `駿英EDM` 資料夾，有將 PDF / JSON / CSV 一併上傳公開 R2 的風險；實作階段需改為白名單副檔名或僅同步 `cropped_images/`。

---

## 6. 與既有 ADR 演進關係

既有 ADR 保留歷史脈絡不予刪除；下列項目以本文件與後續實作為準：

| 文件                                                                | 既有紀錄                                  | 現行/定案變化                                                                                                  |
| ------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| [ADR-001](./ADR-001-database-schema.md)                             | 3 期 EDM（2,730 筆）                      | 邏輯不變；本地已匯入 4 期 EDM（含 `2027_01`，3,480 筆 `catalog_items`）                                        |
| [ADR-002](./ADR-002-database-setup-and-etl.md)                      | 3 期 ETL 驗證數據                         | 新增 `2027_01` 目錄；後續改採 Schema Migration 與 Seed 分離                                                    |
| [ADR-0003](./adr/0003-external-media-storage.md)                    | 外部目錄 + `MEDIA_BASE_URL` 切換 R2       | 維持不變（staging 使用 `*.r2.dev`）                                                                            |
| [ADR-0004](./adr/0004-nextjs-monolith-and-grafana-observability.md) | Docker 自建部署 + 自建 Grafana Stack      | 雲端定案為 Vercel (`sin1`) + Neon + R2 + **Grafana Cloud 免費層**（本地仍保留 Docker + Observability profile） |
| [ADR-0005](./adr/0005-drizzle-orm-and-mvp-architecture.md)          | SQL-first 手動編號檔；MVP 不串接 LINE API | 改為導入 **`drizzle-kit` migration**，且 V1 已納入 Email + LINE Messaging API 雙通道通知                       |
