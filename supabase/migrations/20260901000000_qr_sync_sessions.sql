-- ============================================================
-- QR Sync Sessions: coordination table for desktop<->mobile sync
-- Status machine: pending -> scanned -> pin_verified -> syncing -> complete | error
-- ============================================================

CREATE TABLE qr_sync_sessions (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pin         CHAR(6)     NOT NULL,
  status      TEXT        NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending','scanned','pin_verified','syncing','complete','error')),
  error_code  TEXT,
  expires_at  TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '60 seconds'),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Reuses update_updated_at_column() from 20260829000000_initial_schema.sql
CREATE TRIGGER update_qr_sync_sessions_updated_at
  BEFORE UPDATE ON qr_sync_sessions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ── RLS ──────────────────────────────────────────────────────
ALTER TABLE qr_sync_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can insert own qr_sync_sessions"
  ON qr_sync_sessions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can select own qr_sync_sessions"
  ON qr_sync_sessions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update own qr_sync_sessions"
  ON qr_sync_sessions FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own qr_sync_sessions"
  ON qr_sync_sessions FOR DELETE
  USING (auth.uid() = user_id);

-- ── Indexes ───────────────────────────────────────────────────
CREATE INDEX idx_qr_sync_sessions_user_id ON qr_sync_sessions(user_id);
CREATE INDEX idx_qr_sync_sessions_expires ON qr_sync_sessions(expires_at);

-- ── Realtime ──────────────────────────────────────────────────
ALTER PUBLICATION supabase_realtime ADD TABLE qr_sync_sessions;
