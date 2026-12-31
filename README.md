# 駿英企業社 B2B 電商與詢價報價平台（cy-ecommerce-web）

## 目錄結構

- `drizzle/`：`drizzle-kit` 版本化資料庫遷移檔與 snapshot（透過 `npm run db:migrate` 套用）
- `db/`：歷史 SQL 參考檔與 `Catalog Edition` 種子資料（`db/02_seed_edm.sql`）
- `docs/PRD.md`：產品需求文件（V1 範圍、商業規則與驗收條件）
- `docs/ARCHITECTURE.md`：系統架構文件（Infra、後端、前端與資料模型）
- `scripts/`：資料庫初始化、seed 與媒體同步腳本
- `docker-compose.yml`：本地 PostgreSQL 16 開發資料庫

## 啟動本地資料庫

```bash
docker compose up -d
npm run db:migrate
npm run db:seed:catalog
```
