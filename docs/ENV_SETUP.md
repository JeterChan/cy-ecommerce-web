# 環境變數設定與補齊指南（`ENV_SETUP.md`）

本文件列出 `cy-ecommerce-web` 在本地開發與正式上線時需要設定的所有環境變數，特別標示**必須由您自行補齊的金鑰與資訊**。

- 本地開發請寫在專案根目錄的 `.env.local`（已被 `.gitignore` 排除，切勿提交到 Git）。
- 完整範本可參考專案根目錄的 [`.env.example`](../.env.example)。

---

## 一、核心必填設定（上線前務必修改）

| 變數名稱                  |      是否必填      | 預設／範例值                                                             | 說明與補齊方式                                                                                                                         |
| ------------------------- | :----------------: | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`            |        必填        | `postgresql://cy_admin:cy_dev_password@localhost:5432/cy_ecommerce`      | PostgreSQL 16 連線字串。正式環境請改用正式資料庫帳號、強密碼與主機位址。                                                               |
| `TEST_DATABASE_URL`       |      僅測試用      | `postgresql://cy_admin:cy_dev_password@localhost:5432/cy_ecommerce_test` | 執行 `npm test` 時使用的獨立測試資料庫，避免污染正式資料。                                                                             |
| `ADMIN_SESSION_SECRET`    | **必填（須替換）** | `change-this-to-a-long-random-secret`                                    | 業主後台登入 Cookie 的 HMAC-SHA256 簽章密鑰。正式上線前請用 `openssl rand -hex 32` 產生至少 32 字元的隨機字串。                        |
| `APP_BASE_URL`            | **必填（須替換）** | `http://localhost:3000`                                                  | 網站對外公開網址（不含結尾斜線，例如 `https://shop.junying.tw`），用於寄出的 Email 與 LINE 推播中的報價單／後台連結。                  |
| `MEDIA_BASE_URL`          |        必填        | `/api/media`                                                             | 商品圖片 URL 前綴。本地開發維持 `/api/media`；若正式上線改用 Cloudflare R2／S3 CDN，改為公開 CDN 網域（如 `https://cdn.junying.tw`）。 |
| `MEDIA_LOCAL_ROOT`        |      本地必填      | `/Users/jeterchan/Desktop/駿英EDM`                                       | 當 `MEDIA_BASE_URL=/api/media` 時，後端讀取本地商品裁切圖的根目錄路徑。                                                                |
| `ROBOTS_DISALLOW_ALL`     |  測試環境建議開啟  | `false`（測試站設 `true`）                                               | 設為 `true` 時 `/robots.txt` 回傳 `Disallow: /` 且全站輸出 `noindex, nofollow`，防止測試站被搜尋引擎收錄。                             |
| `PG_POOL_MAX`             |        選填        | `5`                                                                      | PostgreSQL 連線池上限，Serverless 環境（Vercel + Neon）建議維持保守值 `5`。                                                            |
| `PG_POOL_IDLE_TIMEOUT_MS` |        選填        | `10000`                                                                  | PostgreSQL 閒置連線回收毫秒數。                                                                                                        |

---

## 二、Email 自動通知設定（SMTP — 建議上線前補齊）

系統會在以下節點自動寄信：

- **客戶端**：(1) 送出詢價單收執聯 (2) 業主完成正式報價通知 (3) 客戶確認訂購單成立通知。
- **業主端**：(1) 收到新詢價單提醒 (2) 客戶確認報價單提醒。

> **開發環境降級機制**：若 `SMTP_HOST` 留空，系統**不會報錯**，會自動將信件內容輸出到結構化 Log，不影響本地測試。

| 變數名稱             |     是否必填     | 範例值（以 Gmail 為例）                 | 說明與補齊方式                                               |
| -------------------- | :--------------: | --------------------------------------- | ------------------------------------------------------------ |
| `OWNER_NOTIFY_EMAIL` | **建議自行補齊** | `owner@junying.tw`                      | 業主接收「新詢價單」與「客戶已確認」提醒的信箱。             |
| `SMTP_HOST`          |   **上線必填**   | `smtp.gmail.com`                        | SMTP 伺服器位址（支援 Gmail、Google Workspace 或企業信箱）。 |
| `SMTP_PORT`          |     上線必填     | `587`（或 SSL 用 `465`）                | SMTP 連接埠。                                                |
| `SMTP_SECURE`        |     上線必填     | `false`（port 587）／`true`（port 465） | 是否使用隱式 TLS。                                           |
| `SMTP_USER`          |   **上線必填**   | `yourname@gmail.com`                    | SMTP 登入帳號。                                              |
| `SMTP_PASS`          |   **上線必填**   | `xxxx xxxx xxxx xxxx`                   | SMTP 密碼或應用程式密碼（切勿使用個人 Google 登入密碼）。    |
| `SMTP_FROM`          |     建議設定     | `"駿英企業社 <yourname@gmail.com>"`     | 寄件者顯示名稱與信箱（Gmail 通常要求與 `SMTP_USER` 一致）。  |

