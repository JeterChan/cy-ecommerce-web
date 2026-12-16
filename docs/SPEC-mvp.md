## Problem Statement

駿英企業社目前透過紙本與 PDF EDM（涵蓋 `2026 春節`、`2025 聖誕節`、`2026.09 綜合` 等多期目錄，共計 2,636 個獨立 `Variant`）展示商品，並仰賴 `Customer` 透過 LINE 官方帳號（`@066bmnnh`）人工截圖或口頭詢價。這個流程造成以下痛點：

1. **找貨與查價耗時**：`Customer`（尤其是公家機關、學校與企業採購）難以跨多期 `Catalog Edition` 快速搜尋貨號（如 `KM-0846`、`A-04`）或依分類、出清與隨機出貨條件篩選商品。
2. **滿額折扣與運費規則容易算錯**：採購湊滿 1 萬（96 折）至 12 萬（8 折）門檻時，無法即時辨別哪些屬於 `Discount-Ineligible Variant`（電子產品、擴音機、垃圾子車、單價 ≥ 10,000 元），也容易忽略 `Oversize Variant`（長+寬+高 > 150cm 轉運費）與 `Unpriced Variant`（未標價出清品）。
3. **報價與確認流程仰賴大量人工作業**：家庭式小公司由單一 `Staff` 操作，從整理詢價清單、補上出清品單價、產出公家機關核銷用正式報價單，到追蹤 `Customer` 是否已確認報價以便開始製作或出貨，缺乏統一的 `Quote` 系統紀錄。

## Solution

建置一套以 PostgreSQL 為核心、Next.js 全端一體運作的 B2B 商品目錄與詢價／報價系統：

- **`Customer` 前台**：採用經過 Prototype 驗證的 Variant A 版型，提供頂部貨號／品名即時模糊搜尋、`Catalog Edition` 期別切換、左側樹狀分類與標籤篩選、每頁 20 筆分頁的商品卡片格線，以及右側滑出式詢價車（`Quote` 草稿），即時試算預估滿額折數並揭露 `Unpriced Variant` 與 `Oversize Variant` 提醒，免登入即可送出詢價。
- **專屬報價單檢視頁**：每張 `Quote` 具備不可猜測的專屬分享連結（`share_token`），`Staff` 可直接貼至 LINE 官方帳號提供給 `Customer`；`Customer` 免登入即可檢視正式報價、一鍵列印／下載 PDF（供公司與公家機關簽核請款）、一鍵複製 LINE 摘要，或線上點擊確認報價。
- **`Staff` 後台（`/admin`）**：提供單人業主帳密登入，集中處理所有 `Quote`（填寫 `Unpriced Variant` 單價、加上印字等客製加價、調整運費與滿額折數、設定報價效期、手動標記客戶於 LINE 口頭確認之 `accepted` 狀態），並管理 `Product`／`Variant` 上下架與改價。

## User Stories

### 前台商品瀏覽、搜尋與篩選
1. As a Customer, I want to search Products and Variants by exact or partial `sku_code` or Traditional Chinese name in the top search bar, so that I can quickly find an item I saw in a paper or PDF EDM.
2. As a Customer, I want to switch between Catalog Editions (`2026 春節`, `2025 聖誕節`, `2026.09 綜合`, or All), so that I can browse seasonal items or view the entire catalog at once.
3. As a Customer, I want to filter Products by a hierarchical Category tree on the left sidebar with item counts per Category, so that I can narrow down large product lines efficiently.
4. As a Customer, I want to combine attribute Tag filters (such as `售完為止`, `隨機出貨`, `台灣製造`, `新品上市`, and `Unpriced Variant`), so that I can immediately spot clearance deals or Taiwan-made items.
5. As a Customer, I want the catalog grid to paginate with exactly 20 Products per page and display total matching count and page controls, so that large categories remain fast and easy to browse.
6. As a Customer, I want filter, search, Catalog Edition, and page selections to sync with the URL query parameters, so that I can share a filtered catalog view with my colleagues or reload without losing my place.
7. As a Customer, I want to view cropped high-resolution Media Assets on every Product card along with `sku_code`, `Catalog Edition` page reference, price/unit (or a clear「需詢價」badge for Unpriced Variants), and status badges (`售完為止`), so that I can evaluate items at a glance.
8. As a Customer, I want to open a Product detail page to inspect full `specs_text`, structured attributes (dimensions, voltage, material), fulfillment notices (`is_random_style`, `is_made_to_order`, `Oversize Variant` notice), all Media Assets, and all selectable Variants, so that I know every specification before requesting a Quote.

