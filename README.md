# 駿英企業社 B2B 電商與詢價報價平台（cy-ecommerce-web）

## 目錄結構

- `db/01_schema.sql`：PostgreSQL 15+ 完整 DDL（啟動 Docker PostgreSQL 時會自動初始化）
- `docs/PRD.md`：產品需求文件（V1 範圍、商業規則與驗收條件）
- `docs/ARCHITECTURE.md`：系統架構文件（Infra、後端、前端與資料模型）
- `scripts/`：EDM 資料清洗與匯入腳本（待建立）
- `docker-compose.yml`：本地 PostgreSQL 16 開發資料庫

## 啟動本地資料庫

```bash
docker compose up -d
```
