# Tasks

## 1. Tooling & Baseline Migration

- [x] 1.1 確認 GitHub Issue `#26`（`2027_01` 與 `150,000` 門檻變更）已合併至 `main`，並安裝 `drizzle-kit` 開發相依且新增 `drizzle.config.ts`，驗證 `npx drizzle-kit --version` 可正常執行
- [x] 1.2 比對 `src/db/schema.ts` 與既有 `db/01_schema.sql`、`db/03_staff_and_quote_token.sql`、`db/04_order_form_fields.sql`（含 `pg_trgm` extension 與索引），確保基線 migration 可完整建出等價結構，產出 `drizzle/` 遷移檔並驗證在全新 PostgreSQL 16 套用成功且 `__drizzle_migrations` 正常寫入
- [x] 1.3 驗證重複執行 `npm run db:migrate` 具冪等性，且執行後 `products`、`catalog_editions`、`staff_users` 資料表皆為空（0 筆）

## 2. Separate Seed Workflow & CI

- [x] 2.1 在 `package.json` 新增 `db:generate`、`db:migrate`、`db:seed:catalog` 指令，並調整 `scripts/cloud-init-lib.mjs` 與 `scripts/init-cloud-db.mjs` 使 Schema Migration 與 `Catalog Edition`／`Staff` Seed 分離執行，驗證先 migrate 再 seed 可正確載入所有資料表
- [x] 2.2 更新 `.github/workflows/ci.yml` 的 `integration`（與需要建表的 `e2e` 流程）改用 `npm run db:migrate`，並確認本地 `npm run test:integration` 與 `npm run check` 全數通過
- [x] 2.3 更新 `docs/CLOUD_STAGING_DEPLOY.md` 與相關初始化說明，明載雲端環境需透過 Neon Direct URL 執行 `db:migrate`，並區分全新資料庫與既有資料庫 baseline 作法

## Workflow follow-up

- 本變更對應 GitHub Issue `#31`（受 `#26` 阻擋）；合併完成後關閉 `#31`，解除 `#32` 的對應阻擋並於適當時機 archive 此 change。
