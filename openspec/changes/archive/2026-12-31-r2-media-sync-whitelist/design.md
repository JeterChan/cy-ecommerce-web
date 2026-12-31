# Design

## Context

`scripts/sync-r2-media.mjs` 目前呼叫 `aws s3 sync` 同步整個 `MEDIA_LOCAL_ROOT`，僅帶入 `--exclude ".DS_Store"` 與 `--exclude "*/.DS_Store"`。在 `scripts/cloud-init-lib.mjs` 中已集中管理設定解析（`resolveR2SyncConfig`），專案測試框架為 Vitest（`unit` project 不依賴 DB）。動機請見 `proposal.md - Why`。

## Goals / Non-Goals

**Goals:**

- 將 `aws s3 sync` 的過濾規則改為先 `--exclude "*"`，再以 `--include` 白名單僅放行 `*/cropped_images/*.{jpg,jpeg,png,webp}`（含大小寫副檔名）。
- 在 `scripts/cloud-init-lib.mjs` 新增純函式 `buildR2SyncArgs(...)` 與 `isWhitelistedMediaPath(...)`，方便以 Vitest 單元測試完整覆蓋。
- 公開圖片 `HTTP 200` 抽查函式 `findFirstImageRelativePath` 亦重用相同白名單條件。

**Non-Goals:**

- 不重寫為 AWS SDK v3（沿用 `aws s3 sync` CLI 並保持既有環境變數與 `--from-terraform` 體驗）。
- 不自動刪除遠端 R2 Bucket 既有的非圖片物件（若曾誤傳，由維運手動清理）。

## Architecture & Flow

### 架構圖

```mermaid
flowchart LR
  Local["本機 EDM 目錄 (MEDIA_LOCAL_ROOT)"] --> Script["scripts/sync-r2-media.mjs"]
  Script --> Lib["scripts/cloud-init-lib.mjs\n(isWhitelistedMediaPath / buildR2SyncArgs)"]
  TF["Terraform Outputs\n(--from-terraform)"] -.-> Script
  Lib --> AWS["aws s3 sync\n(--exclude '*' + 圖片白名單)"]
  AWS --> R2["Cloudflare R2 Bucket\n(APAC)"]
  R2 --> Pub["R2 公開網域\n(*.r2.dev)"]
  Script -.->|"非 dry-run: HEAD 抽查"| Pub
```

### 流程圖

```mermaid
flowchart TD
  Start["執行 npm run cloud:sync-r2"] --> Flags{"是否含 --from-terraform？"}
  Flags -->|是| ReadTF["讀取 Terraform r2_* outputs"]
  Flags -->|否| ValidateEnv["驗證 ENV 與本機目錄"]
  ReadTF --> ValidateEnv
  ValidateEnv --> BuildArgs["buildR2SyncArgs() 組裝白名單與 --dryrun"]
  BuildArgs --> Sync["執行 aws s3 sync"]
  Sync --> IsDry{"是否為 --dry-run？"}
  IsDry -->|是| DoneDry["輸出預覽結果並結束"]
  IsDry -->|否| HasPub{"是否設定 R2_PUBLIC_BASE_URL？"}
  HasPub -->|否| DoneNoProbe["略過抽查並結束"]
  HasPub -->|是| FindImg["以 isWhitelistedMediaPath 選出首張圖片"]
  FindImg --> Probe["HEAD 請求驗證 HTTP 200"]
  Probe -->|200| DoneOK["同步完成"]
  Probe -->|非 200| Fail["拋出錯誤並結束"]
```

## Decisions

### Decision 1: 使用 `aws s3 sync` 的 `--exclude "*"` + `--include` 白名單順序

AWS CLI S3 filter 的評估順序為由後往前覆蓋，因此先放 `--exclude "*"` 再逐一列出 `--include "*/cropped_images/*.jpg"` 等模式（搭配常見大寫變體或副檔名列表），能確保任何不在 `cropped_images/` 或非圖片副檔名的檔案皆被忽略。同時保留 `--include "cropped_images/*.jpg"` 以支援使用者將 `MEDIA_LOCAL_ROOT` 直接指向單一期別資料夾。

- **Alternative considered**: 在 Node.js 自行遞迴收集檔案並逐一呼叫 `aws s3 cp`。缺點是喪失 `aws s3 sync` 的增量比對與平行上傳效率，且腳本複雜度明顯增加。

### Decision 2: 抽離純函式至 `scripts/cloud-init-lib.mjs`

將同步參數組裝與路徑白名單判斷抽離為純函式（與既有 `resolveR2SyncConfig` 同處），可直接在 Vitest `unit` project 中驗證所有邊界條件。

## Risks / Trade-offs

- **[Risk]** AWS CLI `--include` glob 區分大小寫 → **Mitigation**: 明確包含 `.jpg`/`.JPG`、`.jpeg`/`.JPEG`、`.png`/`.PNG`、`.webp`/`.WEBP`（或常見小寫與大寫變體），並在單元測試驗證。
- **[Risk]** 既有本機資料夾若包含子層級更深的 `cropped_images/` 路徑 → **Mitigation**: 使用 `*/cropped_images/*` 與 `cropped_images/*` 兩種前綴涵蓋常見目錄配置。
