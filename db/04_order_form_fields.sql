-- Migration 04: Align customers and quotes with physical 駿英企業社訂購單 fields
-- Adds landline_phone (市內電話) and fax (傳真); existing phone column maps to 手機號碼.

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS landline_phone VARCHAR(40) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS fax VARCHAR(40) NOT NULL DEFAULT '';

ALTER TABLE quotes
  ADD COLUMN IF NOT EXISTS landline_phone VARCHAR(40) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS fax VARCHAR(40) NOT NULL DEFAULT '';
