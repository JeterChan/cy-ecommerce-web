# Proposal

## Why

現行專案以手動編號 SQL 檔案（`db/01_schema.sql`、`db/02_seed_edm.sql`、`db/03_staff_and_quote_token.sql`、`db/04_order_form_fields.sql`）初始化資料庫，將 Schema DDL 與 `Catalog Edition` 種子資料混在同一個初始化腳本中，缺乏版本追蹤表與增量遷移能力。依 PRD §2.1 與 ARCHITECTURE §2.2 定案，需要導入以 `src/db/schema.ts` 為單一事實來源的 `drizzle-kit` 版本化 Migration 流程，並徹底分離 Schema 與 Seed Data。對應 GitHub Issue `#31`。

## What Changes

- 新增 `drizzle-kit` 開發相依與設定檔（`drizzle.config.ts`），以 `src/db/schema.ts` 產生基線與後續版本化 SQL migration（存放於 `drizzle/`），並透過 `__drizzle_migrations` 追蹤已套用版本。
- 提供明確的 npm scripts（例如 `db:generate`、`db:migrate`、`db:seed:catalog`），將 Schema Migration 與 `Catalog Edition` 種子資料（`db/02_seed_edm.sql`）、`Staff` 帳號建立（`scripts/seed-staff.mjs`）完全分離。
- 更新 CI 的 `integration` 與 `e2e` job，改採 `drizzle-kit` migration 初始化全新 PostgreSQL 16 資料庫，取代直接逐檔執行舊版 SQL 檔案。
- 更新雲端初始化腳本與部署文件，明載雲端環境需由 CI/CD 或開發者透過 Neon Direct URL 執行遷移，避免多個 Serverless 實例併發搶跑 DDL。

## Capabilities

### New Capabilities

- `database-migrations`: 定義版本化資料庫 Schema Migration 與獨立 Seed Data 執行的契約、冪等性與環境邊界。

### Modified Capabilities

<!-- 目前尚無既有 specs 需修改 -->

## Impact

- 影響檔案：`package.json`、`package-lock.json`、`drizzle.config.ts`、`drizzle/`、`src/db/schema.ts`（如需補齊既有 index/extension 定義）、`scripts/cloud-init-lib.mjs`、`scripts/init-cloud-db.mjs`、`.github/workflows/ci.yml` 與部署文件。
- 影響系統：本地開發資料庫初始化、GitHub Actions CI 與雲端 Neon PostgreSQL 遷移流程。
- **Phase 阻擋**：本 change 建議於 GitHub Issue `#26`（`2027_01` 與 `150,000` 門檻變更合併至 `main`）完成後執行實作。
