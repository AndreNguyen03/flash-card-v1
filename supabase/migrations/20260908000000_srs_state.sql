-- SRS state for SM-2 lite auto-scheduling
-- ease_factor ~ Anki EF (2.5 default, floor 1.3), interval_days, reps, lapses

ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS ease_factor DOUBLE PRECISION DEFAULT 2.5 NOT NULL;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS interval_days INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS reps INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS lapses INTEGER DEFAULT 0 NOT NULL;

-- Backfill existing rows that may have NULL from older dumps
UPDATE flashcards SET ease_factor = 2.5 WHERE ease_factor IS NULL;
UPDATE flashcards SET interval_days = 0 WHERE interval_days IS NULL;
UPDATE flashcards SET reps = 0 WHERE reps IS NULL;
UPDATE flashcards SET lapses = 0 WHERE lapses IS NULL;

CREATE INDEX IF NOT EXISTS idx_flashcards_ease ON flashcards(ease_factor);
