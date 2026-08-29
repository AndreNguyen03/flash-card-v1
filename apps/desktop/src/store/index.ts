import { create } from 'zustand'
import type { User } from '@flashlearn/shared-types'

interface AppState {
  user: User | null
  sessionLoading: boolean
  theme: 'light' | 'dark'
  setUser: (user: User | null) => void
  setSessionLoading: (loading: boolean) => void
  setTheme: (theme: 'light' | 'dark') => void
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  sessionLoading: true,
  theme: 'dark',
  setUser: (user) => set({ user }),
  setSessionLoading: (loading) => set({ sessionLoading: loading }),
  setTheme: (theme) => set({ theme }),
}))
