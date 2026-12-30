# cy-ecommerce-web 測試計劃與程式碼品質規範

本文件統整 `cy-ecommerce-web`（Next.js 15 + TypeScript + Drizzle ORM + PostgreSQL 16）之 **Unit / Integration / E2E 三層測試架構** 與 **Linter / Formatter / CI 品質閘道** 規劃。

---

## 1. 現況盤點與缺口摘要

| 層級 / 項目            | 現況                                                                          |      檔案數 / 用例數       | 主要缺口                                                                                           |
| :--------------------- | :---------------------------------------------------------------------------- | :------------------------: | :------------------------------------------------------------------------------------------------- |
| **Unit Tests**         | 與 DB 測試混在 `npm test`（`src/**/*.test.ts`）                               | 8 檔（29 cases）+ 1 混合檔 | 無法脫離 PostgreSQL 單獨執行；缺少前端購物車狀態與通知邊界測試；無覆蓋率報告                       |
| **Integration Tests**  | Vitest 直連 `cy_ecommerce_test`（`fileParallelism: false`）                   |      6 檔（17 cases）      | **15 個 API Route 中有 14 個缺乏路由層測試**；缺少非法狀態機轉換與錯誤碼驗證                       |
| **E2E Tests**          | Playwright（[`e2e/quote-lifecycle.spec.ts`](../e2e/quote-lifecycle.spec.ts)） |   1 檔（3 serial cases）   | 僅覆蓋 1 條主流程；直連開發庫 `cy_ecommerce`；缺少商品頁、後台權限／商品管理、異常流程與行動版驗證 |
| **Typecheck**          | `npm run typecheck`（`tsc --noEmit`）                                         |   已啟用 `strict: true`    | 未接入 CI                                                                                          |
| **Linter / Formatter** | ESLint 9 + Prettier + Tailwind 排序插件 + Husky（Phase 1 導入）               |             —              | 詳見第 6 節                                                                                        |
| **CI Pipeline**        | 尚未建立                                                                      |             0              | 無 `.github/workflows/`，PR 合併前無自動把關                                                       |

### 現有測試清冊

- **純單元測試（無 DB 相依）**：
  - [`src/lib/quote-pricing.test.ts`](../src/lib/quote-pricing.test.ts)（滿額階梯折扣、不適用折扣排除、未標價／超材標記）
  - [`src/db/index.test.ts`](../src/db/index.test.ts)（PG 連線池 Serverless 預設值與環境變數覆寫）
  - [`src/instrumentation.node.test.ts`](../src/instrumentation.node.test.ts)（OTel 無端點靜默降級與 URL 正規化）
  - [`src/lib/logger.test.ts`](../src/lib/logger.test.ts)（Pino JSON 結構化日誌與 `trace_id` 注入）
  - [`src/app/robots.test.ts`](../src/app/robots.test.ts)（`ROBOTS_DISALLOW_ALL` 測試站防收錄開關）
  - [`src/lib/cloud-init.test.ts`](../src/lib/cloud-init.test.ts)（SQL 遷移順序、DB init 與 R2 同步設定解析）
  - [`src/lib/notifications/quote-notifications.test.ts`](../src/lib/notifications/quote-notifications.test.ts)（SMTP 降級、LINE 推播、錯誤吞嚥保護）
  - [`src/app/api/media/[...path]/route.test.ts`](../src/app/api/media/%5B...path%5D/route.test.ts)（本地媒體路由 JPEG、404、Path Traversal 400）
