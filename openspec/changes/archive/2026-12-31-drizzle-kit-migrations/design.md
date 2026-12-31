# Design

## Context

目前資料庫初始化依賴 `scripts/cloud-init-lib.mjs` 中的 `SQL_INIT_FILES` 陣列，依序執行 `01_schema.sql`、`02_seed_edm.sql`、`03_staff_and_quote_token.sql`、`04_order_form_fields.sql`。CI 的 `integration` job 則手動呼叫 `psql` 執行 `01`、`03`、`04`。動機請見 `proposal.md - Why`。

## Goals / Non-Goals

**Goals:**

- 以 `drizzle-kit` 產生版本化 SQL migration 存放於 `drizzle/`，並以 `__drizzle_migrations` 追蹤已套用版本。
- 提供獨立指令：`db:generate`、`db:migrate`、`db:seed:catalog`（搭配既有 `seed:staff`）。
- 讓 CI `integration` 與 `e2e` job 及雲端初始化皆透過 `db:migrate` 建立 schema。

**Non-Goals:**

- 本變更不修改 `src/db/schema.ts` 的既有欄位語意或業務規則。
- 本變更不於 Serverless 啟動流程中自動執行 migration。
- 本變更不實際對雲端 Neon 執行遷移（屬於 GitHub Issue `#32`）。

## Architecture & Flow

### 架構圖

```mermaid
flowchart LR
  Schema["src/db/schema.ts\n(單一事實來源)"] --> Config["drizzle.config.ts"]
  Config --> Kit["drizzle-kit generate / migrate"]
  Kit --> Files["drizzle/ 版本化 SQL 遷移檔"]
  Files --> PG["PostgreSQL 16\n(__drizzle_migrations)"]
  SeedEDM["db/02_seed_edm.sql\n(npm run db:seed:catalog)"] -.->|"獨立 seed"| PG
  SeedStaff["scripts/seed-staff.mjs\n(npm run seed:staff)"] -.->|"獨立 seed"| PG
  CI["GitHub Actions CI\n(integration / e2e)"] --> Kit
  Op["開發者 / CI 部署\n(Neon Direct URL)"] --> Kit
  App["Next.js Serverless\n(Neon Pooler URL)"] -->|"僅讀寫資料，不跑 DDL"| PG
```

### 流程圖

```mermaid
flowchart TD
  Dev["修改 src/db/schema.ts"] --> Gen["執行 npm run db:generate"]
  Gen --> Review["檢查 drizzle/ 產生之 SQL 遷移檔"]
  Review --> Target{"目標環境？"}
  Target -->|本地 / CI| MigrateLocal["執行 npm run db:migrate"]
  Target -->|雲端 Neon| MigrateCloud["使用 Direct URL 執行 npm run db:migrate"]
  MigrateLocal --> CheckMig{"__drizzle_migrations\n記錄版本"}
  MigrateCloud --> CheckMig
  CheckMig --> NeedSeed{"是否需要載入商品或帳號？"}
  NeedSeed -->|不需要| Ready["資料庫結構就緒"]
  NeedSeed -->|需要| RunCatalog["執行 npm run db:seed:catalog"]
  RunCatalog --> RunStaff["執行 npm run seed:staff"]
  RunStaff --> Ready
```

## Decisions

### Decision 1: 確認 `src/db/schema.ts` 與現有 PG schema 完整對齊後產生基線 migration

因為既有 `db/01_schema.sql`、`03`、`04` 可能含有 `pg_trgm` extension 或 GIN index 等 DDL，產生基線 migration 前需比對全新 DB 套用舊 SQL 與新 `drizzle-kit` migration 後的資料表、欄位、Enum、索引與約束差異，必要時將 `CREATE EXTENSION IF NOT EXISTS pg_trgm;` 或缺少的索引納入基線 SQL。

### Decision 2: Seed Data 與 Migration 徹底解耦

將 `db/02_seed_edm.sql` 改由獨立的 `db:seed:catalog` 腳本執行，並從 `cloud-init-lib.mjs` 的結構初始化清單移除；`scripts/init-cloud-db.mjs` 更新為依序呼叫 migration 與（選擇性）catalog seed／staff seed，清楚區分責任並支援 `--skip-seed` 或獨立指令執行。

- **Alternative considered**: 把 `02_seed_edm.sql` 放進 Drizzle migration 檔案中。缺點是資料更新與 Schema 演進耦合，且 `integration` 測試需要乾淨空表，不適合自動灌入 3,000+ 筆商品資料。

### Decision 3: 維持既有 `db/01~04*.sql` 的過渡相容或標記棄用

在確認 `drizzle-kit migrate` 在全新 PG 16、CI `integration` 與 `e2e` 全數通過前，於文件標明舊版 `01`、`03`、`04` SQL 僅供歷史參考，不應再新增手動編號 SQL；`db/02_seed_edm.sql` 保留作為 `Catalog Edition` seed 來源。

## Risks / Trade-offs

- **[Risk]** 既有本地或雲端資料庫已由舊版 SQL 建表，沒有 `__drizzle_migrations` 紀錄 → **Mitigation**: 在部署文件清楚說明兩種情境：全新資料庫直接執行 `db:migrate`；既有資料庫可選擇重建或透過 baseline script 標記基線 migration 已套用（需先備份）。
- **[Risk]** CI 缺少 `pg_trgm` 擴充導致模糊搜尋查詢失敗 → **Mitigation**: 在基線 migration 頂部明確包含 `CREATE EXTENSION IF NOT EXISTS pg_trgm;`，並由 `integration` job 驗證。
