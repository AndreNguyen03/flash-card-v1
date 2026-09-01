import { useEffect, useRef } from 'react'
import { useAppStore } from '../store'
import { flashcardsApi } from '../api/flashcards'

async function sendTauriNotification(title: string, body: string) {
  const { isPermissionGranted, requestPermission, sendNotification } =
    await import('@tauri-apps/plugin-notification')
  let granted = await isPermissionGranted()
  if (!granted) {
    const perm = await requestPermission()
    granted = perm === 'granted'
  }
  if (!granted) throw new Error('Notification permission denied')
  sendNotification({ title, body })
}

export function useReminder() {
  const reminderEnabled = useAppStore((s) => s.reminderEnabled)
  const reminderTime    = useAppStore((s) => s.reminderTime)
  const user            = useAppStore((s) => s.user)
  const lang            = useAppStore((s) => s.language)
  const lastFired       = useRef<string | null>(null)

  useEffect(() => {
    if (!reminderEnabled || !user) return

    const check = async () => {
      const now  = new Date()
      const hhmm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0')
      if (hhmm !== reminderTime) return

      const today = now.toISOString().slice(0, 10)
      if (lastFired.current === today) return

      try {
        const buckets = await flashcardsApi.getReviewBuckets(user.id)
        const due = buckets.dueNow.length
        if (due === 0) return
        lastFired.current = today
        const body = lang === 'vi'
          ? `${due} thẻ đến hạn hôm nay — hãy ôn ngay nhé!`
          : `${due} cards due today — time to review!`
        await sendTauriNotification('FlashLearn', body)
      } catch (e) {
        console.error('[reminder]', e)
      }
    }

    // Check every 30s to avoid missing the minute window
    const id = setInterval(check, 30000)
    check()
    return () => clearInterval(id)
  }, [reminderEnabled, reminderTime, user, lang])
}
