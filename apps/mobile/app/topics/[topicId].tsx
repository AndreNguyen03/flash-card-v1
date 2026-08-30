import { useCallback, useEffect, useState } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
  ScrollView,
} from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useAppStore } from '@/store'
import { topicsApi } from '@/api/topics'
import { flashcardsApi } from '@/api/flashcards'
import type { Flashcard, User } from '@flashlearn/shared-types'

export default function TopicDetail() {
  const { topicId } = useLocalSearchParams<{ topicId: string }>()
  const user = useAppStore((s: { user: User | null }) => s.user)

  const [topicName, setTopicName] = useState('')
  const [flashcards, setFlashcards] = useState<Flashcard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [showCreateModal, setShowCreateModal] = useState(false)
  const [editingCard, setEditingCard] = useState<Flashcard | null>(null)
  const [formQuestion, setFormQuestion] = useState('')
  const [formAnswer, setFormAnswer] = useState('')

  const loadData = useCallback(async () => {
    if (!user || !topicId) return
    try {
      setLoading(true)
      setError(null)
      const [topic, cards] = await Promise.all([
        topicsApi.getById(topicId),
        flashcardsApi.getByTopic(topicId),
      ])
      setTopicName(topic?.name ?? '')
      setFlashcards(cards)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [user, topicId])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleCreate = async () => {
    if (!user || !topicId || !formQuestion.trim() || !formAnswer.trim()) return
    try {
      await flashcardsApi.create(user.id, topicId, formQuestion.trim(), formAnswer.trim())
      setFormQuestion('')
      setFormAnswer('')
      setShowCreateModal(false)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create flashcard')
    }
  }

  const handleUpdate = async () => {
    if (!editingCard || !formQuestion.trim() || !formAnswer.trim()) return
    try {
      await flashcardsApi.update(editingCard.id, formQuestion.trim(), formAnswer.trim())
      setEditingCard(null)
      setFormQuestion('')
      setFormAnswer('')
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update flashcard')
    }
  }

  const handleDelete = (id: string) => {
    Alert.alert('Delete Flashcard', 'Delete this card? This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await flashcardsApi.delete(id)
            await loadData()
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to delete flashcard')
          }
        },
      },
    ])
  }

  const openEdit = (card: Flashcard) => {
    setEditingCard(card)
    setFormQuestion(card.question)
    setFormAnswer(card.answer)
  }

  const openCreate = () => {
    setFormQuestion('')
    setFormAnswer('')
    setShowCreateModal(true)
  }

  if (!user) return null

  return (
    <View className="flex-1 bg-white dark:bg-gray-900">
      {/* Header */}
      <View className="p-4 border-b border-gray-200 dark:border-gray-700">
        <TouchableOpacity onPress={() => router.back()} className="mb-2">
          <Text className="text-sm text-gray-500 dark:text-gray-400">← Topics</Text>
        </TouchableOpacity>
        <View className="flex-row justify-between items-center">
          <View>
            <Text className="text-2xl font-bold text-gray-900 dark:text-white">
              {topicName || '…'}
            </Text>
            {!loading && (
              <Text className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                {flashcards.length} {flashcards.length === 1 ? 'card' : 'cards'}
              </Text>
            )}
          </View>
          <View className="flex-row gap-2">
            {flashcards.length > 0 && (
              <TouchableOpacity
                onPress={() => router.push(`/study/${topicId}`)}
                className="px-4 py-2 bg-green-600 rounded-lg"
              >
                <Text className="text-white font-medium">Study</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={openCreate} className="px-4 py-2 bg-blue-600 rounded-lg">
              <Text className="text-white font-medium">Add Card</Text>
            </TouchableOpacity>
          </View>
        </View>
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
      ) : flashcards.length === 0 ? (
        <View className="flex-1 justify-center items-center px-4">
          <Text className="text-gray-500 dark:text-gray-400 text-center">
            No flashcards yet. Tap "Add Card" to create your first card!
          </Text>
        </View>
      ) : (
        <ScrollView className="flex-1 p-4">
          {flashcards.map((card) => (
            <View
              key={card.id}
              className="p-4 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 mb-3"
            >
              <Text className="font-medium text-gray-900 dark:text-white mb-2">
                {card.question}
              </Text>
              <Text className="text-sm text-gray-500 dark:text-gray-400 border-t border-gray-100 dark:border-gray-700 pt-2 mb-3">
                {card.answer}
              </Text>
              <View className="flex-row justify-end gap-2">
                <TouchableOpacity onPress={() => openEdit(card)} className="px-3 py-1">
                  <Text className="text-sm text-blue-600 dark:text-blue-400">Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDelete(card.id)} className="px-3 py-1">
                  <Text className="text-sm text-red-600 dark:text-red-400">Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      {/* Create modal */}
      <Modal
        visible={showCreateModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCreateModal(false)}
      >
        <View className="flex-1 bg-black/50 justify-center items-center p-4">
          <View className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full">
            <Text className="text-xl font-bold mb-4 text-gray-900 dark:text-white">
              Add Flashcard
            </Text>
            <Text className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Question
            </Text>
            <TextInput
              value={formQuestion}
              onChangeText={setFormQuestion}
              placeholder="Enter question"
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={3}
              className="border border-gray-300 dark:border-gray-600 rounded-lg p-3 bg-white dark:bg-gray-700 text-gray-900 dark:text-white mb-4"
              style={{ textAlignVertical: 'top', minHeight: 80 }}
              autoFocus
            />
            <Text className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Answer
            </Text>
            <TextInput
              value={formAnswer}
              onChangeText={setFormAnswer}
              placeholder="Enter answer"
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={3}
              className="border border-gray-300 dark:border-gray-600 rounded-lg p-3 bg-white dark:bg-gray-700 text-gray-900 dark:text-white mb-4"
              style={{ textAlignVertical: 'top', minHeight: 80 }}
            />
            <View className="flex-row justify-end gap-2">
              <TouchableOpacity onPress={() => setShowCreateModal(false)} className="px-4 py-2">
                <Text className="text-gray-600 dark:text-gray-300">Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCreate}
                disabled={!formQuestion.trim() || !formAnswer.trim()}
                className="px-4 py-2 bg-blue-600 rounded-lg"
                style={{ opacity: !formQuestion.trim() || !formAnswer.trim() ? 0.5 : 1 }}
              >
                <Text className="text-white font-medium">Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit modal */}
      <Modal
        visible={!!editingCard}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingCard(null)}
      >
        <View className="flex-1 bg-black/50 justify-center items-center p-4">
          <View className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full">
            <Text className="text-xl font-bold mb-4 text-gray-900 dark:text-white">
              Edit Flashcard
            </Text>
            <Text className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Question
            </Text>
            <TextInput
              value={formQuestion}
              onChangeText={setFormQuestion}
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={3}
              className="border border-gray-300 dark:border-gray-600 rounded-lg p-3 bg-white dark:bg-gray-700 text-gray-900 dark:text-white mb-4"
              style={{ textAlignVertical: 'top', minHeight: 80 }}
              autoFocus
            />
            <Text className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Answer
            </Text>
            <TextInput
              value={formAnswer}
              onChangeText={setFormAnswer}
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={3}
              className="border border-gray-300 dark:border-gray-600 rounded-lg p-3 bg-white dark:bg-gray-700 text-gray-900 dark:text-white mb-4"
              style={{ textAlignVertical: 'top', minHeight: 80 }}
            />
            <View className="flex-row justify-end gap-2">
              <TouchableOpacity onPress={() => setEditingCard(null)} className="px-4 py-2">
                <Text className="text-gray-600 dark:text-gray-300">Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleUpdate}
                disabled={!formQuestion.trim() || !formAnswer.trim()}
                className="px-4 py-2 bg-blue-600 rounded-lg"
                style={{ opacity: !formQuestion.trim() || !formAnswer.trim() ? 0.5 : 1 }}
              >
                <Text className="text-white font-medium">Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  )
}
