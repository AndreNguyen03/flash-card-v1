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

// ── QR Sync ──────────────────────────────────────────────────

export type QRSyncStatus = 'pending' | 'scanned' | 'pin_verified' | 'syncing' | 'complete' | 'error'

export interface QRSyncSession {
  id: string
  userId: string
  pin: string
  status: QRSyncStatus
  errorCode: string | null
  expiresAt: string
  createdAt: string
}

/** Compact payload encoded inside the QR code (kept short to minimise QR version) */
export interface QRPayload {
  sid: string  // session UUID
  uid: string  // user UUID — mobile checks this matches its own user
  exp: number  // Unix epoch seconds
  v: 1         // schema version
}
