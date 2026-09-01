-- Fix handle_new_user_credit trigger: set search_path and handle errors

DROP TRIGGER IF EXISTS on_auth_user_created_credit ON auth.users;
DROP FUNCTION IF EXISTS handle_new_user_credit() CASCADE;

CREATE OR REPLACE FUNCTION public.handle_new_user_credit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.credit_balance (user_id, balance) VALUES (NEW.id, 50)
  ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO public.credit_ledger (user_id, delta, reason) VALUES (NEW.id, 50, 'free_grant');
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Don't block user creation if credit seed fails, log and continue
  RAISE LOG 'handle_new_user_credit failed for %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_credit
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_credit();
