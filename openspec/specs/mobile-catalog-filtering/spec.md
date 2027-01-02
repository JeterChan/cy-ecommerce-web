# mobile-catalog-filtering Specification

## Purpose

讓透過手機或小螢幕裝置（`< 768px`，特別是 LINE 官方帳號導流）瀏覽商品目錄的 `Customer` 能透過可存取的篩選抽屜快速依分類、屬性標籤與未標價條件尋找商品，並與 URL 篩選狀態保持一致。

## Requirements

### Requirement: Mobile viewports expose a catalog filter and category drawer

The system SHALL display a「篩選／分類」trigger button on viewports narrower than `768px` on the catalog homepage `/` that opens an accessible modal drawer (`role="dialog"`, `aria-modal="true"`) containing attribute tags, the「僅看未標價需詢價」filter, the hierarchical `Product` category list with counts, and a clear-all action.

#### Scenario: Mobile customer opens and closes the filter drawer

- **WHEN** a `Customer` visits `/` on a viewport narrower than `768px` and clicks「篩選／分類」
- **THEN** the modal filter drawer opens displaying attribute tags, the unpriced filter, and `Product` categories, and clicking the close button or backdrop closes it

#### Scenario: Desktop sidebar remains unaffected on wide viewports

- **WHEN** a `Customer` visits `/` on a viewport at least `768px` wide
- **THEN** the left sidebar stays visible and the mobile-only「篩選／分類」trigger button is hidden

### Requirement: Mobile filter drawer displays active filter count and syncs URL params

The system SHALL display the count of active non-edition, non-search filters (selected category, selected attribute tags, and unpriced-only) on the「篩選／分類」trigger button, and selecting any option inside the drawer SHALL navigate to the updated URL query parameters (resetting `page` to `1`) and close the drawer.

#### Scenario: Selecting a category inside the drawer updates URL and results

- **WHEN** a mobile `Customer` opens「篩選／分類」and taps a category link
- **THEN** the drawer closes, the URL updates to include the corresponding `category` parameter with `page` reset to `1`, the displayed `Product` list reflects that category, and the trigger button badge shows the active filter count

#### Scenario: Selecting attribute tag and unpriced filters stacks with URL state

- **WHEN** a mobile `Customer` toggles an attribute tag or「僅看未標價需詢價」in the drawer while a `q` search or `edition` tab is active
- **THEN** the existing `q` and `edition` parameters are preserved alongside the updated `tags` or `unpriced` parameters, and clicking「清除全部篩選」resets filters back to `/`
