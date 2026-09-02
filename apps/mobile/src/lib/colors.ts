import { useColorScheme } from 'react-native'
import { useAppStore } from '../store'

const D = {
  bg:          '#050510',
  surface:     '#0F1020',
  elevated:    '#13151C',
  border:      'rgba(255,255,255,0.06)',
  accent:      '#7B61FF',
  accentMuted: 'rgba(123,97,255,0.12)',
  t1:          '#F0F2F5',
  t2:          '#9FA6B3',
  t3:          '#8B919E',
  error:       '#F87171',
  errorMuted:  'rgba(239,68,68,0.10)',
  success:     '#34D399',
  warning:     '#FCD34D',
} as const

const L = {
  bg:          '#F8F9FB',
  surface:     '#FFFFFF',
  elevated:    '#F2F3F7',
  border:      'rgba(0,0,0,0.07)',
  accent:      '#4F46E5',
  accentMuted: 'rgba(79,70,229,0.10)',
  t1:          '#0F1115',
  t2:          '#6B7280',
  t3:          '#9CA3AF',
  error:       '#EF4444',
  errorMuted:  'rgba(239,68,68,0.08)',
  success:     '#059669',
  warning:     '#D97706',
} as const

export type Colors = typeof D | typeof L

export function useColors(): Colors {
  const theme = useAppStore((s) => s.theme)
  const system = useColorScheme()
  const isDark = theme === 'system' ? system === 'dark' : theme === 'dark'
  return (isDark ? D : L) as Colors
}
export function useIsDark() {
  const theme = useAppStore((s) => s.theme)
  const system = useColorScheme()
  return theme === 'system' ? system === 'dark' : theme === 'dark'
}
