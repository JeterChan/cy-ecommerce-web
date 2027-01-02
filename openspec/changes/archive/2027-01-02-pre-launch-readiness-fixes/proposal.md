# Proposal

## Why

目前網站的 V1 核心業務流程已可支援熟客與 LINE 導流小規模試營運，但正式全面公開給所有 `Customer` 使用前仍有四項關鍵缺口：行動裝置（`< 768px`）缺乏商品分類與屬性篩選入口、`Staff` 後台 `Quote` 編輯存在手動折數被洗回與通知信重複寄／漏寄問題、公開 API（送單／查單／後台登入）缺乏速率限制與防機器人保護，以及正式環境 `ADMIN_SESSION_SECRET` 仍允許退回公開預設值。現在一次修復這四項高優先級問題，可在正式綁定網域公開營運前建立安全的 Session 簽章、準確的報價計價與通知行為、跨 Serverless 實例一致的防濫用護欄，以及完整的手機版瀏覽體驗。

## What Changes

- **正式環境 Session Secret 安全防護**：當 `NODE_ENV === "production"` 且未指定覆寫參數時，若 `ADMIN_SESSION_SECRET` 缺失、空白、長度不足 32 字元，或仍為公開已知範例預設值，簽章與驗證邏輯直接拋出錯誤；非正式環境維持開發預設值。
- **後台 `Quote` 手動折數保留與通知觸發規則**：
  - 於 `quotes` 新增可空欄位 `discount_rate_override`（`numeric(5,4)`），以區分「明確設定的特批折數」與「自動滿額階梯折數」。
  - `Staff` 發送未包含 `discountRateOverride` 的局部更新（partial `PATCH`，例如僅修改 `internalNotes`）時保留既有特批折數；傳入 `null` 時清除並恢復自動階梯折數；後台編輯器初始載入與更新後同步回填該欄位。
  - 後台 `PATCH` 新增選填 `sendQuoteNotification` 參數：點擊「儲存修改（維持目前狀態）」不重寄正式報價信；僅於首次轉為 `quoted` 或明確點擊「儲存並送出／重寄正式報價」時寄送 `notifyQuoteQuoted`。
  - `Staff` 於後台將 `Quote` 代標記為 `accepted` 時，補寄 `Customer` 訂購單確認通知信，但不再重複推播 `Staff` 本人（Email 與 LINE）。
- **公開 API 速率限制與 Honeypot 防護**：
  - 新增 PostgreSQL 固定視窗速率限制資料表 `api_rate_limits`（透過 `drizzle-kit` 遷移建立），原子累計各來源 IP 的請求次數並定期清理過期紀錄，回傳 HTTP `429` 與 `Retry-After` 標頭。
  - 為 `POST /api/quotes`（5 次／10 分鐘）、`POST /api/quotes/lookup`（10 次／5 分鐘）、`POST /api/admin/auth/login`（5 次／15 分鐘）啟用每 IP 速率限制。
  - 於 `Quote Draft` 送出表單與 `POST /api/quotes` 加入隱藏 Honeypot 欄位 `website`；若該欄位含非空白值，在寫入資料庫與發送 Email／LINE 通知前直接回傳 HTTP `400`。
- **手機版商品分類與屬性篩選抽屜**：
  - 於首頁 `/` 在 `< 768px` 行動裝置視窗提供「篩選／分類」按鈕與已啟用條件數徽章。
  - 點擊開啟具可存取性語意（`role="dialog"`、`aria-modal="true"`）的篩選抽屜，完整提供屬性標籤、「僅看未標價需詢價」、含商品計數的階層式 `Product` 分類樹與「清除全部篩選」，選取後同步更新 URL Query Params（重設 `page=1`）並關閉抽屜。

## Capabilities

### New Capabilities

- `admin-session-security`: 確保正式環境的 `Staff` Session HMAC 簽章密鑰必須具備足夠強度且禁止使用公開預設值。
- `admin-quote-management`: 定義 `Staff` 後台編輯 `Quote` 時的特批折數持久化規則，以及正式報價與代確認狀態轉換的通知觸發邊界。
- `public-api-protection`: 定義跨 Serverless 實例一致的公開 API 每 IP 速率限制（PostgreSQL 原子視窗）與 `Quote Draft` 送出 Honeypot 防機器人機制。
- `mobile-catalog-filtering`: 定義行動裝置（`< 768px`）首頁商品目錄的分類與屬性篩選抽屜互動及 URL 狀態同步行為。

### Modified Capabilities

<!-- 既有 capabilities（database-migrations、otel-trace-export、r2-media-sync）的需求契約未變更 -->

## Impact

- **資料庫與遷移**：`src/db/schema.ts`、`drizzle/`（新增 `quotes.discount_rate_override` 欄位與約束，以及 `api_rate_limits` 資料表）。
- **後端與 API**：`src/lib/admin-auth.ts`、`src/lib/admin-quotes.ts`、`src/lib/quotes.ts`、`src/lib/rate-limit.ts`（新增）、`src/lib/notifications/quote-notifications.ts`、`src/app/api/admin/quotes/[id]/route.ts`、`src/app/api/quotes/route.ts`、`src/app/api/quotes/lookup/route.ts`、`src/app/api/admin/auth/login/route.ts`。
- **前端介面**：`src/components/AdminQuoteEditor.tsx`、`src/components/QuoteDrawer.tsx`、`src/components/MobileCatalogFilterDrawer.tsx`（新增）、`src/app/page.tsx`。
- **測試與共用工具**：`src/test-utils/integration-db.ts`（`resetAllTestTables` 納入 `api_rate_limits`、`createJsonRequest` 支援自訂 IP headers）、`src/lib/admin-auth.test.ts`、相關 `*.integration.test.ts` 與 Playwright E2E 測試（含 `webkit-mobile`／`< 768px` 行動版案例）。
- **相依套件與外部服務**：不新增任何外部 npm 相依或付費第三方服務，維持零月費雲端架構。
