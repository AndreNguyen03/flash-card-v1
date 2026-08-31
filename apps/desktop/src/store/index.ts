import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User, Topic } from '@flashlearn/shared-types'

interface AppState {
  user: User | null
  sessionLoading: boolean
  theme: 'light' | 'dark'
  topics: Topic[]
  topicsLoading: boolean
  overlayMode: boolean
  setUser: (user: User | null) => void
  setSessionLoading: (loading: boolean) => void
  setTheme: (theme: 'light' | 'dark') => void
  setTopics: (topics: Topic[]) => void
  setTopicsLoading: (loading: boolean) => void
  addTopic: (topic: Topic) => void
  updateTopic: (topic: Topic) => void
  removeTopic: (id: string) => void
  clearTopics: () => void
  setOverlayMode: (mode: boolean) => void
}

const prefersDark =
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-color-scheme: dark)').matches

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      user: null,
      sessionLoading: true,
      theme: prefersDark ? 'dark' : 'light',
      topics: [],
      topicsLoading: false,
      overlayMode: false,
      setUser: (user) => set({ user }),
      setSessionLoading: (loading) => set({ sessionLoading: loading }),
      setTheme: (theme) => set({ theme }),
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
    }),
    {
      name: 'flashlearn-settings',
      partialize: (state: AppState) => ({ theme: state.theme }),
    },
  ),
)