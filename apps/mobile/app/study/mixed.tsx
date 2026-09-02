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
import { t } from '@flashlearn/shared-utils'
import type { Flashcard, ReviewRating, Topic, User } from '@flashlearn/shared-types'

function shuffle<T>(arr: T[]): T[] {
  const result = [...arr]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export default function MixedReview() {
  const lang = useAppStore((s: any) => s.language) as 'vi'|'en'
  const user = useAppStore((s: { user: User | null }) => s.user)
  const c = useColors()
  const insets = useSafeAreaInsets()

  const RATINGS: { label: string; value: ReviewRating; bg: string; text: string }[] = [
    { label: t(lang, 'study.again'), value: 'again', bg: c.elevated, text: c.t2 },
    { label: t(lang, 'study.hard'),  value: 'hard',  bg: c.elevated, text: c.t2 },
    { label: t(lang, 'study.good'),  value: 'good',  bg: c.accent, text: '#fff' },
    { label: t(lang, 'study.easy'),  value: 'easy',  bg: c.accent + '22', text: c.accent },
  ]

  const [topics, setTopics]           = useState<Topic[]>([])
  const [cardCounts, setCardCounts]   = useState<Record<string, number>>({})
  const [selected, setSelected]       = useState<Set<string>>(new Set())
  const [loadingTopics, setLoadingTopics] = useState(true)

  const [cards, setCards]             = useState<Flashcard[]>([])
  const [phase, setPhase]             = useState<'select' | 'study'>('select')
  const [index, setIndex]             = useState(0)
  const [showingBack, setShowingBack] = useState(false)
  const [revealed, setRevealed]       = useState(false)
  const [done, setDone]               = useState(false)
  const [startingStudy, setStartingStudy] = useState(false)
  const [error, setError]             = useState<string | null>(null)
  const [ratingCounts, setRatingCounts] = useState({ again: 0, hard: 0, good: 0, easy: 0 })

  const flipAnim = useRef(new Animated.Value(1)).current

  const loadTopics = useCallback(async () => {
    if (!user) return
    try {
      setLoadingTopics(true)
      const data = await topicsApi.getAll(user.id)
      setTopics(data)
      const counts = await flashcardsApi.getCountsByTopics(data.map((tt) => tt.id))
      setCardCounts(counts)
    } catch (err) {
      setError(err instanceof Error ? err.message : t(lang, 'common.failedLoad'))
    } finally {
      setLoadingTopics(false)
    }
  }, [user, lang])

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
    const withCards = topics.filter((tt) => (cardCounts[tt.id] ?? 0) > 0).map((tt) => tt.id)
    if (selected.size === withCards.length) setSelected(new Set())
    else setSelected(new Set(withCards))
  }

  const handleStart = async () => {
    if (selected.size === 0) return
    try {
      setStartingStudy(true); setError(null)
      const data = await flashcardsApi.getByTopics([...selected])
      setCards(shuffle(data))
      setIndex(0); setShowingBack(false); setRevealed(false); setDone(false)
      flipAnim.setValue(1)
      setPhase('study')
    } catch (err) {
      setError(err instanceof Error ? err.message : t(lang, 'common.failedLoad'))
    } finally {
      setStartingStudy(false)
    }
  }

  const handleFlip = () => {
    const toBack = !showingBack
    Animated.timing(flipAnim, { toValue: 0, duration: 160, easing: Easing.in(Easing.quad), useNativeDriver: true })
      .start(({ finished }) => {
        if (!finished) return
        setShowingBack(toBack); if (toBack && !revealed) setRevealed(true)
        Animated.timing(flipAnim, { toValue: 1, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }).start()
      })
  }

  const handleSkip = () => {
    if (cards.length <= 1) return
    const updated = [...cards]
    const [skipped] = updated.splice(index, 1)
    const nextIdx = index >= updated.length ? 0 : index
    updated.push(skipped)
    setCards(updated); setIndex(nextIdx); flipAnim.setValue(1); setShowingBack(false); setRevealed(false)
  }

  const handleRate = async (rating: ReviewRating) => {
    try { await flashcardsApi.review(cards[index], rating) } catch { /* non-fatal */ }
    setRatingCounts(prev => ({ ...prev, [rating]: prev[rating] + 1 }))
    const next = index + 1
    if (next >= cards.length) setDone(true)
    else { setIndex(next); flipAnim.setValue(1); setShowingBack(false); setRevealed(false) }
  }

  if (!user) return null

  // ── Selection phase ──────────────────────────────────────────────────────
  if (phase === 'select') {
    const withCards = topics.filter((tt) => (cardCounts[tt.id] ?? 0) > 0)
    const allSelected = withCards.length > 0 && selected.size === withCards.length
    const totalSelected = [...selected].reduce((sum, id) => sum + (cardCounts[id] ?? 0), 0)

    return (
      <SafeAreaView style={[s.screen, { backgroundColor: c.bg }]} edges={['top', 'bottom']}>
        <View style={[s.header, { borderBottomColor: c.border, paddingTop: 12 + insets.top, paddingBottom: 12 }]}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="chevron-back" size={20} color={c.t1} />
          </TouchableOpacity>
          {!loadingTopics && withCards.length > 0 && (
            <TouchableOpacity
              onPress={toggleAll}
              style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: c.elevated, borderWidth: 1, borderColor: c.border }}
            >
              <Text style={{ color: c.accent, fontSize: 13, fontWeight: '600' }}>
                {allSelected ? t(lang, 'common.deselectAll') : t(lang, 'common.selectAll')}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 4 }}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: c.t1, letterSpacing: -0.3 }}>{t(lang, 'study.mixedTitle')}</Text>
          <Text style={{ fontSize: 12, color: c.t3, marginTop: 2 }}>{t(lang, 'study.mixedDesc')}</Text>
        </View>

        {error && (
          <View style={{ marginHorizontal: 20, marginTop: 8, padding: 12, backgroundColor: c.errorMuted, borderRadius: 10 }}>
            <Text style={{ color: c.error, fontSize: 13 }}>{error}</Text>
          </View>
        )}

        {loadingTopics ? (
          <View style={s.center}><ActivityIndicator size="large" color={c.accent} /></View>
        ) : topics.length === 0 ? (
          <View style={[s.center, { padding: 32 }]}>
            <View style={{ width: 64, height: 64, borderRadius: 16, backgroundColor: c.accentMuted, alignItems:'center', justifyContent:'center', marginBottom: 16, borderWidth:1, borderColor:c.accent+'22' }}>
              <Ionicons name="layers-outline" size={28} color={c.accent} />
            </View>
            <Text style={{ fontSize: 17, fontWeight:'700', color: c.t1, marginBottom: 6, textAlign:'center' }}>{t(lang, 'topics.noTopics')}</Text>
            <Text style={{ fontSize: 13, color: c.t2, textAlign:'center', lineHeight: 20, marginBottom: 8 }}>{t(lang, 'topics.noTopicsDesc')}</Text>
            <Text style={{ fontSize: 12, color: c.t3, textAlign:'center', marginBottom: 24 }}>{lang==='vi'?'Tạo chủ đề đầu tiên để ôn tổng hợp.':'Create your first topic to use Mixed Review.'}</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/topics')} style={{ backgroundColor: c.accent, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, flexDirection:'row', alignItems:'center', gap:6 }}>
              <Ionicons name="add" size={16} color="#fff" /><Text style={{ color:'#fff', fontWeight:'700', fontSize:14 }}>{t(lang, 'dashboard.createFirst')}</Text>
            </TouchableOpacity>
          </View>
        ) : withCards.length === 0 ? (
          <View style={[s.center, { padding: 32 }]}>
            <View style={{ width: 64, height: 64, borderRadius: 16, backgroundColor: c.warning+'14', alignItems:'center', justifyContent:'center', marginBottom: 16, borderWidth:1, borderColor:c.warning+'22' }}>
              <Ionicons name="document-text-outline" size={28} color={c.warning} />
            </View>
            <Text style={{ fontSize: 17, fontWeight:'700', color: c.t1, marginBottom: 6 }}>{t(lang, 'topicDetail.noCards')}</Text>
            <Text style={{ fontSize: 13, color: c.t2, textAlign:'center', lineHeight: 20, marginBottom: 8 }}>{lang==='vi'?'Các chủ đề chưa có thẻ nào. Thêm thẻ để ôn tổng hợp.':'Your topics have no cards yet. Add cards to start.'}</Text>
            <Text style={{ fontSize: 12, color: c.t3, textAlign:'center', marginBottom: 24 }}>{t(lang, 'topicDetail.noCardsDesc')}</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/topics')} style={{ backgroundColor: c.accent, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12 }}>
              <Text style={{ color:'#fff', fontWeight:'700' }}>{t(lang, 'nav.topics')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 8 }}>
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
                        backgroundColor: isSelected ? c.accentMuted : c.surface,
                        borderColor: isSelected ? c.accent : c.border,
                        opacity: disabled ? 0.4 : 1,
                      },
                    ]}
                  >
                    <View style={[
                      s.checkbox,
                      { borderColor: isSelected ? c.accent : c.t3, backgroundColor: isSelected ? c.accent : 'transparent' },
                    ]}>
                      {isSelected && <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>✓</Text>}
                    </View>
                    <Text style={{ flex: 1, fontSize: 15, fontWeight: '500', color: c.t1 }}>{topic.name}</Text>
                    <Text style={{ fontSize: 13, color: c.t3 }}>{t(lang, 'topics.cardCount', { count })}</Text>
                  </TouchableOpacity>
                )
              })}
            </ScrollView>

            <View style={{ padding: 20, paddingBottom: 20 + insets.bottom }}>
              <TouchableOpacity
                onPress={handleStart}
                disabled={selected.size === 0 || startingStudy}
                style={[s.startBtn, { backgroundColor: c.accent, opacity: selected.size === 0 || startingStudy ? 0.5 : 1 }]}
              >
                <Text style={s.startBtnText}>
                  {startingStudy
                    ? t(lang, 'study.building')
                    : selected.size === 0
                      ? t(lang, 'aiImport.selectAtLeastOne')
                      : t(lang, 'study.startReview', { count: totalSelected })}
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </SafeAreaView>
    )
  }

  // ── Done state ────────────────────────────────────────────────────────────
  if (done) {
    return (
      <View style={[s.center, { backgroundColor: c.bg, padding: 32 }]}>
        <Text style={{ fontSize: 24, fontWeight: '700', color: c.t1, marginBottom: 6, letterSpacing: -0.3 }}>{t(lang, 'study.allCaughtUp')}</Text>
        <Text style={{ color: c.t2, marginBottom: 20, fontSize: 14 }}>{t(lang, 'study.cardsReviewed', { count: cards.length })}</Text>
        <View style={{ flexDirection: 'row', gap: 28, marginBottom: 32 }}>
          <View style={{ alignItems: 'center' }}><Text style={{ fontSize: 22, fontWeight: '700', color: '#34D399' }}>{ratingCounts.good + ratingCounts.easy}</Text><Text style={{ fontSize: 11, color: c.t3, marginTop: 3 }}>{t(lang, 'common.goodLabel')} + Easy</Text></View>
          <View style={{ alignItems: 'center' }}><Text style={{ fontSize: 22, fontWeight: '700', color: '#FCD34D' }}>{ratingCounts.hard}</Text><Text style={{ fontSize: 11, color: c.t3, marginTop: 3 }}>{t(lang, 'study.hard')}</Text></View>
          <View style={{ alignItems: 'center' }}><Text style={{ fontSize: 22, fontWeight: '700', color: '#F87171' }}>{ratingCounts.again}</Text><Text style={{ fontSize: 11, color: c.t3, marginTop: 3 }}>{t(lang, 'study.again')}</Text></View>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TouchableOpacity onPress={() => { setPhase('select'); setRatingCounts({ again: 0, hard: 0, good: 0, easy: 0 }) }} style={{ backgroundColor: c.accent, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12 }}>
            <Text style={{ color: '#fff', fontWeight: '600' }}>{t(lang, 'study.newSession')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.back()} style={{ backgroundColor: c.elevated, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: c.border }}>
            <Text style={{ color: c.t1, fontWeight: '600' }}>{t(lang, 'common.done')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  // ── Study phase ───────────────────────────────────────────────────────────
  const card = cards[index]
  const progress = ((index + 1) / cards.length) * 100

  return (
    <SafeAreaView style={[s.screen, { backgroundColor: c.bg }]} edges={['top', 'bottom']}>
      <View style={[s.header, { borderBottomColor: c.border, paddingTop: 12 + insets.top, paddingBottom: 12 }]}>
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
      <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 4 }}>
        <Text style={{ fontSize: 18, fontWeight: '700', color: c.t1, letterSpacing: -0.3 }}>{t(lang, 'study.mixedTitle')}</Text>
        <Text style={{ fontSize: 12, color: c.t3, marginTop: 2 }}>{t(lang, 'topics.cardCount', { count: cards.length })} · shuffled</Text>
      </View>
      <View style={[s.track, { backgroundColor: c.border, marginTop: 8 }]}>
        <View style={[s.fill, { width: `${progress}%` as unknown as number, backgroundColor: c.accent }]} />
      </View>
      <View style={s.body}>
        <TouchableOpacity onPress={handleFlip} activeOpacity={1} style={s.cardWrap}>
          <Animated.View style={[s.card, { backgroundColor: showingBack ? c.elevated : c.surface, borderColor: c.border, transform: [{ scaleX: flipAnim }] }]}>
            {showingBack ? (
              <>
                <Text style={[s.answerLabel, { color: c.accent }]}>{t(lang, 'common.answer').toUpperCase()}</Text>
                <Text style={[s.mainText, { color: c.t2 }]}>{card.answer}</Text>
                <Text style={[s.hint, { color: c.t3 }]}>{t(lang, 'study.tapToFlip')}</Text>
              </>
            ) : (
              <>
                <Text style={[s.mainText, { color: c.t1 }]}>{card.question}</Text>
                <Text style={[s.hint, { color: c.t3 }]}>{revealed ? t(lang, 'study.tapToFlip') : t(lang, 'study.tapToReveal')}</Text>
              </>
            )}
          </Animated.View>
        </TouchableOpacity>
        {cards.length > 1 && (
          <TouchableOpacity onPress={handleSkip} style={{ alignSelf: 'center', paddingHorizontal: 22, paddingVertical: 10, borderRadius: 20, borderWidth: 1, borderColor: c.border, backgroundColor: c.elevated, marginBottom: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: '500', color: c.t2 }}>{t(lang, 'study.skip')}</Text>
          </TouchableOpacity>
        )}
        {revealed && (
          <View style={[s.ratings, { paddingBottom: 6 + insets.bottom }]}>
            {RATINGS.map(({ label, value, bg, text }) => (
              <TouchableOpacity key={value} onPress={() => handleRate(value)} style={[s.ratingBtn, { backgroundColor: bg, borderWidth: 1, borderColor: value === 'good' ? c.accent : value === 'easy' ? c.accent + '30' : c.border }]}>
                <Text style={[s.ratingLabel, { color: text }]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  screen:      { flex: 1 },
  center:      { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12, borderBottomWidth: 1 },
  topicRow:    { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 12, borderWidth: 1, gap: 12 },
  checkbox:    { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  startBtn:    { paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  startBtnText:{ color: '#fff', fontWeight: '700', fontSize: 15 },
  track:       { height: 2 },
  fill:        { height: 2 },
  body:        { flex: 1, padding: 20, justifyContent: 'space-between' },
  cardWrap:    { flex: 1, marginBottom: 20 },
  card:        { flex: 1, borderRadius: 16, borderWidth: 1, padding: 28, alignItems: 'center', justifyContent: 'center' },
  answerLabel: { position: 'absolute', top: 16, fontSize: 10, fontWeight: '700', letterSpacing: 2 },
  mainText:    { fontSize: 19, fontWeight: '500', textAlign: 'center', lineHeight: 28 },
  hint:        { position: 'absolute', bottom: 14, fontSize: 11 },
  ratings:     { flexDirection: 'row', gap: 8, paddingBottom: 6 },
  ratingBtn:   { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  ratingLabel: { fontWeight: '700', fontSize: 13 },
})
