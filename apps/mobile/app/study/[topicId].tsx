import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  useColorScheme,
} from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useAppStore } from '@/store'
import { flashcardsApi } from '@/api/flashcards'
import { topicsApi } from '@/api/topics'
import type { Flashcard, ReviewRating, User } from '@flashlearn/shared-types'

const RATINGS: { label: string; value: ReviewRating; color: string }[] = [
  { label: 'Again', value: 'again', color: '#EF4444' },
  { label: 'Hard', value: 'hard', color: '#F97316' },
  { label: 'Good', value: 'good', color: '#22C55E' },
  { label: 'Easy', value: 'easy', color: '#3B82F6' },
]

export default function Study() {
  const { topicId } = useLocalSearchParams<{ topicId: string }>()
  const user = useAppStore((s: { user: User | null }) => s.user)
  const isDark = useColorScheme() === 'dark'

  const [topicName, setTopicName] = useState('')
  const [cards, setCards] = useState<Flashcard[]>([])
  const [index, setIndex] = useState(0)
  const [showingBack, setShowingBack] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [done, setDone] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // scaleX: 1 = full width, 0 = collapsed (invisible midpoint of flip)
  const flipAnim = useRef(new Animated.Value(1)).current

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
      setDone(false)
      flipAnim.setValue(1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [user, topicId])

  useEffect(() => { load() }, [load])

  const handleFlip = () => {
    const toBack = !showingBack

    // Squish to 0, swap content while invisible, expand back to 1
    Animated.timing(flipAnim, {
      toValue: 0,
      duration: 180,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (!finished) return
      setShowingBack(toBack)
      if (toBack && !revealed) setRevealed(true)
      Animated.timing(flipAnim, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start()
    })
  }

  const handleRate = async (rating: ReviewRating) => {
    const card = cards[index]
    try { await flashcardsApi.review(card, rating) } catch { /* non-fatal */ }
    const next = index + 1
    if (next >= cards.length) {
      setDone(true)
    } else {
      setIndex(next)
      flipAnim.setValue(1)
      setShowingBack(false)
      setRevealed(false)
    }
  }

  const handleStudyAgain = () => {
    flipAnim.setValue(1)
    setIndex(0)
    setShowingBack(false)
    setRevealed(false)
    setDone(false)
  }

  if (!user) return null

  const bg = isDark ? '#111827' : '#ffffff'
  const textPrimary = isDark ? '#F9FAFB' : '#111827'
  const textSecondary = isDark ? '#D1D5DB' : '#374151'
  const textMuted = isDark ? '#6B7280' : '#9CA3AF'
  const progressTrack = isDark ? '#374151' : '#E5E7EB'

  const cardFrontBg = isDark ? '#1F2937' : '#ffffff'
  const cardFrontBorder = isDark ? '#374151' : '#E5E7EB'
  const cardBackBg = isDark ? '#1e3a5f' : '#EFF6FF'
  const cardBackBorder = isDark ? '#1D4ED8' : '#BFDBFE'
  const answerLabelColor = isDark ? '#60A5FA' : '#2563EB'

  if (loading) {
    return (
      <View style={[s.center, { backgroundColor: bg }]}>
        <ActivityIndicator size="large" color="#2563EB" />
      </View>
    )
  }

  if (error) {
    return (
      <View style={[s.center, { backgroundColor: bg, padding: 32 }]}>
        <Text style={{ color: '#EF4444', marginBottom: 16, textAlign: 'center' }}>{error}</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={{ color: '#2563EB' }}>← Go back</Text>
        </TouchableOpacity>
      </View>
    )
  }

  if (cards.length === 0) {
    return (
      <View style={[s.center, { backgroundColor: bg, padding: 32 }]}>
        <Text style={{ color: textMuted, textAlign: 'center', marginBottom: 16 }}>
          No cards in this topic yet.
        </Text>
        <TouchableOpacity
          onPress={() => router.back()}
          style={s.btnPrimary}
        >
          <Text style={s.btnPrimaryText}>Go back</Text>
        </TouchableOpacity>
      </View>
    )
  }

  if (done) {
    return (
      <View style={[s.center, { backgroundColor: bg, padding: 32 }]}>
        <Text style={{ fontSize: 28, fontWeight: '700', color: textPrimary, marginBottom: 8 }}>
          Session Complete!
        </Text>
        <Text style={{ color: textMuted, marginBottom: 40 }}>
          {cards.length} {cards.length === 1 ? 'card' : 'cards'} reviewed
        </Text>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TouchableOpacity onPress={handleStudyAgain} style={s.btnPrimary}>
            <Text style={s.btnPrimaryText}>Study Again</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.back()}
            style={[s.btnSecondary, { backgroundColor: isDark ? '#374151' : '#E5E7EB' }]}
          >
            <Text style={[s.btnSecondaryText, { color: textSecondary }]}>Back to Topic</Text>
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  const card = cards[index]
  const progress = ((index + 1) / cards.length) * 100

  return (
    <View style={[s.screen, { backgroundColor: bg }]}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={{ color: textMuted, fontSize: 14 }}>← {topicName}</Text>
        </TouchableOpacity>
        <Text style={{ color: textMuted, fontSize: 14 }}>
          {index + 1} / {cards.length}
        </Text>
      </View>

      {/* Progress bar */}
      <View style={[s.progressTrack, { backgroundColor: progressTrack }]}>
        <View style={[s.progressFill, { width: `${progress}%` as unknown as number }]} />
      </View>

      <View style={s.body}>
        {/* Flip card — single view, content swaps at scaleX=0 */}
        <TouchableOpacity onPress={handleFlip} activeOpacity={1} style={s.cardWrapper}>
          <Animated.View
            style={[
              s.card,
              {
                backgroundColor: showingBack ? cardBackBg : cardFrontBg,
                borderColor: showingBack ? cardBackBorder : cardFrontBorder,
                transform: [{ scaleX: flipAnim }],
              },
            ]}
          >
            {showingBack ? (
              <>
                <Text style={[s.answerLabel, { color: answerLabelColor }]}>ANSWER</Text>
                <Text style={[s.mainText, { color: textSecondary }]}>{card.answer}</Text>
                <Text style={[s.hintText, { color: textMuted }]}>tap to flip ↻</Text>
              </>
            ) : (
              <>
                <Text style={[s.mainText, { color: textPrimary }]}>{card.question}</Text>
                <Text style={[s.hintText, { color: textMuted }]}>
                  {revealed ? 'tap to flip ↻' : 'tap to reveal answer ↻'}
                </Text>
              </>
            )}
          </Animated.View>
        </TouchableOpacity>

        {/* Rating buttons */}
        {revealed && (
          <View style={s.ratingRow}>
            {RATINGS.map(({ label, value, color }) => (
              <TouchableOpacity
                key={value}
                onPress={() => handleRate(value)}
                style={[s.ratingBtn, { backgroundColor: color }]}
              >
                <Text style={s.ratingLabel}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  progressTrack: { height: 4 },
  progressFill: { height: 4, backgroundColor: '#3B82F6' },
  body: { flex: 1, padding: 20, justifyContent: 'space-between' },
  cardWrapper: { flex: 1, marginBottom: 20 },
  card: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 2,
    padding: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  answerLabel: {
    position: 'absolute',
    top: 16,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2,
  },
  mainText: {
    fontSize: 20,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 30,
  },
  hintText: {
    position: 'absolute',
    bottom: 16,
    fontSize: 12,
  },
  ratingRow: { flexDirection: 'row', gap: 10, paddingBottom: 8 },
  ratingBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  ratingLabel: { color: '#fff', fontWeight: '700', fontSize: 13 },
  btnPrimary: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
  },
  btnPrimaryText: { color: '#fff', fontWeight: '600' },
  btnSecondary: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },
  btnSecondaryText: { fontWeight: '600' },
})
