# 零月費雲端測試版部署手冊（Terraform + Vercel + Neon + Cloudflare R2）

本手冊說明如何以 **Terraform** 統一建立與管理 `cy-ecommerce-web` 的零月費雲端測試環境（`staging`），並將手動設定壓縮到最低。

> [!TIP]
> 若要以互動式精靈逐步完成本手冊的憑證取得、`staging.tfvars` 產生、Terraform 套用、資料庫初始化與 R2 圖片同步，可直接執行：
>
> ```bash
> ./scripts/setup-staging-wizard.sh
> ```

---

## 一、最小手動前置準備（無法由 Terraform 自動化）

以下五項需於各平台首次手動取得憑證（切勿提交到 Git）：

1. **Neon API Key**
   - 登入 [Neon Console](https://console.neon.tech/) → Account Settings → API keys → 建立一組 `NEON_API_KEY`。
2. **Cloudflare Account ID、API Token 與 R2 S3 金鑰**
   - 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/)，記錄右上角 **Account ID**。
   - 前往 **My Profile → API Tokens** 建立 Token（權限：`Account / Workers R2 Storage / Edit`），存為 `CLOUDFLARE_API_TOKEN`。
   - 前往 **R2 → Manage R2 API Tokens** 建立一組具備 Object Read & Write 權限的 S3 Token，記錄 `Access Key ID`（供 `AWS_ACCESS_KEY_ID`）與 `Secret Access Key`（供 `AWS_SECRET_ACCESS_KEY`）。