### 詢價車（Quote Draft）與滿額試算
9. As a Customer, I want to add any active or clearance Variant with a chosen quantity (respecting `min_order_qty`) to my Quote draft from either the catalog card or the Product detail page, so that I can assemble a wholesale inquiry list.
10. As a Customer, I want my Quote draft to persist in the browser across page reloads and navigation, so that I do not lose my selected items while browsing multiple Categories or Catalog Editions.
11. As a Customer, I want to open a slide-over Quote drawer from any storefront page to adjust item quantities, enter per-item custom requests (such as voltage `110V`/`220V`, color preference, or ribbon printing text), or remove items, so that I can refine my request before submitting.
12. As a Customer, I want the Quote drawer to automatically split subtotals into Discount-Eligible vs Discount-Ineligible Variants and display the estimated tiered discount rate (96折 / 92折 / 88折 / 84折 / 8折) plus how much more is needed to reach the next tier, so that I can optimize my procurement budget.
13. As a Customer, I want the Quote drawer to display prominent warnings whenever my draft contains an Unpriced Variant or an Oversize Variant (>150cm L+W+H), explicitly stating that the final amount and freight fee will be confirmed by Staff in the formal Quote, so that there are no pricing surprises.
14. As a Customer, I want to submit my Quote without registering or logging in by filling in my Customer type (`individual` / `company` / `government`), contact name, phone/LINE ID, optional company/agency name, `tax_id`, invoice title, shipping address, preferred payment method, and general notes, so that submitting an inquiry is as frictionless as messaging on LINE.
15. As a Customer, I want to receive a confirmation page with my `quote_number`, a one-click LINE summary copy button, and my private Quote link (`share_token`) immediately after submitting, so that I can easily follow up with the owner on LINE (`@066bmnnh`).

### 專屬報價單檢視、PDF 列印與雙軌確認
16. As a Customer, I want to open my private Quote link (`share_token`) without logging in to see the latest formal Quote status (`submitted`, `quoted`, `accepted`, `expired`, `cancelled`), itemized unit prices, addon fees, discount breakdown, shipping fee, payment method, and `valid_until` expiry date, so that I can review the owner's official offer.
17. As a Customer, I want to print or download a cleanly formatted formal PDF Quote (showing 駿英企業社 header info, Customer company/agency & `tax_id`, itemized table, subtotal/discount/shipping/total, and validity date) directly from the Quote page, so that my company or government agency can process internal procurement approval.
18. As a Customer, I want to copy a concise text summary of the Quote (including `quote_number`, item list, total, and link) with one click for LINE, so that I can paste it directly into LINE chat with the owner.
19. As a Customer, I want to click a「確認此報價單」button on a `quoted` Quote page (before its `valid_until` date) to transition the Quote to `accepted`, so that the owner knows they can begin production or shipping.

