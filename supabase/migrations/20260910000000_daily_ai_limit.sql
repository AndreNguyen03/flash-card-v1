-- Daily AI limit: 100 cards per user per calendar day (VN time, UTC+7)
-- Enforcement is done in edge function generate-cards, but we add DB helpers and indexes

-- Composite index for daily usage query (user + reason + time)
CREATE INDEX IF NOT EXISTS idx_credit_ledger_daily_ai
  ON credit_ledger(user_id, reason, created_at);

-- Helper function to get daily AI usage (used cards today, VN day)
CREATE OR REPLACE FUNCTION get_daily_ai_usage(p_user_id UUID)
RETURNS TABLE(used INTEGER, remaining INTEGER, limit_val INTEGER, reset_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_used INTEGER;
  v_limit INTEGER := 100;
  v_start TIMESTAMPTZ;
  v_reset TIMESTAMPTZ;
BEGIN
  -- VN 00:00 = UTC 17:00 previous day
  v_start := date_trunc('day', (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')) AT TIME ZONE 'Asia/Ho_Chi_Minh';
  v_reset := v_start + INTERVAL '1 day';

  SELECT COALESCE(SUM(ABS(delta)), 0)::INTEGER INTO v_used
  FROM credit_ledger
  WHERE user_id = p_user_id
    AND reason = 'ai_generate'
    AND created_at >= v_start;

  RETURN QUERY SELECT v_used, GREATEST(0, v_limit - v_used), v_limit, v_reset;
END;
$$;

-- Grant execute to authenticated and service_role
GRANT EXECUTE ON FUNCTION get_daily_ai_usage(UUID) TO authenticated, service_role;
