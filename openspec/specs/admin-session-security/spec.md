# admin-session-security Specification

## Purpose

確保 `Staff` 後台在正式環境使用足夠強度且非公開範例的 `ADMIN_SESSION_SECRET` 簽章與驗證 Session Cookie，防止因環境變數漏設或沿用預設值而導致管理員權限遭偽造。

## Requirements

### Requirement: Production requires a strong non-default session secret

The system SHALL reject missing, blank, insecure placeholder, or short (fewer than 32 characters) `ADMIN_SESSION_SECRET` values when `NODE_ENV` is `"production"` and no explicit override secret is passed to session token creation or verification.

#### Scenario: Missing secret in production throws error

- **WHEN** `NODE_ENV` is `"production"` and `ADMIN_SESSION_SECRET` is unset or whitespace only
- **THEN** creating or verifying a `Staff` session token throws an error instead of falling back to a default secret

#### Scenario: Known placeholder secret in production throws error

- **WHEN** `NODE_ENV` is `"production"` and `ADMIN_SESSION_SECRET` equals `"cy-ecommerce-dev-session-secret-change-in-prod"` or `"change-this-to-a-long-random-secret"`
- **THEN** creating or verifying a `Staff` session token throws an error

#### Scenario: Short secret in production throws error

- **WHEN** `NODE_ENV` is `"production"` and `ADMIN_SESSION_SECRET` has fewer than 32 characters after trimming
- **THEN** creating or verifying a `Staff` session token throws an error

#### Scenario: Strong secret in production succeeds

- **WHEN** `NODE_ENV` is `"production"` and `ADMIN_SESSION_SECRET` is at least 32 characters and not a known placeholder
- **THEN** creating and verifying a `Staff` session token succeeds and accepts the signed token

### Requirement: Non-production environments retain development fallback

The system SHALL keep the development fallback secret when `NODE_ENV` is not `"production"` so local development and automated tests operate without mandatory production secret configuration.

#### Scenario: Unset secret in development or test uses fallback

- **WHEN** `NODE_ENV` is `"development"` or `"test"` and `ADMIN_SESSION_SECRET` is unset
- **THEN** creating and verifying a `Staff` session token succeeds consistently without throwing an error