### 業主後台（`/admin`）與報價／商品管理
20. As Staff, I want to sign in to `/admin` with my email and password using a secure session cookie, so that only the owner can view Customer inquiries and modify Quotes or catalog pricing.
21. As Staff, I want to view a list of all Quotes filterable by status (`submitted`, `quoted`, `accepted`, `expired`, `cancelled`) and searchable by `quote_number`, company name, contact name, or phone, so that I can prioritize pending inquiries.
22. As Staff, I want to edit a Quote's line items—filling in `unit_price` for Unpriced Variants, entering per-item `addon_fee` (such as custom ribbon printing), adjusting quantities, setting `discount_rate`/`discount_amount`, `shipping_fee`, `extra_fee`, `payment_method`, `valid_until`, and `internal_notes`—so that I can produce an accurate formal Quote.
23. As Staff, I want to publish a formal Quote (transitioning status from `submitted` to `quoted` and recording `quoted_at`) and immediately copy its `share_token` link or LINE summary text, so that I can send the formal Quote to the Customer on LINE.
24. As Staff, I want to manually mark a `quoted` Quote as `accepted` (recording `accepted_at`) when a Customer confirms verbally via LINE or phone, and also cancel or mark Quotes as expired when needed, so that the Quote status always reflects real-world business state.
25. As Staff, I want to search and manage Products and Variants in `/admin`—toggling `is_active`, updating `status` (`active` / `out_of_stock` / `clearance` / `discontinued`), updating `sale_price`, `list_price`, `is_discount_eligible`, and `notes`—so that I can keep the catalog accurate without touching SQL.
26. As Staff, I want all HTTP requests, server renders, and PostgreSQL queries to emit structured logs and OpenTelemetry traces/metrics to our Grafana Stack, so that I can diagnose slow queries or errors once deployed.

## Implementation Decisions

- **Full-Stack Architecture & Containerization (ADR-0004)**：採用 Next.js（App Router + TypeScript + Tailwind CSS）全端一體架構，並以標準 Docker 容器化（Dockerfile + Docker Compose）支援地端 VPS 或雲端部署。
- **Database Access Layer (ADR-0005)**：採用 Drizzle ORM 搭配 `node-postgres (pg)` 連線既有 PostgreSQL 16 資料庫，完整對齊 SQL-first Schema（含 `JSONB`、`GENERATED ALWAYS AS`、`pg_trgm` 模糊索引與 `SMALLINT[4]`），不引入破壞既有 DDL 的自動覆蓋遷移。
- **Schema Extensions Already Applied**：保留既有 12 張核心資料表，並已透過 Migration 03 新增 `staff_users`（單人業主登入帳號，不於 `quotes` 增設 `assigned_staff_id`）與 `quotes.share_token`（48 字元隨機 hex 唯一索引，用於免登入專屬報價連結）。
- **Media Asset Serving (ADR-0003)**：圖片不納入 Git；開發期透過應用程式路由或掛載目錄從本機裁切圖資料夾提供 `/media/...`，並以 `MEDIA_BASE_URL` 環境變數抽象化，上線時無痛切換至 Cloudflare R2 / S3。
- **Catalog Front-End Layout & Pagination (ADR-0005)**：依 UI Prototype 實測採用 Variant A（頂部貨號／品名搜尋 ＋ `Catalog Edition` 分頁 ＋ 左側分類樹與屬性篩選 ＋ 商品卡片格線 ＋ 右側滑出式詢價車），列表固定採 **每頁 20 筆** 分頁（URL 查詢參數驅動 `q`, `edition`, `category`, `tags`, `page`）。
- **Tiered Discount & Quote Calculation Logic（來自 Prototype 驗證之核心規則）**：
  - 僅對 `is_discount_eligible = true` 且 `sale_price != null` 之品項累計滿額折數；`Unpriced Variant` 與 `Oversize Variant` 獨立標記提醒。
  - 核心階梯規則（與 Prototype 驗證一致）：
    ```ts
    const DISCOUNT_TIERS = [
      { min: 120_000, rate: 0.80, label: "8折" },
      { min:  80_000, rate: 0.84, label: "84折" },
      { min:  40_000, rate: 0.88, label: "88折" },
      { min:  20_000, rate: 0.92, label: "92折" },
      { min:  10_000, rate: 0.96, label: "96折" },
    ] as const;
    ```
  - 送出詢價時由後端重新自資料庫讀取最新 `Variant` 資料建立快照（`sku_code_snapshot`、`product_name_snapshot`、`unit_price` 等），不信任瀏覽器端傳入的單價。
