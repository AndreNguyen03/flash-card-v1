import type { ReviewRating } from '@flashlearn/shared-types'

const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE

export interface SrsState {
  ease: number // EF 1.3.. ~3.0, default 2.5
  interval: number // days
  reps: number // consecutive successes
  lapses: number
}

export interface ScheduleResult extends SrsState {
  reviewLevel: number
  nextReviewAt: Date
}

function clamp(n: number, min: number, max: number) { return Math.max(min, Math.min(max, n)) }
function fuzzDays(days: number): number {
  if (days <= 1) return days
  if (days <= 2) return days + (Math.random() < 0.5 ? 0 : 1)
  // 5-15% fuzz, keep deterministic enough for UI
  const pct = 0.05 + Math.random() * 0.10
  const delta = Math.round(days * pct)
  const sign = Math.random() < 0.5 ? -1 : 1
  return Math.max(1, days + sign * Math.max(1, delta))
}

/** SM-2 lite / Anki-lite auto schedule. User only rates, system picks next date. */
export function scheduleNextReview(
  rating: ReviewRating,
  state?: Partial<SrsState>,
): ScheduleResult {
  const now = Date.now()
  let ease = clamp(state?.ease ?? 2.5, 1.3, 10)
  let interval = Math.max(0, state?.interval ?? 0)
  let reps = Math.max(0, state?.reps ?? 0)
  let lapses = Math.max(0, state?.lapses ?? 0)
  let nextDays = 0

  switch (rating) {
    case 'again':
      reps = 0
      nextDays = 0 // 10m relearning
      ease = Math.max(1.3, ease - 0.20)
      lapses += 1
      interval = 0
      break
    case 'hard':
      ease = Math.max(1.3, ease - 0.15)
      nextDays = reps === 0 ? 1 : Math.round(interval * 1.2)
      reps += 1
      break
    case 'good':
      if (reps === 0) nextDays = 1
      else if (reps === 1) nextDays = 6
      else nextDays = Math.round(interval * ease)
      reps += 1
      break
    case 'easy':
      ease = ease + 0.15
      if (reps === 0) nextDays = 4
      else nextDays = Math.round(interval * ease * 1.3)
      reps += 1
      break
  }

  if (rating !== 'again') {
    nextDays = fuzzDays(clamp(nextDays, 1, 36500))
    interval = nextDays
  } else {
    interval = 0
  }

  const reviewLevel = reps // keep compatible: reviewLevel == reps (0..n), mastered >=5 still works after 5 goods
  const nextReviewAt = rating === 'again' ? new Date(now + 10 * MINUTE) : new Date(now + nextDays * DAY)

  return { ease, interval, reps, lapses, reviewLevel, nextReviewAt }
}

// Keep old signature for backwards compat (tests): scheduleNextReview('good') -> uses defaults
export function isDue(nextReviewAt: string): boolean {
  return new Date(nextReviewAt) <= new Date()
}

export function isWeak(correctCount: number, wrongCount: number): boolean {
  const total = correctCount + wrongCount
  if (total === 0) return false
  return wrongCount / total > 0.3
}

export function bucketForReview(nextReviewAt: string, now = Date.now()): 'dueNow' | 'd1' | 'd3' | 'd7' | 'later' {
  const t = new Date(nextReviewAt).getTime()
  const diffDays = (t - now) / DAY
  if (diffDays <= 0) return 'dueNow'
  if (diffDays <= 1.5) return 'd1'
  if (diffDays <= 3.5) return 'd3'
  if (diffDays <= 7.5) return 'd7'
  return 'later'
}
