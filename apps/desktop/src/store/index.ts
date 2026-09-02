import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User, Topic } from '@flashlearn/shared-types'
import type { Language } from '@flashlearn/shared-utils'

interface AppState {
  // Permanent local ID — generated once, never changes regardless of auth state
  localUserId: string
  user: User | null
  sessionLoading: boolean
  theme: 'light' | 'dark'
  language: Language
  topics: Topic[]
  topicsLoading: boolean
  overlayMode: boolean
  dailyGoal: number
  reminderEnabled: boolean
  reminderTime: string
  openRouterKey: string
  setUser: (user: User | null) => void
  setSessionLoading: (loading: boolean) => void
  setTheme: (theme: 'light' | 'dark') => void
  setLanguage: (lang: Language) => void
  setTopics: (topics: Topic[]) => void
  setTopicsLoading: (loading: boolean) => void
  addTopic: (topic: Topic) => void
  updateTopic: (topic: Topic) => void
  removeTopic: (id: string) => void
  clearTopics: () => void
  setOverlayMode: (mode: boolean) => void
  setDailyGoal: (n: number) => void
  setReminderEnabled: (b: boolean) => void
  setReminderTime: (s: string) => void
  setOpenRouterKey: (k: string) => void
}

const prefersDark =
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-color-scheme: dark)').matches

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      localUserId: crypto.randomUUID(), // generated once on first launch
      user: null,
      sessionLoading: true,
      theme: prefersDark ? 'dark' : 'light',
      language: 'vi' as Language,
      topics: [],
      topicsLoading: false,
      overlayMode: false,
      dailyGoal: 20,
      reminderEnabled: false,
      reminderTime: '09:00',
      openRouterKey: '',
      setUser: (user) => set({ user }),
      setSessionLoading: (loading) => set({ sessionLoading: loading }),
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setTopics: (topics) => set({ topics }),
      setTopicsLoading: (loading) => set({ topicsLoading: loading }),
      addTopic: (topic) => set((state) => ({ topics: [topic, ...state.topics] })),
      updateTopic: (topic) =>
        set((state) => ({
          topics: state.topics.map((t) => (t.id === topic.id ? topic : t)),
        })),
      removeTopic: (id) =>
        set((state) => ({
          topics: state.topics.filter((t) => t.id !== id),
        })),
      clearTopics: () => set({ topics: [] }),
      setOverlayMode: (mode) => set({ overlayMode: mode }),
      setDailyGoal: (dailyGoal) => set({ dailyGoal }),
      setReminderEnabled: (reminderEnabled) => set({ reminderEnabled }),
      setReminderTime: (reminderTime) => set({ reminderTime }),
      setOpenRouterKey: (openRouterKey) => set({ openRouterKey }),
    }),
    {
      name: 'flashlearn-settings',
      partialize: (state) => ({
        localUserId: state.localUserId,
        theme: state.theme,
        language: state.language,
        dailyGoal: state.dailyGoal,
        reminderEnabled: state.reminderEnabled,
        reminderTime: state.reminderTime,
        openRouterKey: state.openRouterKey,
      }),
    },
  ),
)