- **Quote Lifecycle & Dual-Track Confirmation (ADR-0005)**：
  - 合法狀態流轉：`submitted → quoted → accepted`、`submitted|quoted → cancelled`、`quoted → expired`；其中 `quoted → accepted` 支援 `Customer` 透過 `share_token` 頁面自助確認，或 `Staff` 於 `/admin` 手動標記確認。
  - 報價單 PDF 採用專屬列印樣式（`@media print` A4 正式報價單排版，支援瀏覽器直接列印或另存 PDF），免除後端跑 Headless Chromium 的沉重資源消耗。
- **Staff Authentication**：`/admin` 採用 `staff_users` 搭配安全密碼雜湊（scrypt / argon2）與 `HttpOnly`、`SameSite=Lax` 簽章 Session Cookie；所有 `/api/admin/*` 端點皆於伺服器端驗證 Session。
- **Observability (ADR-0004)**：透過 Next.js 原生 Instrumentation 掛載 OpenTelemetry SDK（HTTP + `pg` instrumentation）與 `pino` 結構化 JSON Log（注入 `trace_id`），以 OTLP 匯出至 Grafana Stack（Tempo / Loki / Prometheus / Grafana），Docker Compose 提供選配的 `observability` profile 供本地驗證。

## Testing Decisions

- **Testing Philosophy**：所有測試皆以「外部可觀察行為」為驗證目標（輸入請求／操作 → 驗證回應、資料庫狀態與畫面結果），不測試內部私有函式實作細節，亦不 mock Drizzle 或 PostgreSQL 查詢。
- **Seam 1 — HTTP API & Domain Service Integration Tests（Vitest + 真實 PostgreSQL 測試庫）**：
  - 涵蓋模組：目錄查詢與分頁（`q` / `edition` / `category` / `tags` / 每頁 20 筆）、滿額折扣與超材／未標價計算引擎、訪客送出 `Quote`（驗證快照與防竄改單價）、`Quote` 雙軌確認與非法狀態轉換、`Staff` 登入與未授權 `401` 防護、後台改價與上下架。
- **Seam 2 — Browser E2E Smoke Tests（Playwright）**：
  - 涵蓋 3 條核心端到端旅程：(1) `Customer` 搜尋／翻頁並送出含 `Unpriced Variant` 之 `Quote`；(2) `Staff` 登入 `/admin` 補價、加運費並送出正式報價；(3) `Customer` 開啟 `share_token` 頁面確認 PDF 排版、複製 LINE 摘要並點擊確認報價。
- **Prior Art**：本專案為全新建立之應用，尚無既有測試套件；上述兩個接縫將成為專案標準測試基線。

## Out of Scope

- **線上金流結帳與自動開立電子發票串接**：維持 B2B 詢價／報價模式，付款仍沿用貨到付款、貨到再劃撥、電匯或支票。
- **`Customer` 會員註冊、登入與歷史報價專區**：留待第二版（V2），MVP 全面採用免登入詢價 ＋ `share_token` 連結。
- **多角色後台權限（RBAC）與多業務員指派**：依家庭式單人業主需求刻意排除。
- **ERP 嚴格庫存扣減與庫存異動流水表**：MVP 僅維護輕量狀態（`active` / `out_of_stock` / `clearance` / `discontinued`）與可空 `stock_qty`。
- **LINE Official Account Webhook 自動推播串接**：MVP 採一鍵複製 LINE 報價摘要與專屬連結由業主貼上，不串接 LINE Messaging API。
- **Variant B（批發表格）與 Variant C（互動 EDM 翻頁熱區）前台模式**：MVP 僅實作已定案的 Variant A。

## Further Notes

- 原始拋棄式 UI Prototype 保留於專案中供設計參考，正式實作 Next.js 頁面時不直接沿用其程式碼，而依本規格重新以 TypeScript + Tailwind + Drizzle 實作。
- 現有資料庫已包含三份 EDM 共 2,636 筆 `Product`／`Variant` 與 2,730 筆 `catalog_items` 實測資料，開發與測試可直接驗證真實資料密度與邊界案例（315 筆超材品、30 筆未標價品、166 筆出清品、119 筆不適用滿額折扣品）。
