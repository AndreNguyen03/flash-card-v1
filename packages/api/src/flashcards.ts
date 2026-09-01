import type { SupabaseClient } from '@supabase/supabase-js'
import { scheduleNextReview, isWeak, bucketForReview } from '@flashlearn/shared-utils'
import type { Flashcard, ReviewRating } from '@flashlearn/shared-types'
import type { Database } from '@flashlearn/shared-types'

type Client = SupabaseClient<Database>

function mapFlashcard(row: {
  id: string
  user_id: string
  topic_id: string
  question: string
  answer: string
  correct_count: number
  wrong_count: number
  review_level: number
  next_review_at: string
  created_at: string
  updated_at: string
  ease_factor?: number | null
  interval_days?: number | null
  reps?: number | null
  lapses?: number | null
}): Flashcard {
  return {
    id: row.id,
    userId: row.user_id,
    topicId: row.topic_id,
    question: row.question,
    answer: row.answer,
    correctCount: row.correct_count,
    wrongCount: row.wrong_count,
    reviewLevel: row.review_level,
    nextReviewAt: row.next_review_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    easeFactor: row.ease_factor ?? 2.5,
    intervalDays: row.interval_days ?? 0,
    reps: row.reps ?? row.review_level ?? 0,
    lapses: row.lapses ?? 0,
  }
}

