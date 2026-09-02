-- Global clock for daily AI limit — guest support + server time enforcement
-- Fixes: client system clock can be changed to bypass limit, guest had no server tracking

-- 1. Server VN time helper (global clock, not client)
CREATE OR REPLACE FUNCTION get_server_vn_now()
RETURNS TIMESTAMPTZ
LANGUAGE sql STABLE
AS $$ SELECT NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh' $$;

CREATE OR REPLACE FUNCTION get_server_vn_day()
RETURNS DATE
LANGUAGE sql STABLE
AS $$ SELECT (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date $$;

GRANT EXECUTE ON FUNCTION get_server_vn_now() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION get_server_vn_day() TO anon, authenticated, service_role;

-- 2. Guest daily usage table (localUserId is TEXT, not UUID FK)
CREATE TABLE IF NOT EXISTS guest_ai_daily_usage (
  user_id TEXT NOT NULL,
  day DATE NOT NULL,
  used INTEGER NOT NULL DEFAULT 0 CHECK (used >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, day)
);

CREATE INDEX IF NOT EXISTS idx_guest_ai_daily_usage_user_day ON guest_ai_daily_usage(user_id, day);

ALTER TABLE guest_ai_daily_usage ENABLE ROW LEVEL SECURITY;

-- Allow service_role to bypass RLS (default). For anon/authenticated, allow via RPC only — no direct policies needed.
-- But to allow client to read own guest usage via direct query (if needed), add permissive policy for anon
-- Client will pass localUserId explicitly, so we allow anon to select where user_id = supplied id
-- Since RLS cannot check localUserId vs auth.uid(), we make table publicly readable for anon with filter
-- Safer: only expose via RPC, so no direct policies for anon — RPC is SECURITY DEFINER
-- Therefore, no policies for anon/authenticated (service_role bypasses)

-- 3. RPC to get guest daily usage (global clock)
CREATE OR REPLACE FUNCTION get_guest_daily_usage(p_user_id TEXT)
RETURNS TABLE(used INTEGER, remaining INTEGER, limit_val INTEGER, reset_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_used INTEGER := 0;
  v_limit INTEGER := 100;
  v_day DATE;
  v_reset TIMESTAMPTZ;
BEGIN
  v_day := (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_reset := (date_trunc('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') + INTERVAL '1 day') AT TIME ZONE 'Asia/Ho_Chi_Minh';

  SELECT COALESCE(used, 0) INTO v_used FROM guest_ai_daily_usage WHERE user_id = p_user_id AND day = v_day;

  RETURN QUERY SELECT v_used, GREATEST(0, v_limit - v_used), v_limit, v_reset;
END;
$$;

GRANT EXECUTE ON FUNCTION get_guest_daily_usage(TEXT) TO anon, authenticated, service_role;

-- 4. RPC to increment guest usage atomically (called by edge function via service_role)
CREATE OR REPLACE FUNCTION increment_guest_daily_usage(p_user_id TEXT, p_count INTEGER)
RETURNS TABLE(used INTEGER, remaining INTEGER)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_day DATE;
  v_used INTEGER;
  v_limit INTEGER := 100;
BEGIN
  IF p_count <= 0 THEN RAISE EXCEPTION 'count must be > 0'; END IF;
  v_day := (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;

  INSERT INTO guest_ai_daily_usage(user_id, day, used, updated_at)
  VALUES (p_user_id, v_day, p_count, NOW())
  ON CONFLICT (user_id, day) DO UPDATE SET used = guest_ai_daily_usage.used + p_count, updated_at = NOW()
  RETURNING guest_ai_daily_usage.used INTO v_used;

  -- Check limit after increment — if exceeds, rollback? We allow but caller will check before
  RETURN QUERY SELECT v_used, GREATEST(0, v_limit - v_used);
END;
$$;

GRANT EXECUTE ON FUNCTION increment_guest_daily_usage(TEXT, INTEGER) TO service_role;

-- 5. Update existing get_daily_ai_usage to also handle guest via union? Keep separate for clarity.
