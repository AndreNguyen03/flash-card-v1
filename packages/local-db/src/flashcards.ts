import type { DbAdapter } from './adapter'
import { scheduleNextReview, isWeak, bucketForReview } from '@flashlearn/shared-utils'
import type { Flashcard, ReviewRating } from '@flashlearn/shared-types'

function uid() { return crypto.randomUUID() }
function now() { return new Date().toISOString() }

function mapRow(r: Record<string, unknown>): Flashcard {
  return {
    id:            r.id as string,
    userId:        r.user_id as string,
    topicId:       r.topic_id as string,
    question:      r.question as string,
    answer:        r.answer as string,
    correctCount:  r.correct_count as number,
    wrongCount:    r.wrong_count as number,
    reviewLevel:   r.review_level as number,
    nextReviewAt:  r.next_review_at as string,
    createdAt:     r.created_at as string,
    updatedAt:     r.updated_at as string,
    easeFactor:    (r.ease_factor as number) ?? 2.5,
    intervalDays:  (r.interval_days as number) ?? 0,
    reps:          (r.reps as number) ?? 0,
    lapses:        (r.lapses as number) ?? 0,
  }
}

function placeholders(n: number) {
  return Array(n).fill('?').join(',')
}

export function createLocalFlashcardsApi(db: DbAdapter) {
  return {
    async getByTopic(topicId: string): Promise<Flashcard[]> {
      const rows = await db.query<Record<string, unknown>>(
        'SELECT * FROM flashcards WHERE topic_id = ? AND deleted_at IS NULL ORDER BY created_at DESC',
        [topicId],
      )
      return rows.map(mapRow)
    },

    async getByTopicPage(topicId: string, page: number, pageSize: number): Promise<{ cards: Flashcard[]; total: number }> {
      const rows = await db.query<Record<string, unknown>>(
        'SELECT * FROM flashcards WHERE topic_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT ? OFFSET ?',
        [topicId, pageSize, page * pageSize],
      )
      const count = await db.query<{ n: number }>(
        'SELECT COUNT(*) as n FROM flashcards WHERE topic_id = ? AND deleted_at IS NULL',
        [topicId],
      )
      return { cards: rows.map(mapRow), total: count[0]?.n ?? 0 }
    },

    async getDue(userId: string): Promise<Flashcard[]> {
      const rows = await db.query<Record<string, unknown>>(
        'SELECT * FROM flashcards WHERE user_id = ? AND deleted_at IS NULL AND next_review_at <= ?',
        [userId, now()],
      )
      return rows.map(mapRow)
    },

    async create(userId: string, topicId: string, question: string, answer: string): Promise<Flashcard> {
      const id = uid(); const ts = now()
      await db.execute(
        `INSERT INTO flashcards
           (id,user_id,topic_id,question,answer,correct_count,wrong_count,review_level,
            next_review_at,ease_factor,interval_days,reps,lapses,created_at,updated_at,dirty)
         VALUES (?,?,?,?,?,0,0,0,?,2.5,0,0,0,?,?,1)`,
        [id, userId, topicId, question, answer, ts, ts, ts],
      )
      const rows = await db.query<Record<string, unknown>>('SELECT * FROM flashcards WHERE id = ?', [id])
      return mapRow(rows[0])
    },

    async update(id: string, question: string, answer: string): Promise<Flashcard> {
      await db.execute(
        'UPDATE flashcards SET question=?,answer=?,updated_at=?,dirty=1 WHERE id=?',
        [question, answer, now(), id],
      )
      const rows = await db.query<Record<string, unknown>>('SELECT * FROM flashcards WHERE id = ?', [id])
      return mapRow(rows[0])
    },

    async review(card: Flashcard, rating: ReviewRating): Promise<Flashcard> {
      const { ease, interval, reps, lapses, reviewLevel, nextReviewAt } = scheduleNextReview(rating, {
        ease: card.easeFactor ?? 2.5,
        interval: card.intervalDays ?? 0,
        reps: card.reps ?? card.reviewLevel ?? 0,
        lapses: card.lapses ?? 0,
      })
      const isCorrect = rating !== 'again'
      const ts = now()
      await db.execute(
        `UPDATE flashcards SET
           review_level=?,next_review_at=?,
           correct_count=?,wrong_count=?,
           ease_factor=?,interval_days=?,reps=?,lapses=?,
           updated_at=?,dirty=1
         WHERE id=?`,
        [
          reviewLevel, nextReviewAt.toISOString(),
          isCorrect ? card.correctCount + 1 : card.correctCount,
          !isCorrect ? card.wrongCount + 1 : card.wrongCount,
          ease, interval, reps, lapses,
          ts, card.id,
        ],
      )
      try {
        await db.execute(
          'INSERT INTO review_logs (id,user_id,flashcard_id,rating,reviewed_at,dirty) VALUES (?,?,?,?,?,1)',
          [uid(), card.userId, card.id, rating, ts],
        )
      } catch { /* non-critical */ }
      const rows = await db.query<Record<string, unknown>>('SELECT * FROM flashcards WHERE id = ?', [card.id])
      return mapRow(rows[0])
    },

    async delete(id: string, userId: string): Promise<void> {
      const ts = now()
      await db.execute(
        'UPDATE flashcards SET deleted_at=?,updated_at=?,dirty=1 WHERE id=? AND user_id=?',
        [ts, ts, id, userId],
      )
    },

    async bulkCreate(userId: string, topicId: string, cards: { question: string; answer: string }[]): Promise<Flashcard[]> {
      const ts = now()
      const result: Flashcard[] = []
      for (const c of cards) {
        const id = uid()
        await db.execute(
          `INSERT INTO flashcards
             (id,user_id,topic_id,question,answer,correct_count,wrong_count,review_level,
              next_review_at,ease_factor,interval_days,reps,lapses,created_at,updated_at,dirty)
           VALUES (?,?,?,?,?,0,0,0,?,2.5,0,0,0,?,?,1)`,
          [id, userId, topicId, c.question, c.answer, ts, ts, ts],
        )
        const rows = await db.query<Record<string, unknown>>('SELECT * FROM flashcards WHERE id = ?', [id])
        result.push(mapRow(rows[0]))
      }
      return result
    },

    async restore(card: Flashcard): Promise<Flashcard> {
      const ts = now()
      await db.execute(
        'UPDATE flashcards SET deleted_at=NULL,updated_at=?,dirty=1 WHERE id=?',
        [ts, card.id],
      )
      const rows = await db.query<Record<string, unknown>>('SELECT * FROM flashcards WHERE id = ?', [card.id])
      return mapRow(rows[0])
    },

    async search(userId: string, query: string): Promise<Flashcard[]> {
      const q = `%${query}%`
      const rows = await db.query<Record<string, unknown>>(
        'SELECT * FROM flashcards WHERE user_id=? AND deleted_at IS NULL AND (question LIKE ? OR answer LIKE ?) LIMIT 50',
        [userId, q, q],
      )
      return rows.map(mapRow)
    },

    async getWeak(userId: string): Promise<Flashcard[]> {
      const rows = await db.query<Record<string, unknown>>(
        'SELECT * FROM flashcards WHERE user_id=? AND deleted_at IS NULL AND wrong_count>0',
        [userId],
      )
      return rows.map(mapRow)
        .filter(c => isWeak(c.correctCount, c.wrongCount))
        .sort((a, b) => (b.wrongCount / (b.correctCount + b.wrongCount)) - (a.wrongCount / (a.correctCount + a.wrongCount)))
    },

    async getByTopics(topicIds: string[]): Promise<Flashcard[]> {
      if (!topicIds.length) return []
      const rows = await db.query<Record<string, unknown>>(
        `SELECT * FROM flashcards WHERE topic_id IN (${placeholders(topicIds.length)}) AND deleted_at IS NULL`,
        topicIds,
      )
      return rows.map(mapRow)
    },

    async getCountsByTopics(topicIds: string[]): Promise<Record<string, number>> {
      if (!topicIds.length) return {}
      const rows = await db.query<{ topic_id: string; n: number }>(
        `SELECT topic_id, COUNT(*) as n FROM flashcards WHERE topic_id IN (${placeholders(topicIds.length)}) AND deleted_at IS NULL GROUP BY topic_id`,
        topicIds,
      )
      return Object.fromEntries(rows.map(r => [r.topic_id, r.n]))
    },

    async getDueCountsByTopics(topicIds: string[]): Promise<Record<string, number>> {
      if (!topicIds.length) return {}
      const rows = await db.query<{ topic_id: string; n: number }>(
        `SELECT topic_id, COUNT(*) as n FROM flashcards WHERE topic_id IN (${placeholders(topicIds.length)}) AND deleted_at IS NULL AND next_review_at<=? GROUP BY topic_id`,
        [...topicIds, now()],
      )
      return Object.fromEntries(rows.map(r => [r.topic_id, r.n]))
    },

    async getMasteredCountsByTopics(topicIds: string[]): Promise<Record<string, number>> {
      if (!topicIds.length) return {}
      const rows = await db.query<{ topic_id: string; n: number }>(
        `SELECT topic_id, COUNT(*) as n FROM flashcards WHERE topic_id IN (${placeholders(topicIds.length)}) AND deleted_at IS NULL AND review_level>=5 GROUP BY topic_id`,
        topicIds,
      )
      return Object.fromEntries(rows.map(r => [r.topic_id, r.n]))
    },

    async getReviewBuckets(userId: string) {
      const rows = await db.query<Record<string, unknown>>(
        'SELECT * FROM flashcards WHERE user_id=? AND deleted_at IS NULL ORDER BY next_review_at ASC LIMIT 1000',
        [userId],
      )
      const all = rows.map(mapRow)
      const buckets = { dueNow: [] as Flashcard[], d1: [] as Flashcard[], d3: [] as Flashcard[], d7: [] as Flashcard[], later: [] as Flashcard[] }
      for (const c of all) buckets[bucketForReview(c.nextReviewAt)].push(c)
      return { ...buckets, all }
    },
  }
}
