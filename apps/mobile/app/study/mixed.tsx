import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import { useColors } from '@/lib/colors'
import { useAppStore } from '@/store'
import { topicsApi } from '@/api/topics'
import { flashcardsApi } from '@/api/flashcards'
import type { Flashcard, ReviewRating, Topic, User } from '@flashlearn/shared-types'

const RATINGS: { label: string; value: ReviewRating; color: string }[] = [
  { label: 'Again', value: 'again', color: '#EF4444' },
  { label: 'Hard', value: 'hard', color: '#F97316' },
  { label: 'Good', value: 'good', color: '#22C55E' },
  { label: 'Easy', value: 'easy', color: '#3B82F6' },
]

function shuffle<T>(arr: T[]): T[] {
  const result = [...arr]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export default function MixedReview() {
  const user = useAppStore((s: { user: User | null }) => s.user)
  const c = useColors()
  const insets = useSafeAreaInsets()
  const isDark = c.bg === '#0F1115'

  const [topics, setTopics] = useState<Topic[]>([])
  const [cardCounts, setCardCounts] = useState<Record<string, number>>({})
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [loadingTopics, setLoadingTopics] = useState(true)

  const [cards, setCards] = useState<Flashcard[]>([])
  const [phase, setPhase] = useState<'select' | 'study'>('select')
  const [index, setIndex] = useState(0)
  const [showingBack, setShowingBack] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [done, setDone] = useState(false)
  const [startingStudy, setStartingStudy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const flipAnim = useRef(new Animated.Value(1)).current

  const loadTopics = useCallback(async () => {
    if (!user) return
    try {
      setLoadingTopics(true)
      const data = await topicsApi.getAll(user.id)
      setTopics(data)
      const counts = await flashcardsApi.getCountsByTopics(data.map((t) => t.id))
      setCardCounts(counts)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load topics')
    } finally {
      setLoadingTopics(false)
    }
  }, [user])

  useEffect(() => { loadTopics() }, [loadTopics])

  const toggleTopic = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAll = () => {
    const withCards = topics.filter((t) => (cardCounts[t.id] ?? 0) > 0).map((t) => t.id)
    if (selected.size === withCards.length) setSelected(new Set())
    else setSelected(new Set(withCards))
  }

  const handleStart = async () => {
    if (selected.size === 0) return
    try {
      setStartingStudy(true)
      setError(null)
      const data = await flashcardsApi.getByTopics([...selected])
      setCards(shuffle(data))
      setIndex(0)
      setShowingBack(false)
      setRevealed(false)
      setDone(false)
      flipAnim.setValue(1)
      setPhase('study')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load cards')
    } finally {
      setStartingStudy(false)
    }
  }

  const handleFlip = () => {
    const toBack = !showingBack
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
  const rowBg = isDark ? '#1F2937' : '#ffffff'
  const rowBorder = isDark ? '#374151' : '#E5E7EB'

  // ── Selection phase ──────────────────────────────────────────────────────
  if (phase === 'select') {
    const withCards = topics.filter((t) => (cardCounts[t.id] ?? 0) > 0)
    const allSelected = withCards.length > 0 && selected.size === withCards.length
    const totalSelected = [...selected].reduce((sum, id) => sum + (cardCounts[id] ?? 0), 0)

    return (
      <SafeAreaView style={[s.screen, { backgroundColor: c.bg }]} edges={['top', 'bottom']}>
        <View style={[s.selectHeader, { borderBottomColor: c.border, paddingTop: 12 + insets.top }]}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="chevron-back" size={20} color={c.t1} />
          </TouchableOpacity>
          {!loadingTopics && withCards.length > 0 && (
            <TouchableOpacity onPress={toggleAll} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: c.elevated, borderWidth: 1, borderColor: c.border }}>
              <Text style={{ color: c.accent, fontSize: 13, fontWeight: '600' }}>
                {allSelected ? 'Deselect all' : 'Select all'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={{ paddingHorizontal: 20, marginBottom: 4 }}>
          <Text style={{ fontSize: 24, fontWeight: '700', color: textPrimary, marginBottom: 4 }}>
            Mixed Review
          </Text>
          <Text style={{ fontSize: 13, color: textMuted }}>
            Choose topics to include in your session.
          </Text>
        </View>

        {error && (
          <View style={{ margin: 20, padding: 12, backgroundColor: '#FEE2E2', borderRadius: 8 }}>
            <Text style={{ color: '#DC2626' }}>{error}</Text>
          </View>
        )}

        {loadingTopics ? (
          <View style={s.center}>
            <ActivityIndicator size="large" color="#2563EB" />
          </View>
        ) : (
          <>
            <ScrollView style={{ flex: 1, padding: 16 }}>
              {topics.map((topic) => {
                const count = cardCounts[topic.id] ?? 0
                const isSelected = selected.has(topic.id)
                const disabled = count === 0

                return (
                  <TouchableOpacity
                    key={topic.id}
                    onPress={() => !disabled && toggleTopic(topic.id)}
                    disabled={disabled}
                    style={[
                      s.topicRow,
                      {
                        backgroundColor: isSelected
                          ? isDark ? '#172554' : '#EFF6FF'
                          : rowBg,
                        borderColor: isSelected
                          ? '#3B82F6'
                          : rowBorder,
                        opacity: disabled ? 0.4 : 1,
                      },
                    ]}
                  >
                    <View style={[
                      s.checkbox,
                      { borderColor: isSelected ? '#2563EB' : isDark ? '#6B7280' : '#D1D5DB',
                        backgroundColor: isSelected ? '#2563EB' : 'transparent' },
                    ]}>
                      {isSelected && <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>✓</Text>}
                    </View>
                    <Text style={[s.topicName, { color: textPrimary }]}>{topic.name}</Text>
                    <Text style={{ fontSize: 13, color: textMuted }}>
                      {count} {count === 1 ? 'card' : 'cards'}
                    </Text>
                  </TouchableOpacity>
                )
              })}
            </ScrollView>

            <View style={{ padding: 16, paddingBottom: 16 + insets.bottom }}>
              <TouchableOpacity
                onPress={handleStart}
                disabled={selected.size === 0 || startingStudy}
                style={[s.startBtn, { opacity: selected.size === 0 || startingStudy ? 0.5 : 1 }]}
              >
                <Text style={s.startBtnText}>
                  {startingStudy
                    ? 'Loading…'
                    : selected.size === 0
                      ? 'Select at least one topic'
                      : `Start Review — ${totalSelected} ${totalSelected === 1 ? 'card' : 'cards'}`}
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </SafeAreaView>
    )
  }

  // ── Study phase ───────────────────────────────────────────────────────────
  if (done) {
    return (
      <SafeAreaView style={[s.center, { backgroundColor: c.bg, padding: 32 }]} edges={['top', 'bottom']}>
        <Text style={{ fontSize: 28, fontWeight: '700', color: c.t1, marginBottom: 8 }}>
          Session Complete!
        </Text>
        <Text style={{ color: c.t3, marginBottom: 40 }}>
          {cards.length} {cards.length === 1 ? 'card' : 'cards'} reviewed
        </Text>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TouchableOpacity onPress={() => setPhase('select')} style={[s.btnPrimary, { backgroundColor: c.accent }]}>
            <Text style={s.btnPrimaryText}>New Session</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.back()}
            style={[s.btnSecondary, { backgroundColor: c.elevated, borderWidth: 1, borderColor: c.border }]}
          >
            <Text style={[s.btnSecondaryText, { color: c.t2 }]}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  const card = cards[index]
  const progress = ((index + 1) / cards.length) * 100

  return (
    <SafeAreaView style={[s.screen, { backgroundColor: c.bg }]} edges={['top', 'bottom']}>
      <View style={[s.header, { borderBottomColor: c.border, paddingTop: 12 + insets.top }]}>
        <TouchableOpacity
          onPress={() => setPhase('select')}
          style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="chevron-back" size={20} color={c.t1} />
        </TouchableOpacity>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="layers" size={14} color={c.t3} />
          <Text style={{ color: c.t3, fontSize: 13 }}>{index + 1} / {cards.length}</Text>
        </View>
      </View>

      <View style={[s.progressTrack, { backgroundColor: c.border }]}>
        <View style={[s.progressFill, { width: `${progress}%` as unknown as number, backgroundColor: c.accent }]} />
      </View>

      <View style={[s.body, { paddingBottom: 20 + insets.bottom }]}>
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
                <Text style={[s.answerLabel, { color: isDark ? '#60A5FA' : '#2563EB' }]}>ANSWER</Text>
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

        {revealed && (
          <View style={[s.ratingRow, { paddingBottom: 8 + insets.bottom }]}>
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
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  selectHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 2,
    marginBottom: 8,
    gap: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topicName: { flex: 1, fontSize: 15, fontWeight: '500' },
  startBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  startBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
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
  answerLabel: { position: 'absolute', top: 16, fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  mainText: { fontSize: 20, fontWeight: '600', textAlign: 'center', lineHeight: 30 },
  hintText: { position: 'absolute', bottom: 16, fontSize: 12 },
  ratingRow: { flexDirection: 'row', gap: 10, paddingBottom: 8 },
  ratingBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  ratingLabel: { color: '#fff', fontWeight: '700', fontSize: 13 },
  btnPrimary: { backgroundColor: '#2563EB', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },
  btnPrimaryText: { color: '#fff', fontWeight: '600' },
  btnSecondary: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },
  btnSecondaryText: { fontWeight: '600' },
})
