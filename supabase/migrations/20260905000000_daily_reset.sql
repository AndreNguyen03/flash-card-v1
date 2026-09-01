-- Daily free credit reset: 50 credits per user per day at 00:00 UTC
-- Uses pg_cron (available on Supabase)

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

-- Function to grant 50 daily credits to all users (idempotent per day via ledger check)
CREATE OR REPLACE FUNCTION public.grant_daily_credits()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT id FROM auth.users LOOP
    -- Skip if already granted today (check ledger for daily_reset today)
    IF EXISTS (
      SELECT 1 FROM public.credit_ledger
      WHERE user_id = r.id
        AND reason = 'daily_reset'
        AND created_at::date = CURRENT_DATE
    ) THEN
      CONTINUE;
    END IF;

    -- Use grant_credits RPC to handle balance creation + ledger
    PERFORM public.grant_credits(r.id, 50, 'daily_reset', NULL, 'daily-' || CURRENT_DATE::text);
  END LOOP;
END;
$$;

-- Schedule daily at 00:00 UTC
-- Note: pg_cron runs in UTC; adjust if you want VN time (UTC+7 => 17:00 UTC previous day)
SELECT cron.schedule(
  'daily-credit-reset',
  '0 0 * * *',
  $$SELECT public.grant_daily_credits()$$
);

-- Also allow manual grant for testing
COMMENT ON FUNCTION public.grant_daily_credits() IS 'Daily 50 credits per user, idempotent per day';
