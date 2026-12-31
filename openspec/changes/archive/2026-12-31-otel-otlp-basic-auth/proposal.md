# Proposal

## Why

雲端 `staging` 環境採用 Grafana Cloud 免費層收集 OpenTelemetry Traces，其 OTLP HTTP 端點要求以 HTTP `Authorization: Basic ...` 標頭進行認證。然而目前 `src/instrumentation.node.ts` 僅傳入 `url`，未解析與套用 `OTEL_EXPORTER_OTLP_HEADERS`，且 Terraform / Vercel 環境變數設定尚未預留該參數，導致 `staging` 無法將 HTTP 與 PostgreSQL Trace Spans 送達 Grafana Cloud。對應 GitHub Issue `#28` 與 ARCHITECTURE §2.3。

## What Changes

- 在 `src/instrumentation.node.ts` 新增 `OTEL_EXPORTER_OTLP_HEADERS` 解析邏輯（支援標準 OTel key-value 格式與 `Basic ...` 等含等號或冒號的值，並支援 URL percent-decoding），傳遞給 `OTLPTraceExporter`。
- 當 `OTEL_EXPORTER_OTLP_HEADERS` 未設定、為空白或包含無效項目時，安全略過無效標頭或維持無標頭模式，確保應用程式啟動與正常請求不受影響。
- 在 `infra/terraform/variables.tf` 與 `infra/terraform/main.tf` 新增可選且標記為 `sensitive` 的 `otel_exporter_otlp_endpoint`、`otel_exporter_otlp_headers` 與 `otel_service_name` 變數與 Vercel 環境變數資源。

## Capabilities

### New Capabilities

- `otel-trace-export`: 定義 Node 執行期 OpenTelemetry Trace Exporter 的端點設定、認證標頭解析與靜默降級行為。

### Modified Capabilities

<!-- 目前尚無既有 specs 需修改 -->

## Impact

- 影響檔案：`src/instrumentation.node.ts`、`src/instrumentation.node.test.ts`、`infra/terraform/variables.tf`、`infra/terraform/main.tf`。
- 影響系統：Vercel `staging`／`production` 執行期遙測匯出與 Terraform IaC 配置。不影響前台、後台或資料庫行為。
- 不含破壞性變更：未設定 `OTEL_EXPORTER_OTLP_HEADERS` 的本地環境維持既有運作方式。
