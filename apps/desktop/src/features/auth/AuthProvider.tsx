import { useEffect, type ReactNode } from 'react'
import { supabase } from '../../lib/supabase'
import { useAppStore } from '../../store'
import type { User } from '@flashlearn/shared-types'

export function AuthProvider({ children }: { children: ReactNode }) {
  const setUser         = useAppStore((s) => s.setUser)
  const setSessionLoading = useAppStore((s) => s.setSessionLoading)
  const localUserId     = useAppStore((s) => s.localUserId)

  useEffect(() => {
    let cancelled = false

    // localUser is always available — data lives in local SQLite keyed by localUserId.
    // Supabase session only enriches the profile (email, non-anon flag).
    const localUser = (): User => ({
      id: localUserId,
      email: '',
      isAnonymous: true,
      createdAt: new Date().toISOString(),
    })

    async function init() {
      try {
        const { data } = await supabase.auth.getSession()
        if (cancelled) return
        if (data.session?.user) {
          const su = data.session.user
          setUser({ id: localUserId, email: su.email ?? '', isAnonymous: su.is_anonymous ?? false, createdAt: su.created_at ?? '' })
        } else {
          // No Supabase session — still work fully offline with localUserId
          setUser(localUser())
        }
      } catch {
        if (!cancelled) setUser(localUser())
      } finally {
        if (!cancelled) setSessionLoading(false)
      }
    }

    init()

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (cancelled) return
      if (session?.user) {
        const su = session.user
        setUser({ id: localUserId, email: su.email ?? '', isAnonymous: su.is_anonymous ?? false, createdAt: su.created_at ?? '' })
      } else {
        // Logged out — keep app working with localUserId, just clear email
        setUser(localUser())
      }
    })

    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [localUserId])

  return <>{children}</>
}
