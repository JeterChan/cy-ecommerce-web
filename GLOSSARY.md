# 駿英 B2B 電商與報價領域詞彙表

本詞彙表定義駿英企業社 B2B 商品目錄與詢價／報價系統的核心領域術語，作為前後端、資料庫與業務溝通的統一語言。

## 商品與目錄

**Product（商品主檔）**：
前台呈現的單一商品概念，可包含一個或多個可供詢價的規格變體。
_Avoid_: Item, Good, SPU

**Variant（規格變體）**：
實際可加入詢價單並計價的最小銷售單位（對應唯一貨號、價格、計價單位與尺寸規格）。
_Avoid_: SKU（溝通時以 Variant 為主，貨號稱 `sku_code`）, Option, Sub-product

**Catalog Edition（EDM 期別）**：
駿英定期發行的實體或電子型錄期數（如 2026 春節、2025 聖誕節、2026.09），用於追溯商品當期頁碼與歷史定價。
_Avoid_: Season, Booklet, Issue

**Media Asset（商品媒體）**：
歸屬於 Product 或特定 Variant 的圖片或規格檔，與原始 EDM 整頁掃描圖區分。
_Avoid_: Photo, Crop, Attachment

## 定價與物流條件

**Unpriced Variant（未標價商品）**：
特價為空值的 Variant（如出清特價品），可加入詢價單但須由 Staff 於正式報價階段填入單價。
_Avoid_: Zero-price item, Free item

**Oversize Variant（超材商品）**：
長、寬、高總和大於 150 公分的 Variant，於報價時須提醒並另行評估轉運費。
_Avoid_: Large item, Heavy item

**Discount-Ineligible Variant（不適用滿額折扣商品）**：
不計入滿額累進折扣門檻與折數計算的 Variant（如電子產品、擴音機系列、垃圾子車及單價達 10,000 元以上者）。
_Avoid_: Excluded item, Non-promo item

## 角色與交易流程

**Customer（客戶）**：
於前台瀏覽商品並提出詢價的買家，區分為個人、企業與公家機關；實務上多透過 LINE 官方帳號溝通，可免登入送出詢價。
_Avoid_: User, Client, Buyer, Member

**Staff（業主／後台操作者）**：
登入後台審核詢價、填入未標價商品單價、調整運費與管理商品上下架的駿英內部單一操作者（家庭式經營，無多人分派需求）。
_Avoid_: Admin, User, Operator, Sales Rep

**Quote（詢價／報價單）**：
貫穿買家詢價車草稿（`draft`）、送出詢價（`submitted`）、業主正式報價（`quoted`）到買家確認（`accepted`）的單一業務單據；唯有進入 `accepted` 狀態後業主才開始製作或出貨。
_Avoid_: Inquiry, Quotation, Cart, Order
