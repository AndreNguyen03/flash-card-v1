import { create } from 'zustand'
import type { User, Topic } from '@flashlearn/shared-types'

type Theme = 'light' | 'dark' | 'system'
interface AppState {
  user: User | null
  sessionLoading: boolean
  topics: Topic[]
  topicsLoading: boolean
  theme: Theme
  setUser: (user: User | null) => void
  setSessionLoading: (loading: boolean) => void
  setTopics: (topics: Topic[]) => void
  setTopicsLoading: (loading: boolean) => void
  addTopic: (topic: Topic) => void
  updateTopic: (topic: Topic) => void
  removeTopic: (id: string) => void
  clearTopics: () => void
  setTheme: (t: Theme) => void
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  sessionLoading: true,
  topics: [],
  topicsLoading: false,
  theme: 'system',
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
}))