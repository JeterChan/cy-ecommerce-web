# Design

## Context

`cy-ecommerce-web` 為 Next.js 15 Monolith，部署於 Vercel Serverless 搭配 Neon PostgreSQL 16 與 Cloudflare R2，並透過 `drizzle-kit` 進行版本化 Schema 遷移（見 `database-migrations` spec）。

四項上線前缺口涉及跨層調整：
- `src/lib/admin-auth.ts` 的 `getSessionSecret` 目前於任何環境皆退回寫死的開發密鑰。
- `quotes` 資料表尚未獨立記錄手動特批折數，且 `AdminQuoteEditor.tsx` 無法回填特批折數與區分一般儲存／重寄正式報價；`PATCH /api/admin/quotes/[id]` 未在 `Staff` 代標記 `accepted` 時寄送 `Customer` 確認信。
- `POST /api/quotes`、`POST /api/quotes/lookup` 與 `POST /api/admin/auth/login` 無速率限制與 Honeypot 護欄；因 Vercel Serverless 無共用記憶體，需改採 PostgreSQL 固定視窗資料表。
- `src/app/page.tsx` 的分類樹與屬性篩選欄設定為 `hidden md:block`，在 `< 768px` 手機視窗缺乏操作入口。

動機請見 `proposal.md - Why`，行為契約請見 `specs/*/spec.md`。

## Goals / Non-Goals

**Goals:**

- 在 `NODE_ENV === "production"` 下強制驗證 `ADMIN_SESSION_SECRET` 強度，防止公開預設值流入正式環境。
- 以 `quotes.discount_rate_override` 明確保存特批折數，讓局部 `PATCH`、編輯器重整與重算邏輯一致且不遺失折數。
- 精準控制 `notifyQuoteQuoted` 與 `notifyQuoteAccepted` 觸發條件，避免重複寄信與漏寄 `Customer` 確認信。
- 透過 PostgreSQL `api_rate_limits` 原子計數與 `website` Honeypot 保護三個公開 API，零新增外部相依。
- 為 `< 768px` 手機版提供與桌面側欄共用篩選資料與 URL 規則的 `MobileCatalogFilterDrawer`。
- 依 4 個已確認的 TDD Seams 以垂直切片（Red → Green）實作與驗證。

**Non-Goals:**

- 不整合 Cloudflare Turnstile 或外部 Redis／Upstash（維持零月費與免外部金鑰）。
- 不實作後台報價單新增／刪除品項、首頁多規格預選或自訂 404／匯款帳號頁面（屬後續優化項目）。
- 不於 Serverless 啟動流程中自動執行 DDL migration（依 `database-migrations` spec 由外部 `npm run db:migrate` 執行）。

## Architecture & Flow

### 架構圖

```mermaid
flowchart LR
  CustomerMobile["Customer 手機瀏覽器 (<768px)"] -->|"點選篩選／分類抽屜"| HomePage["src/app/page.tsx + MobileCatalogFilterDrawer"]
  CustomerWeb["Customer 瀏覽器 (Quote Draft)"] -->|"POST /api/quotes (含 website honeypot)"| QuotesApi["POST /api/quotes"]
  CustomerWeb -->|"POST /api/quotes/lookup"| LookupApi["POST /api/quotes/lookup"]
  StaffBrowser["Staff 後台瀏覽器"] -->|"POST /api/admin/auth/login"| LoginApi["POST /api/admin/auth/login"]
  StaffBrowser -->|"PATCH /api/admin/quotes/[id]"| AdminQuoteApi["PATCH /api/admin/quotes/[id]"]

  QuotesApi --> RateLimit["src/lib/rate-limit.ts"]
  LookupApi --> RateLimit
  LoginApi --> RateLimit
  RateLimit -->|"原子 INSERT/UPDATE"| PG[("Neon PostgreSQL 16\n(api_rate_limits / quotes)")]

  QuotesApi --> QuotesLib["src/lib/quotes.ts"]
  QuotesLib --> PG

  LoginApi --> AdminAuth["src/lib/admin-auth.ts\n(Production Secret 檢核)"]
  AdminQuoteApi --> AdminAuth
  AdminQuoteApi --> AdminQuotesLib["src/lib/admin-quotes.ts"]
  AdminQuotesLib --> PG
  AdminQuoteApi --> Notify["src/lib/notifications/quote-notifications.ts"]
  Notify --> SMTP["SMTP Email"]
  Notify --> LINE["LINE Push (僅非 Staff 代確認)"]
```

