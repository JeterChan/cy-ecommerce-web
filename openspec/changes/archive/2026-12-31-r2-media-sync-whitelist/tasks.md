# Tasks

## 1. Whitelist Filter & Helper Extraction

- [x] 1.1 在 `scripts/cloud-init-lib.mjs` 與 `scripts/cloud-init-lib.d.mts` 新增 `isWhitelistedMediaPath` 與 `buildR2SyncArgs`（採 `--exclude "*"` 搭配 `cropped_images/` 與圖片副檔名白名單 `.jpg`/`.jpeg`/`.png`/`.webp` 大小寫變體），並確認匯出型別正確
- [x] 1.2 新增對應單元測試（例如 `scripts/cloud-init-lib.test.ts`）驗證白名單接受裁切圖片、排除 `.pdf`/`.json`/`.csv`/`.DS_Store` 與非 `cropped_images/` 檔案，以及 `--dry-run` 參數行為，並執行 `npm run test:unit` 確認通過

## 2. Script Integration & Documentation

- [x] 2.1 更新 `scripts/sync-r2-media.mjs` 改用 `buildR2SyncArgs` 與 `isWhitelistedMediaPath`（同步與公開圖片 `HTTP 200` 抽查皆套用白名單），並確認 `--help` 說明反映白名單規則
- [x] 2.2 執行 `npm run check`（`format:check`、`lint`、`typecheck`、`test:unit`）確認全數通過
- [x] 2.3 使用模擬目錄或本機 `MEDIA_LOCAL_ROOT` 搭配 `--dry-run` 確認輸出清單僅包含 `cropped_images/` 圖片且不含 PDF／JSON／CSV

## Workflow follow-up

- 本變更對應 GitHub Issue `#27`；合併完成後關閉 `#27` 並於適當時機 archive 此 change。
