# otel-trace-export Specification

## Purpose

確保應用程式在 Node 執行期能透過環境變數設定 OpenTelemetry OTLP Trace Exporter 的認證標頭，支援 Grafana Cloud Basic Auth 串接，並在未設定或格式不完整時維持靜默降級而不影響服務可用性。

## Requirements

### Requirement: OTLP trace exporter parses and attaches authentication headers

The system SHALL parse `OTEL_EXPORTER_OTLP_HEADERS` in standard comma-separated `key=value` format (preserving `=` characters inside values such as Base64-encoded Basic Auth tokens and decoding percent-encoded values) and pass the resulting headers map to the OTLP trace exporter when an endpoint is configured.

#### Scenario: Basic Auth header is forwarded to OTLP exporter

- **WHEN** `OTEL_EXPORTER_OTLP_ENDPOINT` is set and `OTEL_EXPORTER_OTLP_HEADERS` contains `Authorization=Basic%20dXNlcjpwYXNz==`
- **THEN** the exporter is initialized with header `Authorization` set to `Basic dXNlcjpwYXNz==`

#### Scenario: Multiple headers are parsed correctly

- **WHEN** `OTEL_EXPORTER_OTLP_HEADERS` contains multiple comma-separated pairs such as `Authorization=Basic abc,X-Scope-OrgID=tenant-1`
- **THEN** the exporter receives both `Authorization` and `X-Scope-OrgID` headers with trimmed keys and values

### Requirement: Missing or malformed OTLP headers degrade silently

The system SHALL ignore empty or malformed header entries and SHALL start normally without headers when `OTEL_EXPORTER_OTLP_HEADERS` is unset or yields no valid pairs.

#### Scenario: Unset or blank headers omit headers option

- **WHEN** `OTEL_EXPORTER_OTLP_ENDPOINT` is set and `OTEL_EXPORTER_OTLP_HEADERS` is unset or whitespace only
- **THEN** the exporter is initialized with only the `url` option and no `headers` property

#### Scenario: Malformed header pairs are skipped without throwing

- **WHEN** `OTEL_EXPORTER_OTLP_HEADERS` contains an entry without `=` or with an empty key
- **THEN** the invalid entry is skipped, valid entries are still forwarded, and instrumentation startup does not throw an error

### Requirement: Infrastructure exposes sensitive OTLP configuration variables

The deployment infrastructure configuration SHALL allow supplying optional OTLP endpoint, service name, and sensitive OTLP headers as Vercel environment variables without requiring them to be non-empty.

#### Scenario: OTLP headers are provisioned as sensitive when provided

- **WHEN** `otel_exporter_otlp_headers` is set to a non-empty value in Terraform variables
- **THEN** Terraform configures `OTEL_EXPORTER_OTLP_HEADERS` on the Vercel project with `sensitive = true`

#### Scenario: Empty OTLP variables are omitted safely

- **WHEN** `otel_exporter_otlp_endpoint` or `otel_exporter_otlp_headers` is left empty
- **THEN** Terraform does not fail validation and omits the corresponding environment variable resource