### 流程圖

```mermaid
flowchart TD
  Req["收到公開 API 請求"] --> IpLimit{"PostgreSQL 速率限制\napi_rate_limits 檢查"}
  IpLimit -->|"超過視窗上限"| Ret429["回傳 HTTP 429 + Retry-After"]
  IpLimit -->|"未超限"| Endpoint{"請求端點"}

  Endpoint -->|"POST /api/quotes"| Honeypot{"website 欄位非空？"}
  Honeypot -->|"是 (疑似機器人)"| Ret400["回傳 HTTP 400\n不寫 DB、不寄通知"]
  Honeypot -->|"否"| CreateQuote["驗證並寫入 Quote + 通知"]

  Endpoint -->|"POST /api/quotes/lookup"| DoLookup["比對單號與電話／Email"]
  Endpoint -->|"POST /api/admin/auth/login"| AuthSecret{"檢核 ADMIN_SESSION_SECRET\n(Production >= 32 且非預設)"}
  AuthSecret -->|"無效"| ThrowErr["拋出錯誤拒絕簽章"]
  AuthSecret -->|"有效"| DoLogin["驗證密碼並核發 Cookie"]

  AdminPatch["PATCH /api/admin/quotes/[id]"] --> OverrideRule{"discountRateOverride 欄位？"}
  OverrideRule -->|"數值 (0 < x <= 1)"| SaveOverride["寫入並套用特批折數"]
  OverrideRule -->|"undefined (未帶欄位)"| KeepOverride["沿用 DB 既有特批折數"]
  OverrideRule -->|"null (明確清除)"| ClearOverride["清空欄位，恢復階梯折數"]
  SaveOverride --> NotifyRule{"狀態變化與重寄旗標"}
  KeepOverride --> NotifyRule
  ClearOverride --> NotifyRule
  NotifyRule -->|"首次轉 quoted 或明確重寄"| SendQuoted["寄送 Customer 正式報價信"]
  NotifyRule -->|"已 quoted 且一般儲存"| SkipQuoted["不重寄正式報價信"]
  NotifyRule -->|"Staff 代轉為 accepted"| SendAccepted["僅寄送 Customer 確認信\n(略過 Staff Email/LINE)"]
```

## Decisions

### Decision 1: `ADMIN_SESSION_SECRET` 僅在 Production 嚴格阻擋

在 `src/lib/admin-auth.ts` 的 `getSessionSecret(override?: string)` 中：
- 若傳入顯式 `override`（供單元測試使用），直接使用。
- 當 `process.env.NODE_ENV === "production"` 時，對 `process.env.ADMIN_SESSION_SECRET` 執行 `.trim()` 並檢查：不可為空、不可小於 32 字元、不可等於已知公開範例字串（`"cy-ecommerce-dev-session-secret-change-in-prod"`、`"change-this-to-a-long-random-secret"`），不符合即拋出明確錯誤。
- 非 Production 環境保留既有開發預設值，避免影響本機開發與既有測試。
- **Alternative considered**: 在模組載入（top-level import）時直接檢查拋錯。缺點是 Next.js build 階段或靜態分析時可能未注入執行期 Secret，導致 build 失敗；於簽章／驗證時檢核（fail-closed）更安全且不影響建置。

### Decision 2: `quotes.discount_rate_override` 獨立儲存 + 精準通知旗標

