---
status: accepted (partially superseded by docs/ARCHITECTURE.md — 2026-12-30)
---

> **更新註記（2026-12-30）**：本 ADR 的 Drizzle ORM、雙軌報價確認與 Variant A 版型（每頁 20 筆）持續沿用；但資料庫遷移策略已定案改為導入 **`drizzle-kit` migration**（取代手動 SQL 編號檔），且 V1 已實作並納入 **Email (SMTP) + LINE Messaging API** 雙通道自動通知。最新設計請見 [`docs/ARCHITECTURE.md`](../ARCHITECTURE.md) 與 [`docs/PRD.md`](../PRD.md)。

# 0005：Drizzle ORM、雙軌報價確認與 MVP 前台版型決策

配合既有的 SQL-first PostgreSQL Schema（含 `JSONB`、`GENERATED ALWAYS AS`、`pg_trgm` 與 `SMALLINT[4]`），Next.js 資料庫存取層採用 **Drizzle ORM + `node-postgres (pg)`**，以原生 SQL 能力搭配完整 TypeScript 型別推導，並直接透過 `@opentelemetry/instrumentation-pg` 輸出 SQL 追蹤至 Grafana Tempo。

報價確認採用 **雙軌機制**：`quotes` 新增 `share_token` 欄位，讓客戶免登入即可透過業主在 LINE 傳送的專屬連結檢視、下載 PDF 並點擊確認；同時保留 `/admin` 後台由單人業主手動標記 `accepted`，符合家庭式小公司 LINE 溝通實務。

前台目錄經由拋棄式 3 版型 UI Prototype（`prototype/catalog-prototype.html`）實測後，決議採用 **Variant A（頂部貨號／品名搜尋 ＋ EDM 期別分頁 ＋ 左側分類樹與屬性篩選 ＋ 商品卡片格線 ＋ 右側滑出式詢價車）**，並固定採 **每頁 20 筆商品分頁**。第一版（MVP）聚焦前台目錄、詢價車試算與送出、專屬報價單（PDF／LINE 摘要／確認）與 `/admin` 單人業主後台四大模組，客戶會員登入專區延至第二版（V2）。

## Considered Options

- **Prisma ORM**：對 `GENERATED ALWAYS AS`、`SMALLINT[4]` 與 `pg_trgm` 支援較受限，需頻繁繞回 raw SQL。
- **Variant B（高密度表格）與 Variant C（互動式 EDM 翻頁熱區）**：經實機比較後，Variant A 在不同分類商品數差異大時最易瀏覽且對新舊客戶最直覺；未來若有需要可再作為進階檢視模式補充。
