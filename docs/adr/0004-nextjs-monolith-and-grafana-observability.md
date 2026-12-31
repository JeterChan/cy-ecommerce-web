---
status: accepted (partially superseded by docs/ARCHITECTURE.md — 2026-12-30)
---

> **更新註記（2026-12-30）**：本 ADR 的 Next.js 單體全端架構與 OpenTelemetry 方向持續沿用；但雲端部署平台已改採 **Vercel (`sin1`) + Neon PostgreSQL 16 + Cloudflare R2 (`APAC`)**，且雲端 `staging` 可觀測性改接 **Grafana Cloud 免費層**（本地開發仍保留 Docker Compose `observability` profile）。最新設計請見 [`docs/ARCHITECTURE.md`](../ARCHITECTURE.md)。

# 0004：採用 Next.js 全端一體架構與 Grafana Stack 可觀測性

為兼顧 B2B 商品貨號 SEO 搜尋、前後台共用 TypeScript 型別以及家庭式小公司的低維運成本，本系統採用 Next.js（App Router + TypeScript + Tailwind CSS）全端一體架構，並以標準 Docker 容器化保持部署彈性（地端 VPS 或雲端皆可運作）。可觀測性統一採用 OpenTelemetry 匯出至 Grafana Stack（Tempo 追蹤、Loki 結構化日誌、Prometheus 指標與 Grafana 儀表板），透過 Next.js 原生 `instrumentation.ts` 串接 HTTP、Server Component 與 PostgreSQL 查詢追蹤。

## Considered Options

- 前後端分離（React + FastAPI / NestJS）：需維護跨服務 API 契約、雙重部署與跨服務 Trace 傳遞，對單人維運團隊過重。
- 託管式商業 APM（Datadog / Vercel Analytics）：有長期訂閱費用與平台鎖定風險，不符合自控 Grafana Stack 需求。
