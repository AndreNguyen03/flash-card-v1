import { useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'

/**
 * Subscribes to Supabase Realtime postgres_changes for the given tables
 * and calls onRefresh whenever any row owned by this user changes.
 * All channels share the same underlying WebSocket connection.
 */
export function useRealtimeSync(
  userId: string | undefined,
  tables: string[],
  onRefresh: () => void,
) {
  // Keep a stable ref to the callback so re-renders don't trigger resubscription
  const onRefreshRef = useRef(onRefresh)
  onRefreshRef.current = onRefresh

  useEffect(() => {
    if (!userId) return

    const channel = supabase.channel(`realtime-${Math.random().toString(36).slice(2)}`)

    for (const table of tables) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `user_id=eq.${userId}` },
        () => onRefreshRef.current(),
      )
    }

    channel.subscribe((status, err) => {
      if (err) console.error('[Realtime]', status, err)
    })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps
}
