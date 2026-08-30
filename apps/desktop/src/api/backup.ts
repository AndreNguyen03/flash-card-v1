import { supabase } from '../lib/supabase'

export interface BackupData {
  version: 1
  exportedAt: string
  topics: {
    id: string
    name: string
    createdAt: string
    updatedAt: string
  }[]
  flashcards: {
    id: string
    topicId: string
    question: string
    answer: string
    correctCount: number
    wrongCount: number
    reviewLevel: number
    nextReviewAt: string
    createdAt: string
    updatedAt: string
  }[]
  reviewLogs: {
    id: string
    flashcardId: string
    rating: string
    reviewedAt: string
  }[]
}

const BATCH = 500

export const backupApi = {
  async exportData(userId: string): Promise<BackupData> {
    const [topicsRes, flashcardsRes, logsRes] = await Promise.all([
      supabase.from('topics').select('*').eq('user_id', userId).order('created_at'),
      supabase.from('flashcards').select('*').eq('user_id', userId).order('created_at'),
      supabase.from('review_logs').select('*').eq('user_id', userId).order('reviewed_at'),
    ])

    if (topicsRes.error) throw topicsRes.error
    if (flashcardsRes.error) throw flashcardsRes.error
    if (logsRes.error) throw logsRes.error

    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      topics: (topicsRes.data ?? []).map((t) => ({
        id: t.id,
        name: t.name,
        createdAt: t.created_at,
        updatedAt: t.updated_at,
      })),
      flashcards: (flashcardsRes.data ?? []).map((f) => ({
        id: f.id,
        topicId: f.topic_id,
        question: f.question,
        answer: f.answer,
        correctCount: f.correct_count,
        wrongCount: f.wrong_count,
        reviewLevel: f.review_level,
        nextReviewAt: f.next_review_at,
        createdAt: f.created_at,
        updatedAt: f.updated_at,
      })),
      reviewLogs: (logsRes.data ?? []).map((r) => ({
        id: r.id,
        flashcardId: r.flashcard_id,
        rating: r.rating,
        reviewedAt: r.reviewed_at,
      })),
    }
  },

  async importData(userId: string, data: BackupData): Promise<void> {
    if (data.version !== 1) throw new Error('Unsupported backup version')
    if (!Array.isArray(data.topics) || !Array.isArray(data.flashcards)) {
      throw new Error('Invalid backup file format')
    }

    // Upsert topics
    for (let i = 0; i < data.topics.length; i += BATCH) {
      const batch = data.topics.slice(i, i + BATCH).map((t) => ({
        id: t.id,
        user_id: userId,
        name: t.name,
        created_at: t.createdAt,
        updated_at: t.updatedAt,
      }))
      const { error } = await supabase.from('topics').upsert(batch)
      if (error) throw error
    }

    // Upsert flashcards
    for (let i = 0; i < data.flashcards.length; i += BATCH) {
      const batch = data.flashcards.slice(i, i + BATCH).map((f) => ({
        id: f.id,
        user_id: userId,
        topic_id: f.topicId,
        question: f.question,
        answer: f.answer,
        correct_count: f.correctCount,
        wrong_count: f.wrongCount,
        review_level: f.reviewLevel,
        next_review_at: f.nextReviewAt,
        created_at: f.createdAt,
        updated_at: f.updatedAt,
      }))
      const { error } = await supabase.from('flashcards').upsert(batch)
      if (error) throw error
    }

    // Upsert review logs
    const logs = data.reviewLogs ?? []
    for (let i = 0; i < logs.length; i += BATCH) {
      const batch = logs.slice(i, i + BATCH).map((r) => ({
        id: r.id,
        user_id: userId,
        flashcard_id: r.flashcardId,
        rating: r.rating,
        reviewed_at: r.reviewedAt,
      }))
      const { error } = await supabase.from('review_logs').upsert(batch)
      if (error) throw error
    }
  },
}
