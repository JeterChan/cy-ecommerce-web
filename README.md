# 駿英企業社 B2B 電商與詢價報價平台（cy-ecommerce-web）

## 目錄結構

- `db/01_schema.sql`：PostgreSQL 15+ 完整 DDL（啟動 Docker PostgreSQL 時會自動初始化）
- `docs/schema_design.md`：資料庫架構設計說明、ER 圖與 EDM JSON 匯入對應指南
- `docs/schema_tables_spec.md`：5 組 ENUM 與 12 張資料表完整欄位規格書
- `scripts/`：EDM 資料清洗與匯入腳本（待建立）
- `docker-compose.yml`：本地 PostgreSQL 16 開發資料庫

## 啟動本地資料庫

```bash
docker compose up -d
```
