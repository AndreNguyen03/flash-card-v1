-- Per-topic exam date + daily goal (user-editable)
ALTER TABLE topics ADD COLUMN IF NOT EXISTS exam_date TIMESTAMPTZ;
ALTER TABLE topics ADD COLUMN IF NOT EXISTS daily_goal INT DEFAULT 20;

-- Reminder prefs could be per-user; for now store in app persist (zustand), not DB.
-- If you want server-side, uncomment:
-- CREATE TABLE IF NOT EXISTS user_prefs (
--   user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
--   reminder_enabled BOOLEAN DEFAULT false,
--   reminder_time TEXT DEFAULT ''09:00'',
--   updated_at TIMESTAMPTZ DEFAULT NOW()
-- );
