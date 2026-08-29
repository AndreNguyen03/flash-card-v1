import type { ReviewRating } from '@flashlearn/shared-types'

const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE

export function scheduleNextReview(rating: ReviewRating): { reviewLevel: number; nextReviewAt: Date } {
  const now = Date.now()

  switch (rating) {
    case 'again':
      return { reviewLevel: 0, nextReviewAt: new Date(now + 10 * MINUTE) }
    case 'hard':
      return { reviewLevel: 1, nextReviewAt: new Date(now + 1 * DAY) }
    case 'good':
      return { reviewLevel: 2, nextReviewAt: new Date(now + 3 * DAY) }
    case 'easy':
      return { reviewLevel: 3, nextReviewAt: new Date(now + 7 * DAY) }
  }
}

export function isDue(nextReviewAt: string): boolean {
  return new Date(nextReviewAt) <= new Date()
}

export function isWeak(correctCount: number, wrongCount: number): boolean {
  const total = correctCount + wrongCount
  if (total === 0) return false
  return wrongCount / total > 0.3
}
