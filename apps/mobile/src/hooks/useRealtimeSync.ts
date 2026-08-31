import { useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'

export function useRealtimeSync(
  userId: string | undefined,
  tables: string[],
  onRefresh: () => void,
) {
  const onRefreshRef = useRef(onRefresh)
  onRefreshRef.current = onRefresh

  const tablesKey = [...tables].sort().join(',')

  useEffect(() => {
    if (!userId) return

    const channel = supabase.channel(`realtime:${userId}:${tablesKey}`)

    for (const table of tablesKey.split(',')) {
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
  }, [userId, tablesKey])
}
