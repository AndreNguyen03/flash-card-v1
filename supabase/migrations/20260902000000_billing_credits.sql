-- Billing: credit balance + ledger (Step 1 freemium)
-- 1 credit = 1 flashcard generated via AI

-- credit_balance: one row per user
CREATE TABLE credit_balance (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  balance INTEGER NOT NULL DEFAULT 50 CHECK (balance >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE credit_balance ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own balance"
  ON credit_balance FOR SELECT USING (auth.uid() = user_id);

-- No insert/update/delete via RLS: only service_role / postgres functions can mutate

CREATE INDEX idx_credit_balance_user_id ON credit_balance(user_id);

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- credit_ledger: append-only
CREATE TABLE credit_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  delta INTEGER NOT NULL CHECK (delta != 0),
  reason TEXT NOT NULL CHECK (reason IN ('free_grant','purchase','ai_generate','refund','admin_adjust')),
  ref_id TEXT,
  stripe_payment_intent_id TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE credit_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own ledger"
  ON credit_ledger FOR SELECT USING (auth.uid() = user_id);

CREATE INDEX idx_credit_ledger_user_id ON credit_ledger(user_id);
CREATE INDEX idx_credit_ledger_created_at ON credit_ledger(created_at);
CREATE INDEX idx_credit_ledger_reason ON credit_ledger(reason);

-- Seed balance on new auth user (50 free credits)
CREATE OR REPLACE FUNCTION handle_new_user_credit()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO credit_balance (user_id, balance) VALUES (NEW.id, 50)
  ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO credit_ledger (user_id, delta, reason) VALUES (NEW.id, 50, 'free_grant');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created_credit ON auth.users;
CREATE TRIGGER on_auth_user_created_credit
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user_credit();

-- Backfill existing users (idempotent)
INSERT INTO credit_balance (user_id, balance)
SELECT id, 50 FROM auth.users
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO credit_ledger (user_id, delta, reason)
SELECT id, 50, 'free_grant' FROM auth.users
WHERE NOT EXISTS (SELECT 1 FROM credit_ledger WHERE credit_ledger.user_id = auth.users.id AND reason = 'free_grant');

-- Helper: updated_at trigger for credit_balance
CREATE TRIGGER update_credit_balance_updated_at
  BEFORE UPDATE ON credit_balance
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- RPC: atomic check-and-deduct (called by generate-cards edge function via service_role)
CREATE OR REPLACE FUNCTION deduct_credits(p_user_id UUID, p_cost INTEGER, p_ref_id TEXT)
RETURNS TABLE(new_balance INTEGER) AS $$
DECLARE
  v_balance INTEGER;
BEGIN
  IF p_cost <= 0 THEN
    RAISE EXCEPTION 'cost must be > 0';
  END IF;

  -- Lock row
  SELECT balance INTO v_balance FROM credit_balance WHERE user_id = p_user_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'credit_balance not found for user %', p_user_id;
  END IF;

  IF v_balance < p_cost THEN
    RAISE EXCEPTION 'INSUFFICIENT_CREDIT: balance % < cost %', v_balance, p_cost;
  END IF;

  UPDATE credit_balance SET balance = balance - p_cost, updated_at = NOW()
  WHERE user_id = p_user_id
  RETURNING balance INTO v_balance;

  INSERT INTO credit_ledger (user_id, delta, reason, ref_id)
  VALUES (p_user_id, -p_cost, 'ai_generate', p_ref_id);

  RETURN QUERY SELECT v_balance;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RPC: grant credits (called by stripe-webhook via service_role, idempotent on stripe_payment_intent_id)
CREATE OR REPLACE FUNCTION grant_credits(p_user_id UUID, p_credits INTEGER, p_reason TEXT, p_stripe_pid TEXT, p_ref_id TEXT)
RETURNS TABLE(new_balance INTEGER) AS $$
DECLARE
  v_balance INTEGER;
BEGIN
  IF p_credits <= 0 THEN
    RAISE EXCEPTION 'credits must be > 0';
  END IF;

  -- Idempotency: if stripe pid already exists, no-op
  IF p_stripe_pid IS NOT NULL AND EXISTS (SELECT 1 FROM credit_ledger WHERE stripe_payment_intent_id = p_stripe_pid) THEN
    SELECT balance INTO v_balance FROM credit_balance WHERE user_id = p_user_id;
    RETURN QUERY SELECT v_balance;
    RETURN;
  END IF;

  INSERT INTO credit_balance (user_id, balance) VALUES (p_user_id, p_credits)
  ON CONFLICT (user_id) DO UPDATE SET balance = credit_balance.balance + p_credits, updated_at = NOW()
  RETURNING balance INTO v_balance;

  INSERT INTO credit_ledger (user_id, delta, reason, ref_id, stripe_payment_intent_id)
  VALUES (p_user_id, p_credits, p_reason, p_ref_id, p_stripe_pid);

  RETURN QUERY SELECT v_balance;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
