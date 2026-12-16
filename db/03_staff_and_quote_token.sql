-- ============================================================================
-- Migration 03: 新增單人業主後台帳號表 (staff_users) 與 報價單專屬分享連結 (quotes.share_token)
-- 依據：ADR-0005 與 Q6 / Q9 決議（家庭小公司單人操作，不增設 assigned_staff_id）
-- ============================================================================

CREATE TABLE IF NOT EXISTS staff_users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email         VARCHAR(160) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name          VARCHAR(100) NOT NULL,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_staff_users_updated_at ON staff_users;
CREATE TRIGGER trg_staff_users_updated_at
BEFORE UPDATE ON staff_users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE quotes
    ADD COLUMN IF NOT EXISTS share_token VARCHAR(64) NOT NULL DEFAULT encode(gen_random_bytes(24), 'hex');

CREATE UNIQUE INDEX IF NOT EXISTS uq_quotes_share_token ON quotes(share_token);
