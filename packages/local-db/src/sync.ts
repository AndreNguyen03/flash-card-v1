import type { DbAdapter } from './adapter'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@flashlearn/shared-types'

type Client = SupabaseClient<Database>

export interface SyncResult {
  pushed: number
  pulled: number
  errors: string[]
}

async function getMeta(db: DbAdapter, key: string): Promise<string | null> {
  const rows = await db.query<{ value: string }>('SELECT value FROM sync_meta WHERE key=?', [key])
  return rows[0]?.value ?? null
}

async function setMeta(db: DbAdapter, key: string, value: string): Promise<void> {
  await db.execute('INSERT OR REPLACE INTO sync_meta (key,value) VALUES (?,?)', [key, value])
}

export async function getLastSyncTime(db: DbAdapter): Promise<string> {
  return (await getMeta(db, 'last_sync')) ?? '1970-01-01T00:00:00.000Z'
}

export async function syncToSupabase(
  db: DbAdapter,
  supabase: Client,
  userId: string,
): Promise<SyncResult> {
  const result: SyncResult = { pushed: 0, pulled: 0, errors: [] }
  const syncStart = new Date().toISOString()
  const lastSync = await getLastSyncTime(db)

  // ── PUSH dirty local records ─────────────────────────────────────────────
  const [dirtyTopics, dirtyCards, dirtyLogs] = await Promise.all([
    db.query<Record<string, unknown>>('SELECT * FROM topics WHERE user_id=? AND dirty=1', [userId]),
    db.query<Record<string, unknown>>('SELECT * FROM flashcards WHERE user_id=? AND dirty=1', [userId]),
    db.query<Record<string, unknown>>('SELECT * FROM review_logs WHERE user_id=? AND dirty=1', [userId]),
  ])

  if (dirtyTopics.length) {
    const { error } = await supabase.from('topics').upsert(
      dirtyTopics.map(r => ({
        id: r.id, user_id: r.user_id, name: r.name,
        created_at: r.created_at, updated_at: r.updated_at,
        deleted_at: r.deleted_at ?? null, exam_date: r.exam_date ?? null, daily_goal: r.daily_goal ?? null,
      })),
    )
    if (error) result.errors.push(`topics push: ${error.message}`)
    else {
      result.pushed += dirtyTopics.length
      await db.execute('UPDATE topics SET dirty=0 WHERE user_id=? AND dirty=1', [userId])
    }
  }

  if (dirtyCards.length) {
    const { error } = await supabase.from('flashcards').upsert(
      dirtyCards.map(r => ({
        id: r.id, user_id: r.user_id, topic_id: r.topic_id,
        question: r.question, answer: r.answer,
        correct_count: r.correct_count, wrong_count: r.wrong_count,
        review_level: r.review_level, next_review_at: r.next_review_at,
        ease_factor: r.ease_factor, interval_days: r.interval_days,
        reps: r.reps, lapses: r.lapses,
        created_at: r.created_at, updated_at: r.updated_at, deleted_at: r.deleted_at ?? null,
      })),
    )
    if (error) result.errors.push(`flashcards push: ${error.message}`)
    else {
      result.pushed += dirtyCards.length
      await db.execute('UPDATE flashcards SET dirty=0 WHERE user_id=? AND dirty=1', [userId])
    }
  }

  if (dirtyLogs.length) {
    const { error } = await supabase.from('review_logs').upsert(
      dirtyLogs.map(r => ({
        id: r.id, user_id: r.user_id, flashcard_id: r.flashcard_id,
        rating: r.rating, reviewed_at: r.reviewed_at,
      })),
    )
    if (error) result.errors.push(`review_logs push: ${error.message}`)
    else {
      result.pushed += dirtyLogs.length
      await db.execute('UPDATE review_logs SET dirty=0 WHERE user_id=? AND dirty=1', [userId])
    }
  }

  // ── PULL remote changes since last sync ──────────────────────────────────
  const [topicsRes, cardsRes, logsRes] = await Promise.all([
    supabase.from('topics').select('*').eq('user_id', userId).gt('updated_at', lastSync),
    supabase.from('flashcards').select('*').eq('user_id', userId).gt('updated_at', lastSync),
    supabase.from('review_logs').select('*').eq('user_id', userId).gt('reviewed_at', lastSync),
  ])

  for (const row of topicsRes.data ?? []) {
    const local = await db.query<{ updated_at: string }>('SELECT updated_at FROM topics WHERE id=?', [row.id])
    if (!local[0] || row.updated_at > local[0].updated_at) {
      await db.execute(
        'INSERT OR REPLACE INTO topics (id,user_id,name,created_at,updated_at,deleted_at,exam_date,daily_goal,dirty) VALUES (?,?,?,?,?,?,?,?,0)',
        [row.id, row.user_id, row.name, row.created_at, row.updated_at, row.deleted_at, row.exam_date, row.daily_goal],
      )
      result.pulled++
    }
  }

  for (const row of cardsRes.data ?? []) {
    const local = await db.query<{ updated_at: string }>('SELECT updated_at FROM flashcards WHERE id=?', [row.id])
    if (!local[0] || row.updated_at > local[0].updated_at) {
      await db.execute(
        `INSERT OR REPLACE INTO flashcards
           (id,user_id,topic_id,question,answer,correct_count,wrong_count,review_level,
            next_review_at,ease_factor,interval_days,reps,lapses,created_at,updated_at,deleted_at,dirty)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0)`,
        [
          row.id, row.user_id, row.topic_id, row.question, row.answer,
          row.correct_count, row.wrong_count, row.review_level, row.next_review_at,
          row.ease_factor ?? 2.5, row.interval_days ?? 0, row.reps ?? 0, row.lapses ?? 0,
          row.created_at, row.updated_at, row.deleted_at ?? null,
        ],
      )
      result.pulled++
    }
  }

  for (const row of logsRes.data ?? []) {
    await db.execute(
      'INSERT OR IGNORE INTO review_logs (id,user_id,flashcard_id,rating,reviewed_at,dirty) VALUES (?,?,?,?,?,0)',
      [row.id, row.user_id, row.flashcard_id, row.rating, row.reviewed_at],
    )
    result.pulled++
  }

  if (!result.errors.length) await setMeta(db, 'last_sync', syncStart)
  return result
}