- **資料表異動**：在 `src/db/schema.ts` 的 `quotes` 表新增可空欄位 `discountRateOverride: numeric("discount_rate_override", { precision: 5, scale: 4 })`，並加上 CHECK 約束 `IS NULL OR (discount_rate_override > 0 AND discount_rate_override <= 1)`，透過 `npm run db:generate` 產生新遷移檔。
- **三態語意**：`updateAdminQuote` 區分 `undefined`（未帶此欄位 → 保留 DB 原有 `discountRateOverride`）、`null`（明確清除 → 設回 `NULL` 並套用自動階梯折數）、有效數值（更新覆寫值並以此計算折扣與總計）。
- **編輯器同步**：`AdminQuoteEditor.tsx` 初始化與每次 `PATCH` 成功後，皆以 `quote.discountRateOverride` 回填 `discountOverrideStr`。
- **通知控制**：
  - `PATCH /api/admin/quotes/[id]` 新增選填 `sendQuoteNotification?: boolean`。
  - 先查詢 `previousStatus`（或自更新前狀態取得），僅當 `(previousStatus !== "quoted" && updated.status === "quoted") || (body.sendQuoteNotification === true && updated.status === "quoted")` 時呼叫 `notifyQuoteQuoted`。
  - `AdminQuoteEditor.tsx` 的「儲存修改（維持目前狀態）」固定送出 `sendQuoteNotification: false`；當狀態已為 `quoted` 時提供明確按鈕「儲存並重寄正式報價」（送出 `status: "quoted", sendQuoteNotification: true`）。
  - 當 `previousStatus !== "accepted" && updated.status === "accepted"` 時呼叫 `notifyQuoteAccepted(snapshot, { baseUrl, includeOwnerNotifications: false })`；`notifyQuoteAccepted` 新增 `includeOwnerNotifications?: boolean`（預設 `true`，維持 `Customer` 前台確認時雙邊通知不變）。
- **Alternative considered**: 不改 DB Schema，靠 `discountRate` 與自動階梯折數比對反推是否手動覆寫。缺點是當手動特批折數恰好等於目前階梯折數，或品項調整導致門檻變動時，無法辨識原意是否鎖定特批折數。

### Decision 3: PostgreSQL 固定視窗速率限制 + `website` Honeypot

- **資料表異動**：在 `src/db/schema.ts` 新增 `api_rate_limits`（`key varchar(200) primary key`、`hit_count integer not null`、`reset_at timestamptz not null`、`idx_api_rate_limits_reset_at`）。
- **原子邏輯**：新增 `src/lib/rate-limit.ts`，以單句 `INSERT ... ON CONFLICT (key) DO UPDATE SET hit_count = CASE WHEN api_rate_limits.reset_at <= NOW() THEN 1 ELSE api_rate_limits.hit_count + 1 END, reset_at = CASE WHEN api_rate_limits.reset_at <= NOW() THEN $nextReset ELSE api_rate_limits.reset_at END RETURNING hit_count, reset_at` 完成原子計數，避免併發 race condition；並於低機率或寫入時順帶清除已過期紀錄。
- **來源 IP 萃取**：優先取 `x-forwarded-for` 第一段（trim），其次 `x-real-ip`，否則 `"unknown"`。
- **門檻設定**：
  - `POST /api/quotes`：5 次／10 分鐘
  - `POST /api/quotes/lookup`：10 次／5 分鐘
  - `POST /api/admin/auth/login`：5 次／15 分鐘
  - 支援透過環境變數 `RATE_LIMIT_MAX_OVERRIDE`（僅供 E2E 等自動化測試調高上限時使用，預設不設定）避免與功能 E2E 衝突。
- **Honeypot**：`QuoteDrawer.tsx` 加入視覺隱藏且不可聚焦（`tabIndex={-1}`、`autoComplete="off"`、`aria-hidden="true"`）的 `website` input，隨送單 JSON 帶出；`createSubmittedQuote`（`src/lib/quotes.ts`）於最前端檢核若 `(input.website ?? "").trim().length > 0`，立即拋出 `QuoteValidationError`（回 HTTP `400`），不碰資料庫與通知。
- **Alternative considered**: In-Memory Map 限流（Vercel 多實例與冷啟動下不準確）；Cloudflare Turnstile（需額外申請外部金鑰並增加前端外部腳本相依）。

### Decision 4: 手機版篩選抽屜共用伺服器端篩選資料與 URL 規則

- 新增 client component `src/components/MobileCatalogFilterDrawer.tsx`，於 `src/app/page.tsx` 的 `md:hidden` 區域渲染「篩選／分類」按鈕與啟用篩選數徽章（計算 `category !== "all"`、`tags.length`、`unpricedOnly`）。
- 抽屜內部使用 `role="dialog"`、`aria-modal="true"`，呈現與桌面側欄一致的屬性標籤、「僅看未標價需詢價」、階層式分類樹（附商品數）及「清除全部篩選」，並透過既有 URL Query Params 建構邏輯產生連結（保留 `q`、`edition`，重設 `page=1`）。
- 點擊任意篩選連結或「清除全部篩選」後關閉抽屜；亦支援點擊背景遮罩或關閉按鈕關閉。
- **Alternative considered**: 在手機頁首直接展開水平捲動分類列表。缺點是分類數量多（含階層子分類）且需同時容納屬性標籤與未標價開關，抽屜結構更清晰且不壓縮首屏商品可見高度。

