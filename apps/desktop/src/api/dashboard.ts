import { supabase } from '../lib/supabase'
import { isWeak } from '@flashlearn/shared-utils'
import type { DashboardStats } from '@flashlearn/shared-types'

function computeStreaks(logs: { reviewed_at: string }[]): {
  currentStreak: number
  longestStreak: number
} {
  if (logs.length === 0) return { currentStreak: 0, longestStreak: 0 }

  // Use local calendar dates so midnight matches the user's timezone
  const toLocalDate = (iso: string) => {
    const d = new Date(iso)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  const dateSet = new Set(logs.map((l) => toLocalDate(l.reviewed_at)))
  const dates = [...dateSet].sort().reverse() // most recent first

  const today = toLocalDate(new Date().toISOString())
  const yesterday = toLocalDate(new Date(Date.now() - 86_400_000).toISOString())

  // Current streak — only live if reviewed today or yesterday
  let currentStreak = 0
  if (dates[0] === today || dates[0] === yesterday) {
    currentStreak = 1
    for (let i = 1; i < dates.length; i++) {
      const diffMs = new Date(dates[i - 1]).getTime() - new Date(dates[i]).getTime()
      const diffDays = Math.round(diffMs / 86_400_000)
      if (diffDays === 1) currentStreak++
      else break
    }
  }

  // Longest streak across all history
  let longestStreak = dates.length > 0 ? 1 : 0
  let run = 1
  for (let i = 1; i < dates.length; i++) {
    const diffMs = new Date(dates[i - 1]).getTime() - new Date(dates[i]).getTime()
    const diffDays = Math.round(diffMs / 86_400_000)
    if (diffDays === 1) {
      run++
      if (run > longestStreak) longestStreak = run
    } else {
      run = 1
    }
  }

  return { currentStreak, longestStreak: Math.max(longestStreak, currentStreak) }
}

export async function getHeatmap(userId: string): Promise<Record<string, number>> {
  const { data } = await supabase.from('review_logs').select('reviewed_at').eq('user_id', userId)
  const map: Record<string, number> = {}
  for (const r of data ?? []) {
    const d = new Date(r.reviewed_at)
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    map[k] = (map[k] ?? 0) + 1
  }
  return map
}

export const dashboardApi = {
  async getStats(userId: string): Promise<DashboardStats> {
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)

    const [
      topicsResult,
      flashcardsResult,
      dueResult,
      wrongResult,
      reviewsTodayResult,
      reviewLogsResult,
    ] = await Promise.all([
      supabase
        .from('topics')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId),
      supabase
        .from('flashcards')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId),
      supabase
        .from('flashcards')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId)
        .lte('next_review_at', new Date().toISOString()),
      supabase
        .from('flashcards')
        .select('correct_count, wrong_count')
        .eq('user_id', userId)
        .gt('wrong_count', 0),
      supabase
        .from('review_logs')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId)
        .gte('reviewed_at', todayStart.toISOString()),
      supabase
        .from('review_logs')
        .select('reviewed_at')
        .eq('user_id', userId),
    ])

    const weakFlashcards = (wrongResult.data ?? []).filter((c) =>
      isWeak(c.correct_count, c.wrong_count)
    ).length

    const { currentStreak, longestStreak } = computeStreaks(reviewLogsResult.data ?? [])

    return {
      totalTopics: topicsResult.count ?? 0,
      totalFlashcards: flashcardsResult.count ?? 0,
      dueFlashcards: dueResult.count ?? 0,
      weakFlashcards,
      reviewsToday: reviewsTodayResult.count ?? 0,
      currentStreak,
      longestStreak,
    }
  },
}
