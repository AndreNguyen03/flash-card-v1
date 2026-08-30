import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAppStore } from '../store'
import { topicsApi } from '../api/topics'
import { flashcardsApi } from '../api/flashcards'
import type { Topic } from '@flashlearn/shared-types'

export default function Topics() {
  const user = useAppStore((s) => s.user)
  const [topics, setTopics] = useState<Topic[]>([])
  const [cardCounts, setCardCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null)
  const [deletingTopic, setDeletingTopic] = useState<Topic | null>(null)
  const [formName, setFormName] = useState('')

  const loadTopics = useCallback(async () => {
    if (!user) return
    try {
      setLoading(true)
      setError(null)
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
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

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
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

  const handleDelete = async () => {
    if (!deletingTopic) return
    try {
      await topicsApi.delete(deletingTopic.id)
      setDeletingTopic(null)
      await loadTopics()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete topic')
      setDeletingTopic(null)
    }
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
    <div className="p-6 max-w-3xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Topics</h1>
        <button
          onClick={openCreate}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          Create Topic
        </button>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-100 text-red-700 rounded-lg" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-center py-8">Loading...</div>
      ) : topics.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          No topics yet. Create your first topic!
        </div>
      ) : (
        <ul className="space-y-3">
          {topics.map((topic) => {
            const count = cardCounts[topic.id] ?? 0
            return (
              <li
                key={topic.id}
                className="flex items-center justify-between p-4 bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700"
              >
                <Link
                  to={`/topics/${topic.id}`}
                  className="flex-1 min-w-0 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  <h3 className="text-lg font-medium">{topic.name}</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                    {count} {count === 1 ? 'card' : 'cards'}
                  </p>
                </Link>
                <div className="flex items-center gap-1 ml-4 shrink-0">
                  {count > 0 && (
                    <Link
                      to={`/study/${topic.id}`}
                      className="px-3 py-1 text-sm text-green-600 dark:text-green-400 hover:text-green-700 dark:hover:text-green-300"
                    >
                      Study
                    </Link>
                  )}
                  <button
                    onClick={() => openEdit(topic)}
                    className="px-3 py-1 text-sm text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => setDeletingTopic(topic)}
                    className="px-3 py-1 text-sm text-red-600 hover:text-red-700 dark:hover:text-red-400"
                  >
                    Delete
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {/* Create modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">Create Topic</h2>
            <form onSubmit={handleCreate}>
              <input
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Topic name"
                className="w-full p-3 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white mb-4"
                autoFocus
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-gray-600 dark:text-gray-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit modal */}
      {editingTopic && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">Edit Topic</h2>
            <form onSubmit={handleUpdate}>
              <input
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="w-full p-3 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white mb-4"
                autoFocus
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTopic(null)}
                  className="px-4 py-2 text-gray-600 dark:text-gray-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deletingTopic && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-sm">
            <h2 className="text-xl font-bold mb-2">Delete Topic</h2>
            <p className="text-gray-600 dark:text-gray-300 mb-6">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-gray-900 dark:text-white">
                "{deletingTopic.name}"
              </span>
              ? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeletingTopic(null)}
                className="px-4 py-2 text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