## TDD Seams（已與使用者確認）

本變更嚴格採用垂直切片 Red → Green TDD，不在任何切片之前一次寫完所有測試：

| 切片 | 公開測試邊界（Seam） | 能抓到的問題 | 不涵蓋範圍（Miss） |
| :--- | :--- | :--- | :--- |
| Slice 1 | `createSessionToken` / `verifySessionToken`（`src/lib/admin-auth.test.ts`） | Production 下缺少、過短、預設範例 Secret 是否立即拋錯；非 Production 是否維持相容 | 雲端平台實際環境變數注入設定 |
| Slice 2 | `PATCH /api/admin/quotes/[id]` 整合測試 + 後台報價 E2E | `discountRateOverride` 保留／清除、`sendQuoteNotification` 防止重複寄信、`Staff` 代確認僅寄 `Customer` 信、重整頁面欄位回填 | 真實 SMTP 伺服器與 LINE API 外部連線送達 |
| Slice 3 | `POST /api/quotes`、`POST /api/quotes/lookup`、`POST /api/admin/auth/login` Route 整合測試（真實 PG） | 每 IP 原子限流與 `429` + `Retry-After`、不同 IP 隔離、視窗過期重置、`website` Honeypot 擋在寫庫與通知前 | CDN／邊緣網路層 DDoS 防護與代理標頭偽造 |
| Slice 4 | 首頁 `/` 行動版 E2E（`< 768px` / `webkit-mobile`） | 手機視窗顯示「篩選／分類」入口、徽章計數、抽屜開關、URL 同步與商品列表更新 | 桌機大螢幕排版微調（另由既有桌面 E2E 涵蓋） |

## Risks / Trade-offs

- **[Risk]** `resetAllTestTables` 若未納入 `api_rate_limits`，整合測試間可能互相殘留計數導致誤報 `429` → **Mitigation**: 在 Slice 3.1 同步更新 `src/test-utils/integration-db.ts` 的 `TRUNCATE TABLE` 清單，並為 `createJsonRequest` 新增可選 IP header 參數。
- **[Risk]** Playwright E2E 若共用同一個 `127.0.0.1` IP 連續送出超過 5 次登入或詢價請求，可能觸發 `429` 導致無關測試失敗 → **Mitigation**: 在 `playwright.config.ts` 的本機 E2E 伺服器環境或測試 fixture 中明確透過 `RATE_LIMIT_MAX_OVERRIDE`（或獨立測試 IP 標頭）控管，並保留獨立測試驗證限流邏輯。
- **[Risk]** Vercel 或反向代理後若 `x-forwarded-for` 含多段 IP，整串字串當 key 會讓同一客戶端變化 key 繞過 → **Mitigation**: 一律僅取 `x-forwarded-for.split(",")[0].trim()`。
- **[Risk]** 既有雲端資料庫套用新 migration 前需備份，且需先跑 `npm run db:migrate` 再部署依賴 `discount_rate_override` 與 `api_rate_limits` 的新版程式碼 → **Mitigation**: 新欄位皆為 nullable（`discount_rate_override`）或新獨立資料表（`api_rate_limits`），可向後相容先遷移再切流量。

## Migration Plan

1. 透過 `npm run db:generate` 產生對應 `quotes.discount_rate_override` 與 `api_rate_limits` 的新 `drizzle/` 遷移檔。
2. 部署前先使用目標資料庫的 Direct URL 執行 `npm run db:migrate`（`discount_rate_override` 為可空欄位，`api_rate_limits` 為新表，不影響既有資料列）。
3. 部署應用程式前確認雲端環境變數 `ADMIN_SESSION_SECRET` 長度 ≥ 32 字元且非範例字串（Terraform 部署的環境已以 `random_id` 產生 64 hex 字元）。
4. 若需回滾程式碼，可直接回退至前一版部署（新增的可空欄位與獨立限流表不會阻斷舊版查詢）。