- **PostgreSQL 整合測試（需 `TEST_DATABASE_URL`）**：
  - [`src/lib/admin-auth.test.ts`](../src/lib/admin-auth.test.ts)（混合純密碼／Token 單元測試與 DB 登入驗證）
  - [`src/lib/catalog.test.ts`](../src/lib/catalog.test.ts)（目錄 20 筆分頁、搜尋、期別／分類樹／標籤／未標價篩選）
  - [`src/lib/product-detail.test.ts`](../src/lib/product-detail.test.ts)（商品詳情、多規格、媒體、超材旗標）
  - [`src/lib/quotes.test.ts`](../src/lib/quotes.test.ts)（防竄改單價快照、檢核、分享頁遮罩 `internalNotes`、客戶確認、單號查詢）
  - [`src/lib/admin-quotes.test.ts`](../src/lib/admin-quotes.test.ts)（後台列表篩選、補價與狀態切換）
  - [`src/lib/admin-products.test.ts`](../src/lib/admin-products.test.ts)（後台搜尋、上下架與改價即時反映）

---

## 2. 整體測試金字塔與品質閘道架構

```mermaid
flowchart TD
    A["靜態品質閘道 (每次存檔 / Pre-commit / PR)"] --> B["Unit Tests (Vitest, 無 DB, < 5s)"]
    B --> C["Integration Tests (Vitest + PostgreSQL 16, ~15-30s)"]
    C --> D["E2E Tests (Playwright + Next.js Build + Test DB, ~1-2m)"]

    A1["Prettier (排版 + Tailwind 排序)"] --- A
    A2["ESLint 9 (Next.js / React / TS / A11y)"] --- A
    A3["TypeScript (tsc --noEmit)"] --- A
```

### 測試檔案命名與分層約定

透過 Vitest `projects` 分離「免資料庫快速單元測試」與「PostgreSQL 整合測試」：

| 層級            | 檔案命名規則                                       | 執行環境                                                                   | 執行指令                   |
| :-------------- | :------------------------------------------------- | :------------------------------------------------------------------------- | :------------------------- |
| **Unit**        | `src/**/*.test.ts`（排除 `*.integration.test.ts`） | Node（DOM 元件視需要用 `jsdom`），**禁止連線 DB**                          | `npm run test:unit`        |
| **Integration** | `src/**/*.integration.test.ts`                     | Node + 真實 PostgreSQL 16（`TEST_DATABASE_URL`），`fileParallelism: false` | `npm run test:integration` |
| **E2E**         | `e2e/**/*.spec.ts`                                 | Playwright Chromium + `next start` + 獨立 E2E DB                           | `npm run test:e2e`         |

---

## 3. Unit Tests（單元測試）計劃

### 原則

- **零外部相依**：不連資料庫、不發真實網路請求；可平行執行（`fileParallelism: true`）。
- **驗證純邏輯與邊界條件**：金額計算、狀態 reducer、驗證器、安全性解析、組態正規化。

### 拆分與補齊項目

| 模組 / 檔案                                                                                                           | 類型           | 應補齊的測試重點                                                                                                                                                                                         | 優先級 |
| :-------------------------------------------------------------------------------------------------------------------- | :------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----: |
| [`src/lib/admin-auth.ts`](../src/lib/admin-auth.ts)                                                                   | 拆分現有       | 將 `hashPassword`、`verifyPassword`、`createSessionToken`、`verifySessionToken`、`requireAdminApiSession` 拆出至純單元測試，不觸發 DB 連線                                                               |   P0   |
| [`src/lib/quote-pricing.ts`](../src/lib/quote-pricing.ts)                                                             | 補強           | 邊界金額（`9,999` / `10,000` / `149,999` / `150,000`）、小數四捨五入、空清單、`quantity = 0` 或負數防呆、`addonFee`／`shippingFee`／`extraFee` 組合                                                      |   P0   |
| [`src/components/QuoteCartProvider.tsx`](../src/components/QuoteCartProvider.tsx)                                     | 新增           | 抽離純函式 reducer（或以 `jsdom` + Testing Library 測試）：`addItem` 合併重複 `variantId`、強制不低於 `minOrderQty`、`updateCustomRequest`、`removeItem`、`clearCart`、損毀 `localStorage` JSON 降級復原 |   P1   |
| [`src/lib/notifications/email.ts`](../src/lib/notifications/email.ts) & [`line.ts`](../src/lib/notifications/line.ts) | 補強           | 客戶輸入含 HTML 特殊字元（`<script>`、`&`）之跳脫防 XSS、SMTP 欄位部分缺漏降級、LINE API 回傳 `400`/`500` 時回報結構與不拋錯                                                                             |   P1   |
| [`src/lib/company.ts`](../src/lib/company.ts)                                                                         | 新增           | `NEXT_PUBLIC_LINE_OA_ID`、`NEXT_PUBLIC_LINE_OA_URL` 環境變數預設值與覆寫行為                                                                                                                             |   P2   |
| [`scripts/import_edm.py`](../scripts/import_edm.py)                                                                   | 選配（pytest） | 價格／單位／`INELIGIBLE_RE` 正規表示式清洗與跨期 SKU 合併邏輯                                                                                                                                            |   P2   |