// Pull everything from Supabase on first launch
export async function initialSync(
  db: DbAdapter,
  supabase: Client,
  userId: string,
): Promise<void> {
  const [topicsRes, cardsRes, logsRes] = await Promise.all([
    supabase.from('topics').select('*').eq('user_id', userId),
    supabase.from('flashcards').select('*').eq('user_id', userId),
    supabase.from('review_logs').select('*').eq('user_id', userId),
  ])

  for (const row of topicsRes.data ?? []) {
    await db.execute(
      'INSERT OR IGNORE INTO topics (id,user_id,name,created_at,updated_at,deleted_at,exam_date,daily_goal,dirty) VALUES (?,?,?,?,?,?,?,?,0)',
      [row.id, row.user_id, row.name, row.created_at, row.updated_at, row.deleted_at, row.exam_date, row.daily_goal],
    )
  }

  for (const row of cardsRes.data ?? []) {
    await db.execute(
      `INSERT OR IGNORE INTO flashcards
         (id,user_id,topic_id,question,answer,correct_count,wrong_count,review_level,
          next_review_at,ease_factor,interval_days,reps,lapses,created_at,updated_at,deleted_at,dirty)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0)`,
      [
        row.id, row.user_id, row.topic_id, row.question, row.answer,
        row.correct_count, row.wrong_count, row.review_level, row.next_review_at,
        row.ease_factor ?? 2.5, row.interval_days ?? 0, row.reps ?? 0, row.lapses ?? 0,
        row.created_at, row.updated_at, row.deleted_at ?? null,
      ],
    )
  }

  for (const row of logsRes.data ?? []) {
    await db.execute(
      'INSERT OR IGNORE INTO review_logs (id,user_id,flashcard_id,rating,reviewed_at,dirty) VALUES (?,?,?,?,?,0)',
      [row.id, row.user_id, row.flashcard_id, row.rating, row.reviewed_at],
    )
  }

  await setMeta(db, 'last_sync', new Date().toISOString())
}
