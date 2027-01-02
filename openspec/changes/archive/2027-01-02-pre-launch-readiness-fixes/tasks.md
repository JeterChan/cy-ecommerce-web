# Tasks

## 1. Slice 1 — 正式環境 Session Secret 安全防護（TDD Unit Seam）

- [x] 1.1 `[Red]` 於 `src/lib/admin-auth.test.ts` 新增測試：驗證 `NODE_ENV="production"` 下未設定、空白、過短（`< 32` 字元）或使用已知預設範例 `ADMIN_SESSION_SECRET` 時，呼叫 `createSessionToken` / `verifySessionToken` 會拋出明確錯誤；強度足夠時可正常簽章驗證；非正式環境維持開發預設值。執行 `npm run test:unit` 確認新測試失敗
- [x] 1.2 `[Green]` 修改 `src/lib/admin-auth.ts` 的 `getSessionSecret` 實作正式環境密鑰強度與預設值檢核，執行 `npm run test:unit` 確認綠燈

## 2. Slice 2 — 後台報價手動折數保留與通知觸發規則（TDD Integration & E2E Seam）

- [x] 2.1 於 `src/db/schema.ts` 為 `quotes` 新增可空欄位 `discountRateOverride`（`discount_rate_override numeric(5,4)` 與 `chk_quotes_discount_rate_override` 檢查約束），執行 `npm run db:generate` 產生 `drizzle/` 遷移檔並套用至本地／測試資料庫，確認遷移成功
- [x] 2.2 `[Red]` 於 `src/lib/admin-quotes.integration.test.ts` 與 `src/app/api/admin/quotes/[id]/route.integration.test.ts` 新增失敗測試：(a) 設定 `discountRateOverride` 後再發送未包含該欄位的局部 `PATCH`（如僅改 `internalNotes`）仍保留特批折數，傳入 `null` 則清除並恢復自動階梯折數；(b) 已是 `quoted` 狀態時一般儲存（`sendQuoteNotification` 未啟用或為 `false`）不重覆呼叫 `notifyQuoteQuoted`，明確指定 `sendQuoteNotification: true` 才寄發；(c) 後台將狀態轉為 `accepted` 時觸發 `notifyQuoteAccepted`（僅寄 `Customer` 確認信，不重複推播 `Staff` Email／LINE）。執行 `npm run test:integration` 確認紅燈
- [x] 2.3 `[Green]` 修改 `src/lib/admin-quotes.ts`、`src/lib/notifications/quote-notifications.ts`（支援 `includeOwnerNotifications`）、`src/app/api/admin/quotes/[id]/route.ts` 與 `src/components/AdminQuoteEditor.tsx`（回填 `discountOverrideStr`、區分「儲存修改」與「儲存並送出／重寄正式報價」按鈕），執行 `npm run test:integration` 確認綠燈
- [x] 2.4 `[Red -> Green E2E]` 於後台報價 Playwright E2E 測試新增並驗證設定特批折數儲存後，重新整理頁面欄位仍回填該折數，且再修改內部備註並點擊「儲存修改」不會洗回自動折數；執行對應 Playwright spec 確認綠燈

## 3. Slice 3 — 公開 API PostgreSQL 速率限制與 Honeypot 防護（TDD Route Integration Seam）

- [x] 3.1 於 `src/db/schema.ts` 新增 `api_rate_limits` 資料表與 `reset_at` 索引，執行 `npm run db:generate` 產生遷移檔並套用至本地／測試資料庫；同步更新 `src/test-utils/integration-db.ts` 的 `resetAllTestTables`（納入 `api_rate_limits`）與 `createJsonRequest`（支援自訂 IP headers）
- [x] 3.2 `[Red]` 於 `src/app/api/quotes/route.integration.test.ts`、`src/app/api/quotes/lookup/route.integration.test.ts`、`src/app/api/admin/auth/login/route.integration.test.ts` 新增失敗測試：(a) `POST /api/quotes` 帶非空 `website` Honeypot 欄位時回傳 `400` 且不寫入 `quotes`、不發送通知；(b) 同一來源 IP 超過視窗上限（送單 5／10 分、查單 10／5 分、登入 5／15 分）回傳 `429` 與正數 `Retry-After` 標頭，不同 IP 彼此隔離且視窗過期會原子重置計數。執行 `npm run test:integration` 確認紅燈
- [x] 3.3 `[Green]` 新增 `src/lib/rate-limit.ts`（原子 `INSERT ... ON CONFLICT DO UPDATE` 與過期紀錄清理、IP 萃取、`RATE_LIMIT_MAX_OVERRIDE` 測試覆寫支援），於三個 API Route 接入限流，並於 `src/components/QuoteDrawer.tsx` 與 `src/lib/quotes.ts` 接入 `website` Honeypot 欄位；執行 `npm run test:integration` 確認綠燈

## 4. Slice 4 — 手機版商品分類與屬性篩選抽屜（TDD Mobile E2E Seam）

- [x] 4.1 `[Red]` 於 Playwright 行動版目錄測試（`< 768px` / `webkit-mobile`）新增失敗測試：驗證首頁顯示「篩選／分類」按鈕與啟用篩選數徽章，點擊開啟 `role="dialog"` 抽屜後點選分類與屬性標籤可更新 URL Query Params（重設 `page=1`）、保留 `q`／`edition`、篩選商品列表並關閉抽屜；桌面版（`>= 768px`）維持左側欄且隱藏行動版按鈕。執行對應 Playwright spec 確認紅燈
- [x] 4.2 `[Green]` 新增 `src/components/MobileCatalogFilterDrawer.tsx` 並整合至 `src/app/page.tsx` 行動版工具列（`md:hidden`），執行 Playwright 行動版 E2E 測試確認綠燈

## 5. 全域回歸驗證

- [x] 5.1 執行 `npm run check`、`npm run test:integration` 與 `npm run test:e2e`，確認格式、Lint、TypeScript、單元、整合與桌面／行動版 E2E 測試全數通過（必要時於 `playwright.config.ts` 設定 E2E 專用 `RATE_LIMIT_MAX_OVERRIDE` 避免無關案例互踩限流）

## Workflow follow-up

- 所有實作任務完成並驗證通過後，執行 `openspec verify` 與審閱，再決定是否執行 `openspec archive`。
- 雲端環境部署前，先以 Neon Direct URL 執行 `npm run db:migrate` 套用新增遷移，再部署新版應用程式。
