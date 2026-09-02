-- Landing page feedback (public, anon can insert)
CREATE TABLE IF NOT EXISTS landing_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT,
  email TEXT,
  message TEXT NOT NULL CHECK (char_length(message) >= 5 AND char_length(message) <= 2000),
  rating INTEGER CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
  page TEXT DEFAULT 'landing',
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE landing_feedback ENABLE ROW LEVEL SECURITY;

-- Allow anyone (anon) to insert feedback
DROP POLICY IF EXISTS "Anyone can insert feedback" ON landing_feedback;
CREATE POLICY "Anyone can insert feedback"
  ON landing_feedback FOR INSERT
  WITH CHECK (true);

-- Allow anon to select? No, keep private — only service_role can read
-- No SELECT policy for anon/authenticated, so only service_role sees data

CREATE INDEX IF NOT EXISTS idx_landing_feedback_created_at ON landing_feedback(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_landing_feedback_rating ON landing_feedback(rating);
