import { supabase } from '../lib/supabase'
import { scheduleNextReview, isWeak } from '@flashlearn/shared-utils'
import type { Flashcard, ReviewRating } from '@flashlearn/shared-types'

export const flashcardsApi = {
  async getByTopic(topicId: string): Promise<Flashcard[]> {
    const { data, error } = await supabase
      .from('flashcards')
      .select('*')
      .eq('topic_id', topicId)
      .order('created_at', { ascending: false })

    if (error) throw error
    return data.map(mapFlashcard)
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
      .insert({
        user_id: userId,
        topic_id: topicId,
        question,
        answer,
        next_review_at: new Date().toISOString(),
      })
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
    const { reviewLevel, nextReviewAt } = scheduleNextReview(rating)
    const isCorrect = rating !== 'again'

    const { data, error } = await supabase
      .from('flashcards')
      .update({
        review_level: reviewLevel,
        next_review_at: nextReviewAt.toISOString(),
        correct_count: isCorrect ? card.correctCount + 1 : card.correctCount,
        wrong_count: !isCorrect ? card.wrongCount + 1 : card.wrongCount,
        updated_at: new Date().toISOString(),
      })
      .eq('id', card.id)
      .select()
      .single()

    if (error) throw error

    try {
      await supabase.from('review_logs').insert({
        user_id: card.userId,
        flashcard_id: card.id,
        rating,
      })
    } catch { /* non-critical */ }

    return mapFlashcard(data)
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('flashcards').delete().eq('id', id)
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
      // Fallback: insert without explicit id if RLS blocks
      const { data: d2, error: e2 } = await supabase
        .from('flashcards')
        .insert({
          user_id: card.userId,
          topic_id: card.topicId,
          question: card.question,
          answer: card.answer,
          next_review_at: new Date().toISOString(),
        })
        .select()
        .single()
      if (e2) throw error
      return mapFlashcard(d2)
    }
    return mapFlashcard(data)
  },

  async search(userId: string, query: string): Promise<Flashcard[]> {
    const q = query.trim().toLowerCase()
    if (!q) return []
    // Use client-side filtering to avoid Supabase .or escaping issues with commas/%
    const { data, error } = await supabase.from('flashcards').select('*').eq('user_id', userId).limit(500)
    if (error) throw error
    return (data ?? [])
      .map(mapFlashcard)
      .filter((c) => c.question.toLowerCase().includes(q) || c.answer.toLowerCase().includes(q))
      .slice(0, 50)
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
    const { data, error } = await supabase
      .from('flashcards')
      .select('*')
      .in('topic_id', topicIds)
    if (error) throw error
    return data.map(mapFlashcard)
  },

  async getCountsByTopics(topicIds: string[]): Promise<Record<string, number>> {
    if (topicIds.length === 0) return {}
    const { data, error } = await supabase
      .from('flashcards')
      .select('topic_id')
      .in('topic_id', topicIds)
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
}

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
  }
}
