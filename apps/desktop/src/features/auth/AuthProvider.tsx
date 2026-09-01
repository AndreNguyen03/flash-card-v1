import { useEffect, type ReactNode } from 'react'
import { supabase } from '../../lib/supabase'
import { useAppStore } from '../../store'
import { mapSupabaseUser } from './authApi'

export function AuthProvider({ children }: { children: ReactNode }) {
  const setUser = useAppStore((s) => s.setUser)
  const setSessionLoading = useAppStore((s) => s.setSessionLoading)

  useEffect(() => {
    let cancelled = false

    async function init() {
      try {
        const { data } = await supabase.auth.getSession()
        if (cancelled) return

        if (data.session?.user) {
          setUser(mapSupabaseUser(data.session.user))
        } else {
          try {
            const { data: anonData } = await supabase.auth.signInAnonymously()
            if (!cancelled) setUser(anonData.session?.user ? mapSupabaseUser(anonData.session.user) : null)
          } catch {
            // Supabase unreachable — let app render, show offline state
            if (!cancelled) setUser(null)
          }
        }
      } catch {
        if (!cancelled) setUser(null)
      } finally {
        if (!cancelled) setSessionLoading(false)
      }
    }

    init()

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ? mapSupabaseUser(session.user) : null)
    })

    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [])

  return <>{children}</>
}
