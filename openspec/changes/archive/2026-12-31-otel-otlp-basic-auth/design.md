# Design

## Context

`src/instrumentation.node.ts` 負責在 Node runtime 啟動 OpenTelemetry `NodeSDK`，並已具備 `OTEL_SDK_DISABLED === "true"` 或缺少 `OTEL_EXPORTER_OTLP_ENDPOINT` 時靜默略過的設計。`src/instrumentation.node.test.ts` 已以 Vitest mock 覆蓋此模組。Terraform 配置位於 `infra/terraform/variables.tf` 與 `infra/terraform/main.tf`。動機請見 `proposal.md - Why`。

## Goals / Non-Goals

**Goals:**

- 在 `src/instrumentation.node.ts` 新增純函式 `parseOtlpHeaders(raw?: string)`，符合 OpenTelemetry 規範的逗號分隔 `key=value` 格式。
- 當解析出至少一組有效標頭時，才將 `headers` 屬性傳入 `OTLPTraceExporter`。
- 在 Terraform 新增 `otel_exporter_otlp_endpoint`、`otel_service_name` 與 `otel_exporter_otlp_headers`（`sensitive = true`），且皆為可選預設空字串。

**Non-Goals:**

- 不更改日誌輸出架構（Loki / Pino）或新增自訂 OTel exporter 套件。
- 不在此變更中直接寫入真實 Grafana Cloud 憑證至版控。

## Architecture & Flow

### 架構圖

```mermaid
flowchart LR
  TF["Terraform IaC\n(variables.tf / main.tf)"] -->|"設定環境變數 (含 sensitive)"| Vercel["Vercel Env Vars\n(OTEL_EXPORTER_OTLP_*)"]
  Vercel --> Inst["src/instrumentation.node.ts\n(registerNodeInstrumentation)"]
  Inst --> Parser["parseOtlpHeaders()"]
  Parser --> Exporter["OTLPTraceExporter\n(HTTP + Headers)"]
  SDK["OpenTelemetry NodeSDK\n(Http / Pg Instrumentation)"] --> Exporter
  Exporter -->|"HTTPS OTLP /v1/traces\n(Authorization: Basic ...)"| Grafana["Grafana Cloud\n(Tempo Traces)"]
```

### 流程圖

```mermaid
flowchart TD
  Start["Node Runtime 啟動"] --> Disabled{"OTEL_SDK_DISABLED == 'true'？"}
  Disabled -->|是| Skip["靜默略過 NodeSDK"]
  Disabled -->|否| Endpoint{"OTEL_EXPORTER_OTLP_ENDPOINT 有值？"}
  Endpoint -->|否| Skip
  Endpoint -->|是| Parse["parseOtlpHeaders(OTEL_EXPORTER_OTLP_HEADERS)"]
  Parse --> HasHeaders{"解析出有效標頭？"}
  HasHeaders -->|是| InitWithHeaders["建立 OTLPTraceExporter({ url, headers })"]
  HasHeaders -->|否| InitNoHeaders["建立 OTLPTraceExporter({ url })"]
  InitWithHeaders --> StartSDK["建立並啟動 NodeSDK"]
  InitNoHeaders --> StartSDK
  StartSDK --> Export["非同步匯出 HTTP 與 Pg Trace Spans"]
```

## Decisions

### Decision 1: 使用 `indexOf("=")` 分割 key/value 並安全執行 `decodeURIComponent`

HTTP Basic Auth 的 Base64 值尾端常包含 `=` 或 `==`，因此不可使用 `split("=")` 破壞值內容，改以第一個 `=` 的位置切割。對於 percent-encoded 空白（如 `Basic%20...`），先以 `try { decodeURIComponent(value) } catch { value }` 安全解碼，避免無效編碼導致啟動崩潰。

- **Alternative considered**: 依賴 `@opentelemetry/exporter-trace-otlp-http` 內建的環境變數讀取。缺點是當程式顯式傳入 `new OTLPTraceExporter({ url })` 且想在測試中注入 mock `env` 驗證行為時，顯式解析與傳遞 `headers` 更明確且可測。

### Decision 2: Terraform 以條件建立 Vercel 敏感環境變數

比照 `smtp_pass`、`line_channel_access_token`、`line_owner_user_id` 的既有模式：

- `otel_exporter_otlp_endpoint` 與 `otel_service_name` 放入 `local.plain_vercel_env_vars`（空字串自動略過）。
- `otel_exporter_otlp_headers` 使用獨立的 `vercel_project_environment_variable` 資源搭配 `sensitive = true` 與 `count = nonsensitive(var.otel_exporter_otlp_headers != "") ? 1 : 0`。

## Risks / Trade-offs

- **[Risk]** `OTEL_EXPORTER_OTLP_HEADERS` 若誤填為未 encode 的逗號或非法值可能導致匯出 401 → **Mitigation**: 文件與變數 description 明確標註標準 `Authorization=Basic%20<base64>` 格式；無效條目略過且不影響應用程式啟動。
