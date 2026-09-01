import { supabase } from '../../lib/supabase'
import type { User } from '@flashlearn/shared-types'

export function mapSupabaseUser(supabaseUser: {
  id: string
  email?: string
  is_anonymous?: boolean
  created_at: string
}): User {
  return {
    id: supabaseUser.id,
    email: supabaseUser.email ?? '',
    isAnonymous: supabaseUser.is_anonymous ?? false,
    createdAt: supabaseUser.created_at,
  }
}

export const authApi = {
  async signInAnonymously() {
    const { data, error } = await supabase.auth.signInAnonymously()
    if (error) throw error
    return data
  },

  async signUp(email: string, password: string) {
    const { data, error } = await supabase.auth.signUp({ email, password })
    if (error) throw error
    return data
  },

  async signIn(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  },

  /** Upgrade anonymous account to real email account — preserves all data */
  async upgradeToEmailAccount(email: string, password: string) {
    const { data, error } = await supabase.auth.updateUser({ email, password })
    if (error) throw error
    return data
  },

  async signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  },

  async resetPassword(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email)
    if (error) throw error
  },
}
