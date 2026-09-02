// Each statement run separately — both Tauri SQL and expo-sqlite handle them individually
export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS topics (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL,
    name        TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT,
    exam_date   TEXT,
    daily_goal  INTEGER,
    dirty       INTEGER NOT NULL DEFAULT 1
  )`,

  `CREATE TABLE IF NOT EXISTS flashcards (
    id              TEXT PRIMARY KEY,
    user_id         TEXT NOT NULL,
    topic_id        TEXT NOT NULL,
    question        TEXT NOT NULL,
    answer          TEXT NOT NULL,
    correct_count   INTEGER NOT NULL DEFAULT 0,
    wrong_count     INTEGER NOT NULL DEFAULT 0,
    review_level    INTEGER NOT NULL DEFAULT 0,
    next_review_at  TEXT NOT NULL,
    ease_factor     REAL NOT NULL DEFAULT 2.5,
    interval_days   INTEGER NOT NULL DEFAULT 0,
    reps            INTEGER NOT NULL DEFAULT 0,
    lapses          INTEGER NOT NULL DEFAULT 0,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL,
    deleted_at      TEXT,
    dirty           INTEGER NOT NULL DEFAULT 1
  )`,

  `CREATE TABLE IF NOT EXISTS review_logs (
    id            TEXT PRIMARY KEY,
    user_id       TEXT NOT NULL,
    flashcard_id  TEXT NOT NULL,
    rating        TEXT NOT NULL,
    reviewed_at   TEXT NOT NULL,
    dirty         INTEGER NOT NULL DEFAULT 1
  )`,

  `CREATE TABLE IF NOT EXISTS sync_meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,

  `CREATE INDEX IF NOT EXISTS idx_local_flashcards_topic  ON flashcards (topic_id)`,
  `CREATE INDEX IF NOT EXISTS idx_local_flashcards_user   ON flashcards (user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_local_flashcards_review ON flashcards (user_id, next_review_at)`,
  `CREATE INDEX IF NOT EXISTS idx_local_review_logs_user  ON review_logs (user_id, reviewed_at)`,
]

export async function runSchema(
  execute: (sql: string) => Promise<void>,
): Promise<void> {
  for (const stmt of SCHEMA_STATEMENTS) {
    await execute(stmt)
  }
}
