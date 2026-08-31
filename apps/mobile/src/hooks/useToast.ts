import { useCallback, useRef, useState } from 'react'

export type ToastType = 'success' | 'error'

export function useToast() {
  const [toast, setToast] = useState<{ text: string; type: ToastType } | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const show = useCallback((text: string, type: ToastType = 'success') => {
    if (timerRef.current) clearTimeout(timerRef.current)
    setToast({ text, type })
    timerRef.current = setTimeout(() => setToast(null), 2800)
  }, [])

  return { toast, show }
}
