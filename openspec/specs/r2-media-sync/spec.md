# r2-media-sync Specification

## Purpose

確保本機 `Media Asset` 同步至公開 Cloudflare R2 Bucket 時僅包含允許公開發布的裁切圖片，避免原始 PDF、JSON、CSV 等內部資料外流，並支援上傳前預覽與公開讀取驗證。

## Requirements

### Requirement: Media Asset sync enforces directory and image extension whitelist

The system SHALL only upload files located inside a `cropped_images/` directory whose filename extension matches the image whitelist (`.jpg`, `.jpeg`, `.png`, `.webp`, case-insensitive) when syncing `Media Asset` files to Cloudflare R2.

#### Scenario: Non-image files are excluded from sync

- **WHEN** the local EDM root directory contains `.pdf`, `.json`, `.csv`, `.DS_Store`, or files outside `cropped_images/`
- **THEN** the sync command excludes those files and does not upload them to Cloudflare R2

#### Scenario: Valid cropped images are included in sync

- **WHEN** the local EDM root directory contains `<edition>/cropped_images/<file>.jpg` (or `.jpeg`, `.png`, `.webp`, including uppercase extensions)
- **THEN** the sync command includes those files while preserving their relative object key path under the bucket

### Requirement: Sync supports dry-run preview without modifying R2

The system SHALL support a `--dry-run` mode that previews the files matching the whitelist without uploading any objects or probing public URLs.

#### Scenario: Dry-run mode previews matching files only

- **WHEN** the operator runs the R2 sync command with `--dry-run`
- **THEN** the command prints the previewed sync operations, makes no modifications to Cloudflare R2, and skips the post-sync HTTP `200` probe

### Requirement: Post-sync public readability verification uses whitelisted image only

The system SHALL select its post-sync public HTTP `200` probe target exclusively from files matching the `cropped_images/` image whitelist when `R2_PUBLIC_BASE_URL` is configured.

#### Scenario: Post-sync probe checks a valid uploaded image

- **WHEN** a non-dry-run sync completes and `R2_PUBLIC_BASE_URL` is set
- **THEN** the command sends a `HEAD` request to a whitelisted image under `cropped_images/` and fails if the response status is not `200`
