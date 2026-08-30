import { useCallback, useEffect, useState } from 'react'
import { View, Text, TouchableOpacity, TextInput, Alert, ActivityIndicator, Modal, ScrollView } from 'react-native'
import { router } from 'expo-router'
import { useAppStore } from '@/store'
import { topicsApi } from '@/api/topics'
import { flashcardsApi } from '@/api/flashcards'
import type { Topic, User } from '@flashlearn/shared-types'

export default function Topics() {
  const user = useAppStore((s: { user: User | null }) => s.user)
  const [topics, setTopics] = useState<Topic[]>([])
  const [cardCounts, setCardCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null)
  const [formName, setFormName] = useState('')

  const loadTopics = useCallback(async () => {
    if (!user) return
    try {
      setLoading(true)
      const data = await topicsApi.getAll(user.id)
      setTopics(data)
      const counts = await flashcardsApi.getCountsByTopics(data.map((t) => t.id))
      setCardCounts(counts)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load topics')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (user) loadTopics()
  }, [user, loadTopics])

  const handleCreate = async () => {
    if (!user || !formName.trim()) return
    try {
      await topicsApi.create(user.id, formName.trim())
      setFormName('')
      setShowCreateModal(false)
      await loadTopics()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create topic')
    }
  }

  const handleUpdate = async () => {
    if (!editingTopic || !formName.trim()) return
    try {
      await topicsApi.update(editingTopic.id, formName.trim())
      setEditingTopic(null)
      setFormName('')
      await loadTopics()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update topic')
    }
  }

  const handleDelete = (topic: Topic) => {
    Alert.alert('Delete Topic', `Delete "${topic.name}"? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await topicsApi.delete(topic.id)
            await loadTopics()
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to delete topic')
          }
        },
      },
    ])
  }

  const openEdit = (topic: Topic) => {
    setEditingTopic(topic)
    setFormName(topic.name)
  }

  const openCreate = () => {
    setFormName('')
    setShowCreateModal(true)
  }

  if (!user) return null

  return (
    <View className="flex-1 bg-white dark:bg-gray-900">
      <View className="p-4 flex-row justify-between items-center border-b border-gray-200 dark:border-gray-700">
        <Text className="text-2xl font-bold text-gray-900 dark:text-white">Topics</Text>
        <TouchableOpacity onPress={openCreate} className="px-4 py-2 bg-blue-600 rounded-lg">
          <Text className="text-white font-medium">Add</Text>
        </TouchableOpacity>
      </View>

      {error && (
        <View className="m-4 p-3 bg-red-100 dark:bg-red-900/30 border border-red-300 dark:border-red-700 rounded-lg">
          <Text className="text-red-700 dark:text-red-300">{error}</Text>
        </View>
      )}

      {loading ? (
        <View className="flex-1 justify-center items-center">
          <ActivityIndicator size="large" color="#2563EB" />
        </View>
      ) : topics.length === 0 ? (
        <View className="flex-1 justify-center items-center">
          <Text className="text-gray-500 dark:text-gray-400 text-center px-4">
            No topics yet. Tap "Add" to create your first topic!
          </Text>
        </View>
      ) : (
        <ScrollView className="flex-1 p-4">
          {topics.map((topic) => {
            const count = cardCounts[topic.id] ?? 0
            return (
              <TouchableOpacity
                key={topic.id}
                onPress={() => router.push(`/topics/${topic.id}`)}
                className="p-4 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 mb-3"
              >
                <View className="flex-row justify-between items-start">
                  <View className="flex-1 min-w-0">
                    <Text className="text-lg font-medium text-gray-900 dark:text-white">
                      {topic.name}
                    </Text>
                    <Text className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                      {count} {count === 1 ? 'card' : 'cards'}
                    </Text>
                  </View>
                  <View className="flex-row gap-1 ml-2">
                    {count > 0 && (
                      <TouchableOpacity
                        onPress={(e) => {
                          e.stopPropagation()
                          router.push(`/study/${topic.id}`)
                        }}
                        className="px-3 py-1"
                      >
                        <Text className="text-sm text-green-600 dark:text-green-400">Study</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      onPress={(e) => {
                        e.stopPropagation()
                        openEdit(topic)
                      }}
                      className="px-3 py-1"
                    >
                      <Text className="text-sm text-blue-600 dark:text-blue-400">Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={(e) => {
                        e.stopPropagation()
                        handleDelete(topic)
                      }}
                      className="px-3 py-1"
                    >
                      <Text className="text-sm text-red-600 dark:text-red-400">Delete</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </TouchableOpacity>
            )
          })}
        </ScrollView>
      )}

      <Modal visible={showCreateModal} transparent animationType="fade" onRequestClose={() => setShowCreateModal(false)}>
        <View className="flex-1 bg-black/50 justify-center items-center p-4">
          <View className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full">
            <Text className="text-xl font-bold mb-4 text-gray-900 dark:text-white">Create Topic</Text>
            <TextInput
              value={formName}
              onChangeText={setFormName}
              placeholder="Topic name"
              placeholderTextColor="#9CA3AF"
              className="border border-gray-300 dark:border-gray-600 rounded-lg p-3 bg-white dark:bg-gray-700 text-gray-900 dark:text-white mb-4"
              autoFocus
            />
            <View className="flex-row justify-end gap-2">
              <TouchableOpacity onPress={() => setShowCreateModal(false)} className="px-4 py-2">
                <Text className="text-gray-600 dark:text-gray-300">Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleCreate} className="px-4 py-2 bg-blue-600 rounded-lg">
                <Text className="text-white font-medium">Create</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={!!editingTopic} transparent animationType="fade" onRequestClose={() => setEditingTopic(null)}>
        <View className="flex-1 bg-black/50 justify-center items-center p-4">
          <View className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full">
            <Text className="text-xl font-bold mb-4 text-gray-900 dark:text-white">Edit Topic</Text>
            <TextInput
              value={formName}
              onChangeText={setFormName}
              placeholderTextColor="#9CA3AF"
              className="border border-gray-300 dark:border-gray-600 rounded-lg p-3 bg-white dark:bg-gray-700 text-gray-900 dark:text-white mb-4"
              autoFocus
            />
            <View className="flex-row justify-end gap-2">
              <TouchableOpacity onPress={() => setEditingTopic(null)} className="px-4 py-2">
                <Text className="text-gray-600 dark:text-gray-300">Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleUpdate} className="px-4 py-2 bg-blue-600 rounded-lg">
                <Text className="text-white font-medium">Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  )
}