3. **Vercel API Token**
   - 登入 [Vercel](https://vercel.com/) → Account Settings → Tokens → 建立 `VERCEL_API_TOKEN`（請先確認 Vercel 帳號已連結 GitHub `JeterChan/cy-ecommerce-web`）。
4. **Gmail SMTP 應用程式密碼**
   - 依 [ENV_SETUP.md](./ENV_SETUP.md) 開啟 Google 兩步驟驗證並產生 16 碼應用程式密碼，作為 `smtp_pass`。
5. **測試用 LINE Messaging API 頻道**
   - 於 [LINE Developers Console](https://developers.line.biz/console/) 建立測試用 Messaging API Channel，取得：
     - `next_public_line_oa_id`（測試官方帳號 Basic ID，如 `@xxxx`）
     - `next_public_line_oa_url`（`https://line.me/R/ti/p/%40xxxx`）
     - `line_channel_access_token`（Long-lived Channel Access Token）
     - `line_owner_user_id`（Basic settings 最下方的 `Your user ID`，`U` 開頭 33 碼）

---

## 二、以 Terraform 建立雲端設施

1. 複製測試環境變數範本並填入真實值（`staging.tfvars` 已被 `.gitignore` 排除）：
   ```bash
   cp infra/terraform/staging.tfvars.example infra/terraform/staging.tfvars
   ```
2. 匯出三個平台的 API Token：
   ```bash
   export NEON_API_KEY="..."
   export CLOUDFLARE_API_TOKEN="..."
   export VERCEL_API_TOKEN="..."
   ```
3. 初始化、預覽並套用 Terraform：
   ```bash
   terraform -chdir=infra/terraform init
   terraform -chdir=infra/terraform plan -var-file=staging.tfvars
   terraform -chdir=infra/terraform apply -var-file=staging.tfvars
   ```
   套用完成後，Terraform 會自動建立：
   - Neon PostgreSQL 16 專案（新加坡區域 `aws-ap-southeast-1`）
   - Cloudflare R2 Bucket 與公開 `*.r2.dev` 網域
   - Vercel 專案並自動注入 `DATABASE_URL`、`MEDIA_BASE_URL`、隨機 `ADMIN_SESSION_SECRET`、`ROBOTS_DISALLOW_ALL=true`、Gmail SMTP 與測試 LINE 環境變數

---

## 三、資料庫 Schema Migration 與載入種子資料

> [!IMPORTANT]
> 雲端環境的 Schema Migration **必須**由 CI/CD 或開發者透過 **Neon Direct URL**（`neon_database_url_direct`，非 Pooler URL）在 Serverless 應用程式之外執行，切勿於 Next.js 啟動流程中自動執行 DDL。

### 情境 A：全新資料庫（建議）

先執行 `drizzle-kit` 版本化遷移建立 Schema（不會寫入商品或帳號資料，並於 `__drizzle_migrations` 記錄已套用版本）：

```bash
DATABASE_URL="<neon-direct-url>" npm run db:migrate
```

若需要載入 `Catalog Edition` 種子資料與建立後台帳號，再分別執行：

```bash
DATABASE_URL="<neon-direct-url>" npm run db:seed:catalog
DATABASE_URL="<neon-direct-url>" npm run seed:staff -- --email "owner@junying.tw" --password "<請輸入強密碼>"
```

亦可直接使用整合腳本一次依序完成 Migration、Seed 與帳號建立（會自動讀取 Terraform output 的 `neon_database_url_direct`）：

```bash
STAFF_EMAIL="owner@junying.tw" \
STAFF_PASSWORD="<請輸入強密碼>" \
npm run cloud:init-db -- --from-terraform
```

> 若僅需執行 Schema Migration 而略過種子資料，可加上 `--skip-seed`（例如 `npm run cloud:init-db -- --from-terraform --skip-seed`）。

### 情境 B：既有資料庫（舊版手動 SQL 建表）

若資料庫先前已透過 `db/01_schema.sql`、`db/03_staff_and_quote_token.sql`、`db/04_order_form_fields.sql` 建立資料表，尚未有 `__drizzle_migrations` 紀錄：

1. **先備份資料庫**（`pg_dump` 或於 Neon Console 建立 Branch/Snapshot）。
2. 若為測試環境且不需保留資料，建議清空/重建資料庫後依「情境 A」執行 `npm run db:migrate`。
3. 若需保留既有資料，請勿直接執行 `drizzle/0000_baseline.sql`（會因資料表已存在而中止）；應手動建立 `__drizzle_migrations` 並寫入 `drizzle/0000_baseline.sql` 的 SHA-256 `hash` 與 `drizzle/meta/_journal.json` 內對應的 `when`（`created_at`），確認後續 `npm run db:migrate` 不再重跑基線遷移。

> 舊版 `db/01_schema.sql`、`db/03_staff_and_quote_token.sql`、`db/04_order_form_fields.sql` 僅供歷史參考，未來所有 Schema 變更請統一修改 `src/db/schema.ts` 並執行 `npm run db:generate` 產生新的遷移檔。`db/02_seed_edm.sql` 保留作為 `npm run db:seed:catalog` 的種子資料來源。

---

## 四、同步 2,730 張商品圖片至 Cloudflare R2

使用本機已安裝的 `aws` CLI 與 R2 S3 金鑰，將本機商品裁切圖依原相對路徑上傳至 R2 並自動抽查公開網址回傳 `HTTP 200`：

```bash
AWS_ACCESS_KEY_ID="<R2 Access Key ID>" \
AWS_SECRET_ACCESS_KEY="<R2 Secret Access Key>" \
MEDIA_LOCAL_ROOT="/Users/jeterchan/Desktop/駿英EDM" \
npm run cloud:sync-r2 -- --from-terraform
```

> 可先加上 `--dry-run` 確認檔案清單無誤後再正式上傳。

---

## 五、觸發部署與測試站煙霧驗收清單

推送 `main`（或在 Vercel 面板點擊 Redeploy）後，依序確認：

- [ ] **防索引確認**：開啟 `https://<app>.vercel.app/robots.txt` 確認回傳 `Disallow: /`，且檢視頁面原始碼含 `<meta name="robots" content="noindex, nofollow">`。
- [ ] **前台與圖片**：首頁載入 20 筆商品、商品圖片皆自 `*.r2.dev` 正常顯示、貨號搜尋（如 `KM-0846`）與分類篩選正常。
- [ ] **詢價送單與通知**：加入商品並填寫必填住址與測試信箱送出詢價，確認客戶信箱與業主信箱皆收到通知信，且測試 LINE 帳號收到推播。
- [ ] **業主後台 `/admin`**：使用步驟三建立的帳密登入，為該筆詢價單補價、填運費並發佈正式報價，確認客戶收到正式報價信。
- [ ] **客戶自助確認與列印**：開啟專屬 `share_token` 連結確認 8 欄訂購單列印版面，點擊「確認此報價單」，確認雙邊 Email 與業主 LINE 均收到確認通知。
