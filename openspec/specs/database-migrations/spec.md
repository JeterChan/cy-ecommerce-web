# database-migrations Specification

## Purpose

建立以 Drizzle Schema 為單一事實來源的版本化資料庫遷移機制，將結構演進（DDL）與 `Catalog Edition`／`Staff` 種子資料徹底分離，使本地開發、CI 測試與雲端 Neon PostgreSQL 皆能可重現且安全地演進資料庫。

## Requirements

### Requirement: Database schema evolves via versioned migrations

The system SHALL manage database schema creation and evolution through versioned `drizzle-kit` migration files tracked in the `__drizzle_migrations` table, with `src/db/schema.ts` as the single source of truth.

#### Scenario: Fresh PostgreSQL 16 database migrates cleanly

- **WHEN** the migration command is executed against an empty PostgreSQL 16 database
- **THEN** all application tables, enums, indexes, and extensions required by the application are created and recorded in `__drizzle_migrations`

#### Scenario: Re-running migrations is idempotent

- **WHEN** the migration command is executed again against an already migrated database
- **THEN** no previously applied migration is re-executed and the command exits successfully

### Requirement: Schema migrations are separated from seed data

The system SHALL separate schema migration execution from loading `Catalog Edition` seed data and creating `Staff` accounts, exposing independent commands for each step.

#### Scenario: Migration does not insert catalog or staff rows

- **WHEN** only the schema migration command is executed on an empty database
- **THEN** the tables exist with zero `products`, `catalog_editions`, and `staff_users` rows

#### Scenario: Catalog seed runs independently after migration

- **WHEN** the catalog seed command is executed after migrations on a fresh database
- **THEN** the `Catalog Edition`, `Product`, `Variant`, `catalog_items`, and `Media Asset` records are loaded without modifying schema migration history

### Requirement: Cloud migrations target Direct Database URL outside Serverless runtime

The system SHALL require cloud schema migrations to be executed externally (via CI/CD or operator CLI) using the direct PostgreSQL connection URL rather than automatically during Serverless application boot.

#### Scenario: CI and cloud init use direct migration command

- **WHEN** CI integration tests or cloud initialization instructions run against a target PostgreSQL 16 instance
- **THEN** they apply migrations through the versioned migration command using the direct database URL before running tests or seeding data