export function createFlashcardsApi(supabase: Client) {
  return {
    async getByTopic(topicId: string): Promise<Flashcard[]> {
      const { data, error } = await supabase
        .from('flashcards')
        .select('*')
        .eq('topic_id', topicId)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data.map(mapFlashcard)
    },

    async getByTopicPage(
      topicId: string,
      page: number,
      pageSize: number,
    ): Promise<{ cards: Flashcard[]; total: number }> {
      const from = page * pageSize
      const to = from + pageSize - 1
      const { data, error, count } = await supabase
        .from('flashcards')
        .select('*', { count: 'exact' })
        .eq('topic_id', topicId)
        .order('created_at', { ascending: false })
        .range(from, to)
      if (error) throw error
      return { cards: (data ?? []).map(mapFlashcard), total: count ?? 0 }
    },

    async getDue(userId: string): Promise<Flashcard[]> {
      const { data, error } = await supabase
        .from('flashcards')
        .select('*')
        .eq('user_id', userId)
        .lte('next_review_at', new Date().toISOString())
      if (error) throw error
      return data.map(mapFlashcard)
    },

    async create(
      userId: string,
      topicId: string,
      question: string,
      answer: string,
    ): Promise<Flashcard> {
      const { data, error } = await supabase
        .from('flashcards')
        .insert({ user_id: userId, topic_id: topicId, question, answer, next_review_at: new Date().toISOString() })
        .select()
        .single()
      if (error) throw error
      return mapFlashcard(data)
    },

    async update(id: string, question: string, answer: string): Promise<Flashcard> {
      const { data, error } = await supabase
        .from('flashcards')
        .update({ question, answer, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single()
      if (error) throw error
      return mapFlashcard(data)
    },

    async review(card: Flashcard, rating: ReviewRating): Promise<Flashcard> {
      const { ease, interval, reps, lapses, reviewLevel, nextReviewAt } = scheduleNextReview(rating, {
        ease: card.easeFactor ?? 2.5,
        interval: card.intervalDays ?? 0,
        reps: card.reps ?? card.reviewLevel ?? 0,
        lapses: card.lapses ?? 0,
      })
      const isCorrect = rating !== 'again'
      const { data, error } = await supabase
        .from('flashcards')
        .update({
          review_level: reviewLevel,
          next_review_at: nextReviewAt.toISOString(),
          correct_count: isCorrect ? card.correctCount + 1 : card.correctCount,
          wrong_count: !isCorrect ? card.wrongCount + 1 : card.wrongCount,
          ease_factor: ease,
          interval_days: interval,
          reps,
          lapses,
          updated_at: new Date().toISOString(),
        })
        .eq('id', card.id)
        .select()
        .single()
      if (error) throw error

      try {
        await supabase.from('review_logs').insert({ user_id: card.userId, flashcard_id: card.id, rating })
      } catch { /* review_log insert is non-critical — don't block the card update */ }

      return mapFlashcard(data)
    },

    async delete(id: string, userId: string): Promise<void> {
      const { error } = await supabase.from('flashcards').delete().eq('id', id).eq('user_id', userId)
      if (error) throw error
    },

    async bulkCreate(
      userId: string,
      topicId: string,
      cards: { question: string; answer: string }[],
    ): Promise<Flashcard[]> {
      if (cards.length === 0) return []
      const rows = cards.map((c) => ({
        user_id: userId,
        topic_id: topicId,
        question: c.question,
        answer: c.answer,
        next_review_at: new Date().toISOString(),
      }))
      const { data, error } = await supabase.from('flashcards').insert(rows).select()
      if (error) throw error
      return (data ?? []).map(mapFlashcard)
    },

    async restore(card: Flashcard): Promise<Flashcard> {
      const { data, error } = await supabase
        .from('flashcards')
        .insert({
          id: card.id,
          user_id: card.userId,
          topic_id: card.topicId,
          question: card.question,
          answer: card.answer,
          correct_count: card.correctCount,
          wrong_count: card.wrongCount,
          review_level: card.reviewLevel,
          next_review_at: card.nextReviewAt,
        })
        .select()
        .single()
      if (error) {
        // Fallback: insert without original id (Supabase may reject duplicate PK after hard delete)
        const { data: d2, error: e2 } = await supabase
          .from('flashcards')
          .insert({ user_id: card.userId, topic_id: card.topicId, question: card.question, answer: card.answer, next_review_at: new Date().toISOString() })
          .select()
          .single()
        if (e2) throw error
        return mapFlashcard(d2)
      }
      return mapFlashcard(data)
    },

    async search(userId: string, query: string): Promise<Flashcard[]> {
      const q = query.trim()
      if (!q) return []
      const { data, error } = await supabase
        .from('flashcards')
        .select('*')
        .eq('user_id', userId)
        .or(`question.ilike.%${q}%,answer.ilike.%${q}%`)
        .limit(50)
      if (error) throw error
      return (data ?? []).map(mapFlashcard)
    },

    async getWeak(userId: string): Promise<Flashcard[]> {
      const { data, error } = await supabase
        .from('flashcards')
        .select('*')
        .eq('user_id', userId)
        .gt('wrong_count', 0)
      if (error) throw error
      return data
        .map(mapFlashcard)
        .filter((c) => isWeak(c.correctCount, c.wrongCount))
        .sort((a, b) => {
          const rateA = a.wrongCount / (a.correctCount + a.wrongCount)
          const rateB = b.wrongCount / (b.correctCount + b.wrongCount)
          return rateB - rateA
        })
    },

    async getByTopics(topicIds: string[]): Promise<Flashcard[]> {
      if (topicIds.length === 0) return []
      const { data, error } = await supabase.from('flashcards').select('*').in('topic_id', topicIds)
      if (error) throw error
      return data.map(mapFlashcard)
    },

    async getCountsByTopics(topicIds: string[]): Promise<Record<string, number>> {
      if (topicIds.length === 0) return {}
      const { data, error } = await supabase.from('flashcards').select('topic_id').in('topic_id', topicIds)
      if (error) throw error
      return (data ?? []).reduce<Record<string, number>>((acc, row) => {
        acc[row.topic_id] = (acc[row.topic_id] ?? 0) + 1
        return acc
      }, {})
    },

    async getDueCountsByTopics(topicIds: string[]): Promise<Record<string, number>> {
      if (topicIds.length === 0) return {}
      const { data, error } = await supabase
        .from('flashcards')
        .select('topic_id')
        .in('topic_id', topicIds)
        .lte('next_review_at', new Date().toISOString())
      if (error) throw error
      return (data ?? []).reduce<Record<string, number>>((acc, row) => {
        acc[row.topic_id] = (acc[row.topic_id] ?? 0) + 1
        return acc
      }, {})
    },

    async getMasteredCountsByTopics(topicIds: string[]): Promise<Record<string, number>> {
      if (topicIds.length === 0) return {}
      const { data, error } = await supabase
        .from('flashcards')
        .select('topic_id')
        .in('topic_id', topicIds)
        .gte('review_level', 5)
      if (error) throw error
      return (data ?? []).reduce<Record<string, number>>((acc, row) => {
        acc[row.topic_id] = (acc[row.topic_id] ?? 0) + 1
        return acc
      }, {})
    },

    async getReviewBuckets(userId: string): Promise<{
      dueNow: Flashcard[]
      d1: Flashcard[]
      d3: Flashcard[]
      d7: Flashcard[]
      later: Flashcard[]
      all: Flashcard[]
    }> {
      const { data, error } = await supabase
        .from('flashcards')
        .select('*')
        .eq('user_id', userId)
        .order('next_review_at', { ascending: true })
        .limit(1000)
      if (error) throw error
      const all = (data ?? []).map(mapFlashcard)
      const buckets = { dueNow: [] as Flashcard[], d1: [] as Flashcard[], d3: [] as Flashcard[], d7: [] as Flashcard[], later: [] as Flashcard[] }
      for (const c of all) {
        const b = bucketForReview(c.nextReviewAt)
        buckets[b].push(c)
      }
      return { ...buckets, all }
    },
  }
}
