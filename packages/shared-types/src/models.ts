export interface User {
  id: string
  email: string
  isAnonymous: boolean
  createdAt: string
}

export interface Topic {
  id: string
  userId: string
  name: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  examDate?: string | null
  dailyGoal?: number | null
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
  easeFactor: number
  intervalDays: number
  reps: number
  lapses: number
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

// -- Billing / Credits -----------------------------------------

export type CreditReason = 'free_grant' | 'purchase' | 'ai_generate' | 'refund' | 'admin_adjust' | 'daily_reset'

export interface CreditBalance {
  userId: string
  balance: number
  updatedAt: string
}

export interface CreditLedgerEntry {
  id: string
  userId: string
  delta: number
  reason: CreditReason
  refId: string | null
  stripePaymentIntentId: string | null
  createdAt: string
}

export interface CreditPack {
  id: string
  label: string
  credits: number
  priceCents: number
  currency: 'vnd'
  stripePriceId?: string
}

export const CREDIT_PACKS: CreditPack[] = [
  { id: 'pack_100', label: '100 cards', credits: 100, priceCents: 19000, currency: 'vnd', stripePriceId: 'price_1UAWJPK1UseQv4PcHqw2DK50' },
  { id: 'pack_300', label: '300 cards', credits: 300, priceCents: 39000, currency: 'vnd', stripePriceId: 'price_1UAWJUK1UseQv4PcRpuMKiMl' },
  { id: 'pack_700', label: '700 cards', credits: 700, priceCents: 79000, currency: 'vnd', stripePriceId: 'price_1UAWJYK1UseQv4Pc2efRnNvG' },
]

export const FREE_CREDIT_GRANT = 50

// Daily AI limit: max AI-generated cards per user per calendar day (VN time)
export const DAILY_AI_LIMIT = 100

export interface DailyAiUsage {
  used: number
  limit: number
  remaining: number
  resetAt: string // ISO timestamp of next reset (00:00 VN)
}

// -- QR Sync --------------------------------------------------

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

export interface QRPayload {
  sid: string
  uid: string
  exp: number
  v: 1
}
