-- Rate limit for AI generation: 5 req / minute per user

CREATE TABLE ai_rate_limit (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ai_rate_limit_user_time ON ai_rate_limit(user_id, created_at);

-- Cleanup old rows (keep 1 hour) - can be run via cron
CREATE OR REPLACE FUNCTION cleanup_ai_rate_limit()
RETURNS void AS $$
BEGIN
  DELETE FROM ai_rate_limit WHERE created_at < NOW() - INTERVAL '1 hour';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RLS: only service_role can insert/select
ALTER TABLE ai_rate_limit ENABLE ROW LEVEL SECURITY;
-- No policies for anon/authenticated - service_role bypasses RLS
