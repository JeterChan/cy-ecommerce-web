# Proposal

## Why

現行 `scripts/sync-r2-media.mjs` 直接以 `aws s3 sync` 同步整個本機 `MEDIA_LOCAL_ROOT`（預設 `/Users/jeterchan/Desktop/駿英EDM`），僅排除 `.DS_Store`。這會將原始 EDM PDF、解析用 JSON 與 CSV 等非圖片檔案一併上傳至公開讀取（`*.r2.dev`）的 Cloudflare R2 Bucket，造成原稿外流與不必要的儲存空間佔用。對應 GitHub Issue `#27` 與 PRD §7.1。

## What Changes

- 將 R2 媒體同步腳本改為嚴格白名單模式，僅允許同步位於 `cropped_images/` 目錄下且符合圖片副檔名白名單（`.jpg`、`.jpeg`、`.png`、`.webp`）的 `Media Asset`。
- 抽離同步參數與過濾條件建構函式至 `scripts/cloud-init-lib.mjs`，以便單元測試獨立驗證白名單邏輯而不依賴真實 AWS CLI 或網路。
- 強化 `--dry-run` 乾跑預覽輸出，讓操作者在正式上傳前能清楚確認即將同步的檔案範圍與非圖片檔排除規則。

## Capabilities

### New Capabilities

- `r2-media-sync`: 定義將本機 `Media Asset` 同步至公開 Cloudflare R2 Bucket 時的安全篩選規則、乾跑預覽行為與公開讀取抽查機制。

### Modified Capabilities

<!-- 目前尚無既有 specs 需修改 -->

## Impact

- 影響檔案：`scripts/cloud-init-lib.mjs`、`scripts/cloud-init-lib.d.mts`、`scripts/sync-r2-media.mjs` 與新增之對應單元測試。
- 影響系統：雲端 Cloudflare R2 同步流程（`npm run cloud:sync-r2`）。不影響前台、後台或資料庫結構。
- 不含破壞性變更：所有已存在且符合 `cropped_images/` 圖片路徑的 `Media Asset` URL 維持完全相容。
