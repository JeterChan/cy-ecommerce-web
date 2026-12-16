---
status: accepted
---

# 0003：裁切商品圖片採外部媒體目錄與環境變數前綴託管

三份 EDM 共產出 2,730 張高解析裁切圖，若直接置入專案 `public/` 並納入 Git 會大幅膨脹版本庫並拖慢部署。我們決定在開發期由專案外的本機媒體目錄掛載提供 `/media/...`，正式上線時批次同步至 Cloudflare R2（或相容 S3 物件儲存），並統一透過 `MEDIA_BASE_URL` 環境變數切換，資料庫僅存相對路徑 `local_path` 而不寫死網域。

## Considered Options

- 直接將 2,730 張圖放進 repo `public/`（已拒絕：Git 體積過大且難以維護 CDN 快取）。
- 開發初期即強制綁定 Cloudflare R2（已拒絕：增加本地開發與離線測試門檻）。
