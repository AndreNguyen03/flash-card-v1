export interface Database {
  public: {
    Tables: {
      topics: {
        Row: {
          id: string
          user_id: string
          name: string
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      flashcards: {
        Row: {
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
        }
        Insert: {
          id?: string
          user_id: string
          topic_id: string
          question: string
          answer: string
          correct_count?: number
          wrong_count?: number
          review_level?: number
          next_review_at?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          topic_id?: string
          question?: string
          answer?: string
          correct_count?: number
          wrong_count?: number
          review_level?: number
          next_review_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      review_logs: {
        Row: {
          id: string
          user_id: string
          flashcard_id: string
          rating: string
          reviewed_at: string
        }
        Insert: {
          id?: string
          user_id: string
          flashcard_id: string
          rating: string
          reviewed_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          flashcard_id?: string
          rating?: string
          reviewed_at?: string
        }
        Relationships: []
      }
      qr_sync_sessions: {
        Row: {
          id: string
          user_id: string
          pin: string
          status: 'pending' | 'scanned' | 'pin_verified' | 'syncing' | 'complete' | 'error'
          error_code: string | null
          expires_at: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          pin: string
          status?: 'pending' | 'scanned' | 'pin_verified' | 'syncing' | 'complete' | 'error'
          error_code?: string | null
          expires_at?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          status?: 'pending' | 'scanned' | 'pin_verified' | 'syncing' | 'complete' | 'error'
          error_code?: string | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
  }
}
