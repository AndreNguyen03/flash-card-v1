-- Adjust daily reset to VN midnight (00:00 ICT = 17:00 UTC)
SELECT cron.unschedule('daily-credit-reset') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'daily-credit-reset');
SELECT cron.schedule(
  'daily-credit-reset',
  '0 17 * * *',
  $$SELECT public.grant_daily_credits()$$
);
