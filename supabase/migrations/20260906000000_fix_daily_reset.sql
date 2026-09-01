-- Fix daily_reset reason and pg_cron schema

-- 1. Allow daily_reset in credit_ledger
ALTER TABLE credit_ledger DROP CONSTRAINT credit_ledger_reason_check;
ALTER TABLE credit_ledger ADD CONSTRAINT credit_ledger_reason_check CHECK (reason IN ('free_grant','purchase','ai_generate','refund','admin_adjust','daily_reset','daily_grant'));

-- 2. Fix pg_cron extension (should be in cron schema, not pg_catalog)
DROP EXTENSION IF EXISTS pg_cron CASCADE;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA cron;

-- Recreate daily grant function with correct search_path
CREATE OR REPLACE FUNCTION public.grant_daily_credits()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, cron
AS $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT id FROM auth.users LOOP
    IF EXISTS (
      SELECT 1 FROM public.credit_ledger
      WHERE user_id = r.id
        AND reason = 'daily_reset'
        AND created_at::date = CURRENT_DATE
    ) THEN
      CONTINUE;
    END IF;
    PERFORM public.grant_credits(r.id, 50, 'daily_reset', NULL, 'daily-' || CURRENT_DATE::text);
  END LOOP;
END;
$$;

-- Reschedule (unschedule old if exists)
SELECT cron.unschedule('daily-credit-reset') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'daily-credit-reset');
SELECT cron.schedule(
  'daily-credit-reset',
  '0 0 * * *',
  $$SELECT public.grant_daily_credits()$$
);