### 覆蓋率目標（`@vitest/coverage-v8`）

- `src/lib/**` 核心領域邏輯：**Statements / Branches ≥ 80%**（其中 `quote-pricing.ts` 與 `admin-auth.ts` 目標 ≥ 95%）。

---

## 4. Integration Tests（整合測試）計劃

### 原則

- **不 Mock Drizzle / PostgreSQL**：遵循 [`docs/SPEC-mvp.md`](./SPEC-mvp.md) 規範，全部對真實 PostgreSQL 16 測試庫（`cy_ecommerce_test`）執行，每次測試前透過 `TRUNCATE ... CASCADE` 或獨立資料隔離。
- **補齊 HTTP API Route 接縫**：直接呼叫 Next.js App Router `GET`/`POST`/`PATCH` handler（傳入 `NextRequest`），驗證 HTTP Status、JSON Schema、Cookie Flag 與外部通知（Email/LINE 可於 transport 層 stub 以免實際寄信）。

### 4.1 資料庫初始化與 Schema 遷移驗證

- 針對空測試庫依序套用 `db/01_schema.sql` → `db/02_seed_edm.sql`（或最小測試 fixture）→ `db/03_staff_and_quote_token.sql` → `db/04_order_form_fields.sql`，確認無語法錯誤且所有索引與 `GENERATED ALWAYS AS` 欄位正常。

### 4.2 Domain Service 整合測試補強（DB 層）

| 模組                                                        | 應補齊案例                                                                                                                                                                                                            | 優先級 |
| :---------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----: |
| [`src/lib/quotes.ts`](../src/lib/quotes.ts)                 | 狀態機負向測試：`submitted` 不可被客戶直接確認、`accepted`/`cancelled`/`expired` 不可重複確認；`valid_until` 過期邊界；`lookup` 電話格式正規化與查無資料回傳 `null`；停用商品／已下架規格禁止送單                     |   P0   |
| [`src/lib/admin-quotes.ts`](../src/lib/admin-quotes.ts)     | 非法狀態流轉（如 `cancelled → quoted`、`accepted → submitted`）拋出 `QuoteStateError`；`addon_fee` / `shipping_fee` / `extra_fee` 與手動覆寫 `discount_rate` 計算正確性；`quoted_at` / `accepted_at` 時間戳不可誤覆蓋 |   P0   |
| [`src/lib/admin-products.ts`](../src/lib/admin-products.ts) | 不存在的 `productId`/`variantId` 回傳錯誤；無效 `status` 枚舉、負數價格檢核；改價後對「已送出之歷史 Quote 快照」**不得產生回溯影響**                                                                                  |   P1   |
| [`src/lib/catalog.ts`](../src/lib/catalog.ts)               | 多條件交集查詢（`q` + `edition` + `category` + `tags` + `unpriced`）；超出總頁數與非法 `page` 防呆；`pg_trgm` 中英文混合模糊搜尋                                                                                      |   P1   |

### 4.3 HTTP API Route Handler 整合測試

