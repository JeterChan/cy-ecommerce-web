# public-api-protection Specification

## Purpose

為公開免登入端點（送出詢價、單號查詢與後台登入）建立跨 Serverless 實例一致的 PostgreSQL 速率限制與 Honeypot 防機器人護欄，防止惡意刷單耗盡寄信與 LINE 推播配額並降低暴力猜測風險。

## Requirements

### Requirement: Public endpoints enforce PostgreSQL-backed per-IP rate limits

The system SHALL track request counts per client IP and endpoint in a PostgreSQL fixed-window rate-limit table and MUST return HTTP `429` with a `Retry-After` header when a client exceeds the configured threshold within the window.

#### Scenario: Quote submission exceeds per-IP limit

- **WHEN** a client IP sends more than 5 `POST /api/quotes` requests within 10 minutes
- **THEN** subsequent requests within the active window return HTTP `429` with a positive `Retry-After` header and do not create a `Quote` or send notifications

#### Scenario: Quote lookup exceeds per-IP limit

- **WHEN** a client IP sends more than 10 `POST /api/quotes/lookup` requests within 5 minutes
- **THEN** subsequent requests within the active window return HTTP `429` with a `Retry-After` header

#### Scenario: Admin login exceeds per-IP limit

- **WHEN** a client IP sends more than 5 `POST /api/admin/auth/login` attempts within 15 minutes
- **THEN** subsequent login attempts within the active window return HTTP `429` with a `Retry-After` header

#### Scenario: Requests within limit succeed and different IPs are isolated

- **WHEN** a client IP stays within the window threshold or a request arrives from a different IP address
- **THEN** the system processes the request normally without returning HTTP `429`

### Requirement: Expired rate-limit windows reset atomically

The system SHALL atomically reset a rate-limit counter back to `1` once the window expiration timestamp has passed and periodically remove expired entries from the rate-limit table.

#### Scenario: Counter resets after window expires

- **WHEN** a client IP whose previous window `reset_at` timestamp is in the past sends a new request
- **THEN** the system resets the counter to `1` for a fresh window and allows the request

### Requirement: Quote submission rejects non-empty honeypot field

The system SHALL include a hidden `website` honeypot field in the `Quote Draft` submission form and MUST reject any `POST /api/quotes` request containing a non-empty `website` value before writing to the database or triggering notifications.

#### Scenario: Automated bot fills hidden website field

- **WHEN** a client submits `POST /api/quotes` with a non-empty `website` value (such as `"https://spam.example.com"`)
- **THEN** the API returns HTTP `400`, does NOT insert a `Quote` row, and does NOT send Email or LINE notifications

#### Scenario: Human customer leaves hidden website field empty

- **WHEN** a `Customer` submits `POST /api/quotes` with `website` omitted or blank
- **THEN** the request proceeds through normal validation, `Quote` creation, and notification delivery
