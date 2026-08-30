export interface User {
  id: string
  email: string
  createdAt: string
}

export interface Topic {
  id: string
  userId: string
  name: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface Flashcard {
  id: string
  userId: string
  topicId: string
  question: string
  answer: string
  correctCount: number
  wrongCount: number
  reviewLevel: number
  nextReviewAt: string
  createdAt: string
  updatedAt: string
}

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy'

export interface StudySession {
  flashcardId: string
  rating: ReviewRating
  reviewedAt: string
}

export interface DashboardStats {
  totalTopics: number
  totalFlashcards: number
  dueFlashcards: number
  weakFlashcards: number
  reviewsToday: number
  currentStreak: number
  longestStreak: number
}
