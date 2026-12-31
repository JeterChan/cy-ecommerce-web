# Tasks

## 1. OTLP Header Parsing

- [x] 1.1 在 `src/instrumentation.node.ts` 實作 `parseOtlpHeaders`（逗號分隔、以第一個 `=` 切割保留 Base64 `=`、安全 `decodeURIComponent`、忽略無效條目）並在有有效標頭時傳遞給 `OTLPTraceExporter`
- [x] 1.2 擴充 `src/instrumentation.node.test.ts` 覆蓋 Basic Auth percent-decoding、尾端 `==`、多組標頭、空白與無效條目靜默降級，執行 `npm run test:unit` 確認通過

## 2. Terraform & Verification

- [x] 2.1 在 `infra/terraform/variables.tf` 新增可選的 `otel_exporter_otlp_endpoint`、`otel_service_name` 與 `otel_exporter_otlp_headers`（`sensitive = true`），並於 `infra/terraform/main.tf` 對應建立 Vercel 環境變數資源（空值自動略過）
- [x] 2.2 執行 `terraform fmt -check -recursive` 與 `terraform -chdir=infra/terraform validate`（若環境已安裝 Terraform）以及 `npm run check`，確認全數通過

## Workflow follow-up

- 本變更對應 GitHub Issue `#28`；合併完成後關閉 `#28` 並於適當時機 archive 此 change。
