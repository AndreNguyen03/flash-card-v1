-- Track each individual card review for dashboard statistics (reviews today, streaks)
CREATE TABLE review_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    flashcard_id UUID NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
    rating TEXT NOT NULL,
    reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE review_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can insert own review logs"
ON review_logs FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can select own review logs"
ON review_logs FOR SELECT
USING (auth.uid() = user_id);

CREATE INDEX idx_review_logs_user_reviewed ON review_logs(user_id, reviewed_at DESC);
