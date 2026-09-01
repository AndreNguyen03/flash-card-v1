import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User, Topic } from '@flashlearn/shared-types'
import type { Language } from '@flashlearn/shared-utils'

type Theme = 'light' | 'dark' | 'system'
interface AppState {
  user: User | null
  sessionLoading: boolean
  topics: Topic[]
  topicsLoading: boolean
  theme: Theme
  language: Language
  dailyGoal: number
  reminderEnabled: boolean
  reminderTime: string
  setUser: (user: User | null) => void
  setSessionLoading: (loading: boolean) => void
  setTopics: (topics: Topic[]) => void
  setTopicsLoading: (loading: boolean) => void
  addTopic: (topic: Topic) => void
  updateTopic: (topic: Topic) => void
  removeTopic: (id: string) => void
  clearTopics: () => void
  setTheme: (t: Theme) => void
  setLanguage: (l: Language) => void
  setDailyGoal: (n: number) => void
  setReminderEnabled: (b: boolean) => void
  setReminderTime: (s: string) => void
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      user: null,
      sessionLoading: true,
      topics: [],
      topicsLoading: false,
      theme: 'system',
      language: 'vi' as Language,
      dailyGoal: 20,
      reminderEnabled: false,
      reminderTime: '09:00',
      setUser: (user) => set({ user }),
      setSessionLoading: (loading) => set({ sessionLoading: loading }),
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
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setDailyGoal: (dailyGoal) => set({ dailyGoal }),
      setReminderEnabled: (reminderEnabled) => set({ reminderEnabled }),
      setReminderTime: (reminderTime) => set({ reminderTime }),
    }),
    {
      name: 'flashlearn-mobile-settings',
      partialize: (s) => ({ theme: s.theme, language: s.language, dailyGoal: (s as any).dailyGoal, reminderEnabled: (s as any).reminderEnabled, reminderTime: (s as any).reminderTime } as any),
    },
  ),
)