| 端點                                                                                          | 驗證重點                                                                                                           | 優先級 |
| :-------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------- | :----: |
| `POST /api/admin/auth/login` & `logout`                                                       | 正確帳密回傳 200 並設定 `HttpOnly`、`SameSite=Lax` Cookie；錯密碼 401；無效 JSON 400；登出清除 Cookie              |   P0   |
| `POST /api/quotes`                                                                            | 成功建立 201、觸發 `notifyQuoteSubmitted`；無效 JSON 400；`QuoteValidationError` 映射 400                          |   P0   |
| `GET /api/quotes/[shareToken]` & `POST .../confirm`                                           | 有效 token 回 200 且不含 `internalNotes`；無效 token 404；確認成功 200 並觸發通知；非法狀態 409                    |   P0   |
| `POST /api/quotes/lookup`                                                                     | 單號＋手機／市話／Email 驗證通過回傳 `shareToken`；不符回 404；缺欄回 400                                          |   P0   |
| `GET /api/admin/quotes` & `GET/PATCH /api/admin/quotes/[id]`                                  | 未帶 Cookie 皆回 401；PATCH 轉為 `quoted` 時觸發 `notifyQuoteQuoted`，僅儲存草稿時不重複寄信；錯誤映射 400/404/409 |   P0   |
| `GET /api/admin/products`、`PATCH /api/admin/products/[id]`、`PATCH /api/admin/variants/[id]` | 未授權 401；合法更新 200；無效欄位 400；找不到資源 404                                                             |   P1   |
| `GET /api/products` & `GET /api/products/[slug]`                                              | 查詢參數透傳、20 筆分頁回傳格式、停用或不存在 slug 回 404                                                          |   P1   |

---

## 5. E2E Tests（端到端瀏覽器測試）計劃

### 環境隔離與穩定性強化（[`playwright.config.ts`](../playwright.config.ts)）

1. **資料庫隔離**：E2E 的 `webServer` 透過 `DATABASE_URL` 指向獨立測試資料庫（如 `cy_ecommerce_e2e`），避免污染開發庫 `cy_ecommerce`。
2. **失敗診斷證據**：啟用 `screenshot: "only-on-failure"`、`trace: "on-first-retry"`、`video: "retain-on-failure"`，CI 環境設定 `retries: process.env.CI ? 1 : 0`。
3. **測試資料防污染**：測試資料使用固定前綴並於 `afterAll`／`globalTeardown` 清理。

### E2E 測試旅程矩陣

| 測試檔                                        | 覆蓋旅程                                 | 驗收重點                                                                                                                   | 優先級 |
| :-------------------------------------------- | :--------------------------------------- | :------------------------------------------------------------------------------------------------------------------------- | :----: |
| `e2e/quote-lifecycle.spec.ts`（既有，補強）   | 完整詢價 → 後台補價報價 → 客戶查詢與確認 | 保留既有 3 步驟，改用隔離 DB 並補驗證列印模式（`page.emulateMedia({ media: "print" })`）隱藏操作按鈕                       |   P0   |
| `e2e/catalog-and-product.spec.ts`（新增）     | 商品搜尋、篩選、詳情頁與詢價車持久化     | 貨號／品名搜尋 + 期別 + 分類樹 + 標籤篩選與 URL 同步；商品頁切換規格、超材提醒與 `minOrderQty`；reload 保留 `localStorage` |   P0   |
| `e2e/admin-auth-and-products.spec.ts`（新增） | 後台登入防護與商品管理                   | 未登入重導 `/admin/login`；錯誤密碼提示；登入與登出流程；後台上下架／改價即時反映於前台並還原                              |   P1   |
| `e2e/quote-edge-cases.spec.ts`（新增）        | 報價單異常與邊界情境                     | 無效 `shareToken` 404；查詢單號驗證失敗提示；過期／取消報價單隱藏確認鈕；行動版（`375×812`）抽屜操作正常                   |   P1   |

---

## 6. Linter 與 Formatter 規範（已定案：方案 A）

### 工具組成

