import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAppStore } from '../store'
import { flashcardsApi } from '../api/flashcards'
import { topicsApi } from '../api/topics'
import type { Flashcard, ReviewRating } from '@flashlearn/shared-types'

const RATINGS: { label: string; value: ReviewRating; className: string }[] = [
  { label: 'Again', value: 'again', className: 'bg-red-500 hover:bg-red-600 text-white' },
  { label: 'Hard', value: 'hard', className: 'bg-orange-500 hover:bg-orange-600 text-white' },
  { label: 'Good', value: 'good', className: 'bg-green-500 hover:bg-green-600 text-white' },
  { label: 'Easy', value: 'easy', className: 'bg-blue-500 hover:bg-blue-600 text-white' },
]

type FlipState = 'idle' | 'squishing' | 'expanding'

export default function Study() {
  const { topicId } = useParams<{ topicId: string }>()
  const navigate = useNavigate()
  const user = useAppStore((s) => s.user)

  const [topicName, setTopicName] = useState('')
  const [cards, setCards] = useState<Flashcard[]>([])
  const [index, setIndex] = useState(0)
  const [showingBack, setShowingBack] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [flipState, setFlipState] = useState<FlipState>('idle')
  const [done, setDone] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!user || !topicId) return
    try {
      setLoading(true)
      setError(null)
      const [topic, data] = await Promise.all([
        topicsApi.getById(topicId),
        flashcardsApi.getByTopic(topicId),
      ])
      setTopicName(topic?.name ?? '')
      setCards(data)
      setIndex(0)
      setShowingBack(false)
      setRevealed(false)
      setFlipState('idle')
      setDone(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [user, topicId])

  useEffect(() => { load() }, [load])

  const handleFlip = () => {
    if (flipState !== 'idle') return
    setFlipState('squishing')
  }

  const handleTransitionEnd = () => {
    if (flipState === 'squishing') {
      const toBack = !showingBack
      setShowingBack(toBack)
      if (toBack && !revealed) setRevealed(true)
      setFlipState('expanding')
    } else if (flipState === 'expanding') {
      setFlipState('idle')
    }
  }

  const handleRate = async (rating: ReviewRating) => {
    if (flipState !== 'idle') return
    const card = cards[index]
    try { await flashcardsApi.review(card, rating) } catch { /* non-fatal */ }
    const next = index + 1
    if (next >= cards.length) {
      setDone(true)
    } else {
      setIndex(next)
      setShowingBack(false)
      setRevealed(false)
      setFlipState('idle')
    }
  }

  const handleStudyAgain = () => {
    setIndex(0)
    setShowingBack(false)
    setRevealed(false)
    setFlipState('idle')
    setDone(false)
  }

  if (!user) return null
  if (loading) return <div className="flex items-center justify-center p-8">Loading...</div>

  if (error) {
    return (
      <div className="p-8 max-w-xl mx-auto">
        <p className="text-red-600 mb-4">{error}</p>
        <button onClick={() => navigate(-1)} className="text-blue-600 hover:underline">
          ← Go back
        </button>
      </div>
    )
  }

  if (cards.length === 0) {
    return (
      <div className="p-8 max-w-xl mx-auto text-center">
        <p className="text-gray-500 dark:text-gray-400 mb-4">No cards in this topic yet.</p>
        <button
          onClick={() => navigate(`/topics/${topicId}`)}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          Go to Topic
        </button>
      </div>
    )
  }

  if (done) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-8 text-center">
        <h2 className="text-3xl font-bold mb-2">Session Complete!</h2>
        <p className="text-gray-500 dark:text-gray-400 mb-8">
          {cards.length} {cards.length === 1 ? 'card' : 'cards'} reviewed
        </p>
        <div className="flex gap-3">
          <button
            onClick={handleStudyAgain}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Study Again
          </button>
          <button
            onClick={() => navigate(`/topics/${topicId}`)}
            className="px-6 py-3 bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
          >
            Back to Topic
          </button>
        </div>
      </div>
    )
  }

  const card = cards[index]

  const cardClass = showingBack
    ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800'
    : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700'

  return (
    <div className="p-6 max-w-2xl mx-auto">
      {/* Header */}
      <div className="flex justify-between items-center mb-4">
        <button
          onClick={() => navigate(`/topics/${topicId}`)}
          className="text-sm text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
        >
          ← {topicName}
        </button>
        <span className="text-sm text-gray-500 dark:text-gray-400">
          {index + 1} / {cards.length}
        </span>
      </div>

      {/* Progress bar */}
      <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full mb-8">
        <div
          className="h-full bg-blue-500 rounded-full transition-all duration-300"
          style={{ width: `${((index + 1) / cards.length) * 100}%` }}
        />
      </div>

      {/* Flip card */}
      <div
        onClick={handleFlip}
        onTransitionEnd={handleTransitionEnd}
        className={`mb-6 cursor-pointer select-none h-64 rounded-xl border-2 flex flex-col items-center justify-center p-8 relative ${cardClass}`}
        style={{
          transform: `scaleX(${flipState === 'squishing' ? 0 : 1})`,
          transition: `transform ${flipState === 'squishing' ? '0.15s ease-in' : '0.15s ease-out'}`,
        }}
      >
        {showingBack ? (
          <>
            <p className="absolute top-4 text-xs font-semibold uppercase tracking-widest text-blue-500 dark:text-blue-400">
              Answer
            </p>
            <p className="text-lg text-gray-800 dark:text-gray-100 text-center whitespace-pre-wrap">
              {card.answer}
            </p>
            <p className="absolute bottom-4 text-xs text-gray-400 dark:text-gray-500">
              tap to flip ↻
            </p>
          </>
        ) : (
          <>
            <p className="text-xl font-semibold text-gray-900 dark:text-white text-center whitespace-pre-wrap">
              {card.question}
            </p>
            <p className="absolute bottom-4 text-xs text-gray-400 dark:text-gray-500">
              {revealed ? 'tap to flip ↻' : 'tap to reveal answer ↻'}
            </p>
          </>
        )}
      </div>

      {/* Rating buttons */}
      {revealed && (
        <div className="grid grid-cols-4 gap-3">
          {RATINGS.map(({ label, value, className }) => (
            <button
              key={value}
              onClick={() => handleRate(value)}
              className={`py-3 rounded-lg font-medium transition-colors ${className}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