### 若使用 Gmail／Google Workspace，如何取得 `SMTP_PASS`（應用程式密碼）？

1. 登入您的 Google 帳號，前往「Google 帳戶 → 安全性」，確認已開啟 **兩步驟驗證（2-Step Verification）**。
2. 在安全性頁面搜尋 **「應用程式密碼（App passwords）」**。
3. 新增一個應用程式名稱（例如 `駿英網站寄信`），系統會產生一組 **16 碼密碼**。
4. 將該 16 碼填入 `SMTP_PASS`（去掉空白即可），`SMTP_HOST=smtp.gmail.com`、`SMTP_PORT=587`、`SMTP_SECURE=false`。

---

## 三、LINE 官方帳號與業主推播設定

### 3.1 前台 LINE 官方帳號導流（QR Code 與加好友按鈕）

| 變數名稱                  |    是否必填    | 目前預設值                           | 說明                                                                                                                |
| ------------------------- | :------------: | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_LINE_OA_ID`  | 選填（有預設） | `@066bmnnh`                          | 顯示於網站頁首、頁尾、報價單表頭與 LINE 卡片的官方帳號 ID。                                                         |
| `NEXT_PUBLIC_LINE_OA_URL` | 選填（有預設） | `https://line.me/R/ti/p/%40066bmnnh` | 「加入 LINE 官方帳號好友」按鈕與 QR Code 指向的網址。若未來更換短網址（如 `https://lin.ee/xxxx`）可直接覆蓋此變數。 |

### 3.2 業主端即時 LINE 推播（選配，自行補齊即可啟用）

> 若尚未設定以下兩項，系統會自動跳過 LINE 推播，改由 Email 通知業主，不影響任何功能。

| 變數名稱                    |      是否必填      | 範例值                              | 說明與取得方式                                                                 |
| --------------------------- | :----------------: | ----------------------------------- | ------------------------------------------------------------------------------ |
| `LINE_CHANNEL_ACCESS_TOKEN` | 選配（需自行申請） | `（長字串 Token）`                  | LINE Messaging API 的 Channel Access Token（Long-lived）。                     |
| `LINE_OWNER_USER_ID`        | 選配（需自行取得） | `Uxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx` | **業主本人**在該官方帳號下的 LINE `userId`（`U` 開頭共 33 碼，不是 LINE ID）。 |

### 如何取得 `LINE_CHANNEL_ACCESS_TOKEN` 與 `LINE_OWNER_USER_ID`？

1. 前往 [LINE Official Account Manager](https://manager.line.biz/)，選擇駿英官方帳號（`@066bmnnh`）→ 設定 → **Messaging API** → 啟用 Messaging API，並連結至 [LINE Developers Console](https://developers.line.biz/console/)。
2. 在 LINE Developers Console 進入該 Messaging API Channel → **Messaging API 分頁**，捲到最下方點擊 **Channel access token (long-lived) → Issue**，複製填入 `LINE_CHANNEL_ACCESS_TOKEN`。
3. 同一頁面的 **Basic settings 分頁**最下方即可看到「**Your user ID**」（即開發者本人的 `userId`）；若業主不是開發者帳號，可讓業主先加入官方帳號好友並傳送一則訊息，再從 Webhook 事件的 `events[0].source.userId` 取得業主的 `userId`，填入 `LINE_OWNER_USER_ID`。

---

## 四、可觀測性（Observability / Grafana Stack，選配）

| 變數名稱                      | 是否必填 | 預設值                  | 說明                                                                                                                             |
| ----------------------------- | :------: | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `OTEL_SERVICE_NAME`           |   選填   | `cy-ecommerce-web`      | OpenTelemetry 服務名稱。                                                                                                         |
| `OTEL_EXPORTER_OTLP_ENDPOINT` |   選填   | `http://localhost:4318` | Tempo／OTLP HTTP 接收端點。本地透過 `docker compose --profile observability up -d` 即可於 `http://localhost:3001` 開啟 Grafana。 |
| `LOG_LEVEL`                   |   選填   | `info`                  | Pino 結構化日誌等級（`debug` / `info` / `warn` / `error`）。                                                                     |

---

## 五、正式上線前檢查清單

- [ ] 已更換 `ADMIN_SESSION_SECRET` 為隨機高強度密鑰（`openssl rand -hex 32`）
- [ ] 已透過 `npm run seed:staff` 建立正式業主後台帳號與強密碼（勿沿用開發預設密碼 `junying-dev-pass`）
- [ ] 已將 `APP_BASE_URL` 設為正式對外網域（HTTPS）
- [ ] 已填入 `OWNER_NOTIFY_EMAIL` 與 `SMTP_*` 並實測送出一筆詢價單確認收信正常
- [ ] （選配）已填入 `LINE_CHANNEL_ACCESS_TOKEN` 與 `LINE_OWNER_USER_ID` 並確認業主 LINE 收到推播提醒
- [ ] 若為全新正式資料庫，確認已依序套用 `db/01_schema.sql` → `db/02_seed_edm.sql` → `db/03_staff_and_quote_token.sql` → `db/04_order_form_fields.sql`