- **Linter**：ESLint 9（Flat Config，`eslint.config.mjs`）搭配 `eslint-config-next`（`core-web-vitals` + `typescript`）與 `eslint-config-prettier`
- **Formatter**：Prettier（`.prettierrc` + `.prettierignore`）搭配 `prettier-plugin-tailwindcss`（Tailwind CSS v4 class 排序）
- **跨編輯器一致**：`.editorconfig`
- **Pre-commit Hook**：`husky` + `lint-staged`（commit 前自動對 staged 檔案執行 ESLint 與 Prettier，並跑 `npm run typecheck`；Phase 2 完成單元測試拆分後再加入 `npm run test:unit`）
- **非 TypeScript 輔助檢查（CI）**：
  - Terraform（`infra/terraform/`）：`terraform fmt -check -recursive infra/terraform` + `terraform validate`
  - Python（`scripts/import_edm.py`，選配）：`ruff check scripts/` + `ruff format --check scripts/`

### 核心規則

- `@typescript-eslint/no-unused-vars`: `error`（`_` 前綴豁免）
- `@typescript-eslint/no-explicit-any`: `warn`
- `no-console`: `warn`（`scripts/**` 與測試檔豁免，正式伺服器程式碼優先使用 `src/lib/logger.ts`）
- `eqeqeq`: `error`
- Prettier：`semi: true`、`singleQuote: false`、`trailingComma: "all"`、`tabWidth: 2`、`printWidth: 100`

---

## 7. `package.json` 腳本與 CI/CD 流程

### 統一品質腳本

- `npm run lint` / `npm run lint:fix`
- `npm run format` / `npm run format:check`
- `npm run typecheck`
- `npm run test:unit` / `npm run test:integration` / `npm run test:coverage` / `npm run test:e2e`
- `npm run check`（一次執行 `format:check` + `lint` + `typecheck` + 單元測試）

### GitHub Actions CI（`.github/workflows/ci.yml`）

```mermaid
flowchart LR
    PR["Push / Pull Request"] --> J1["Job 1: Static & Unit<br/>format:check -> lint -> typecheck -> test:unit"]
    PR --> J2["Job 2: Integration<br/>PG 16 service -> db/01..04 -> test:integration"]
    J1 --> J3["Job 3: E2E<br/>PG 16 service -> seed -> next build -> test:e2e"]
    J2 --> J3
    PR -. "infra/terraform/** 變更" .-> J4["Job 4: Terraform<br/>fmt -check & validate"]
```

---

## 8. 分階段實作路線圖

|    階段     | 交付內容                                                                                                                                   | 驗收標準                                                                   |
| :---------: | :----------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------- |
| **Phase 1** | 導入 ESLint 9、Prettier、`prettier-plugin-tailwindcss`、`.editorconfig`、`husky` + `lint-staged`，修正既有 Lint／排版問題                  | `npm run format:check`、`npm run lint`、`npm run typecheck` 全數零錯誤通過 |
| **Phase 2** | 拆分 Vitest `unit` / `integration` 專案、加入 `@vitest/coverage-v8`、拆分 `admin-auth` 測試並補齊 P0 單元測試，pre-commit 補入 `test:unit` | `npm run test:unit` 脫離 DB 通過；`npm run test:integration` 全綠          |
| **Phase 3** | 補齊所有 P0/P1 HTTP API Route 整合測試與狀態機負向案例                                                                                     | 15 個 API Route 全數具備正／負向整合測試覆蓋                               |
| **Phase 4** | 隔離 E2E 測試資料庫、強化 Playwright 失敗證據收集，新增目錄／商品／後台／異常 E2E 測試                                                     | `npm run test:e2e` 穩定全綠且不污染 `cy_ecommerce` 開發庫                  |
| **Phase 5** | 建立 `.github/workflows/ci.yml` 串接四道閘道                                                                                               | PR 自動跑完 Static + Unit + Integration + E2E，失敗即阻擋合併              |
