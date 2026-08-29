import { create } from 'zustand'
import type { User } from '@flashlearn/shared-types'

interface AppState {
  user: User | null
  sessionLoading: boolean
  setUser: (user: User | null) => void
  setSessionLoading: (loading: boolean) => void
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  sessionLoading: true,
  setUser: (user) => set({ user }),
  setSessionLoading: (loading) => set({ sessionLoading: loading }),
}))
