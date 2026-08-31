import { useCallback, useEffect, useRef, useState } from 'react'
import { Animated, Easing, StyleSheet, View, Text, TouchableOpacity, ActivityIndicator } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import { useAppStore } from '@/store'
import { flashcardsApi } from '@/api/flashcards'
import { useColors } from '@/lib/colors'
import type { Flashcard, ReviewRating, User } from '@flashlearn/shared-types'

const RATINGS: { label: string; value: ReviewRating; bg: string; text: string }[] = [
  { label: 'Again', value: 'again', bg: 'rgba(248,113,113,0.12)', text: '#F87171' },
  { label: 'Hard',  value: 'hard',  bg: 'rgba(252,211,77,0.12)',  text: '#FCD34D' },
  { label: 'Good',  value: 'good',  bg: 'rgba(52,211,153,0.12)',  text: '#34D399' },
  { label: 'Easy',  value: 'easy',  bg: 'rgba(129,140,248,0.12)', text: '#818CF8' },
]

function errorRate(c: Flashcard) {
  const t = c.correctCount + c.wrongCount; return t === 0 ? 0 : c.wrongCount / t
}

export default function WeakCards() {
  const user = useAppStore((s: { user: User | null }) => s.user)
  const c    = useColors()
  const insets = useSafeAreaInsets()

  const [cards, setCards]             = useState<Flashcard[]>([])
  const [index, setIndex]             = useState(0)
  const [showingBack, setShowingBack] = useState(false)
  const [revealed, setRevealed]       = useState(false)
  const [done, setDone]               = useState(false)
  const [loading, setLoading]         = useState(true)
  const [error, setError]             = useState<string | null>(null)
  const [ratingCounts, setRatingCounts] = useState({ again: 0, hard: 0, good: 0, easy: 0 })

  const flipAnim = useRef(new Animated.Value(1)).current

  const load = useCallback(async () => {
    if (!user) return
    try {
      setLoading(true); setError(null)
      const data = await flashcardsApi.getWeak(user.id)
      setCards(data); setIndex(0); setShowingBack(false); setRevealed(false); setDone(false); flipAnim.setValue(1)
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load') }
    finally { setLoading(false) }
  }, [user])

  useEffect(() => { load() }, [load])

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
  if (loading) return <View style={[s.center, { backgroundColor: c.bg }]}><ActivityIndicator size="large" color={c.error} /></View>
  if (error) return <View style={[s.center, { backgroundColor: c.bg, padding: 32 }]}><Text style={{ color: c.error, marginBottom: 16, textAlign: 'center' }}>{error}</Text><TouchableOpacity onPress={() => router.back()}><Text style={{ color: c.accent }}>← Back</Text></TouchableOpacity></View>

  if (cards.length === 0) return (
    <View style={[s.center, { backgroundColor: c.bg, padding: 32 }]}>
      <Text style={{ fontSize: 20, fontWeight: '700', color: c.t1, marginBottom: 8 }}>No weak cards</Text>
      <Text style={{ color: c.t2, textAlign: 'center', marginBottom: 28, fontSize: 14, lineHeight: 21 }}>
        Cards with an error rate above 30% will appear here.
      </Text>
      <TouchableOpacity onPress={() => router.back()} style={{ backgroundColor: c.accent, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12 }}>
        <Text style={{ color: '#fff', fontWeight: '600' }}>Go Back</Text>
      </TouchableOpacity>
    </View>
  )

  if (done) return (
    <View style={[s.center, { backgroundColor: c.bg, padding: 32 }]}>
      <Text style={{ fontSize: 24, fontWeight: '700', color: c.t1, marginBottom: 6, letterSpacing: -0.3 }}>Session complete</Text>
      <Text style={{ color: c.t2, marginBottom: 20, fontSize: 14 }}>{cards.length} {cards.length === 1 ? 'card' : 'cards'} reviewed</Text>
      <View style={{ flexDirection: 'row', gap: 28, marginBottom: 32 }}>
        <View style={{ alignItems: 'center' }}><Text style={{ fontSize: 22, fontWeight: '700', color: '#34D399' }}>{ratingCounts.good + ratingCounts.easy}</Text><Text style={{ fontSize: 11, color: c.t3, marginTop: 3 }}>Good + Easy</Text></View>
        <View style={{ alignItems: 'center' }}><Text style={{ fontSize: 22, fontWeight: '700', color: '#FCD34D' }}>{ratingCounts.hard}</Text><Text style={{ fontSize: 11, color: c.t3, marginTop: 3 }}>Hard</Text></View>
        <View style={{ alignItems: 'center' }}><Text style={{ fontSize: 22, fontWeight: '700', color: '#F87171' }}>{ratingCounts.again}</Text><Text style={{ fontSize: 11, color: c.t3, marginTop: 3 }}>Again</Text></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <TouchableOpacity onPress={() => { load(); setRatingCounts({ again: 0, hard: 0, good: 0, easy: 0 }) }} style={{ backgroundColor: c.accent, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12 }}>
          <Text style={{ color: '#fff', fontWeight: '600' }}>Again</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.back()} style={{ backgroundColor: c.elevated, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: c.border }}>
          <Text style={{ color: c.t1, fontWeight: '600' }}>Done</Text>
        </TouchableOpacity>
      </View>
    </View>
  )

  const card = cards[index]
  const rate = Math.round(errorRate(card) * 100)
  const progress = ((index + 1) / cards.length) * 100

  return (
    <SafeAreaView style={[s.screen, { backgroundColor: c.bg }]} edges={['top', 'bottom']}>
      <View style={[s.header, { borderBottomColor: c.border, paddingTop: 12 + insets.top, paddingBottom: 12 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="chevron-back" size={20} color={c.t1} />
        </TouchableOpacity>
        <View style={{ flexDirection:'row', alignItems:'center', gap:6 }}><Ionicons name="flame" size={14} color={c.t3} /><Text style={{ color: c.t3, fontSize: 13 }}>{index + 1} / {cards.length}</Text></View>
      </View>
      <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: c.t1, letterSpacing: -0.3 }}>Weak Cards</Text>
          <Text style={{ fontSize: 12, fontWeight: '600', color: c.error }}>{rate}% errors</Text>
        </View>
        <Text style={{ fontSize: 12, color: c.t3, marginTop: 2 }}>{cards.length} cards · highest error rate first</Text>
        <Text style={{ fontSize: 11, color: c.t3, marginTop: 3 }}>Cards where you answered wrong more than 30% of the time.</Text>
      </View>
      <View style={[s.track, { backgroundColor: c.border, marginTop: 8 }]}>
        <View style={[s.fill, { width: `${progress}%` as unknown as number, backgroundColor: c.error }]} />
      </View>
      <View style={s.body}>
        <TouchableOpacity onPress={handleFlip} activeOpacity={1} style={s.cardWrap}>
          <Animated.View style={[s.card, { backgroundColor: showingBack ? c.elevated : c.surface, borderColor: c.border, transform: [{ scaleX: flipAnim }] }]}>
            {showingBack ? (
              <>
                <Text style={[s.answerLabel, { color: c.accent }]}>ANSWER</Text>
                <Text style={[s.mainText, { color: c.t2 }]}>{card.answer}</Text>
                <Text style={[s.hint, { color: c.t3 }]}>tap to flip ↻</Text>
              </>
            ) : (
              <>
                <Text style={[s.mainText, { color: c.t1 }]}>{card.question}</Text>
                <Text style={[s.hint, { color: c.t3 }]}>{revealed ? 'tap to flip ↻' : 'tap to reveal'}</Text>
              </>
            )}
          </Animated.View>
        </TouchableOpacity>
        {cards.length > 1 && (
          <TouchableOpacity onPress={handleSkip} style={{ alignSelf: 'center', paddingHorizontal: 22, paddingVertical: 10, borderRadius: 20, borderWidth: 1, borderColor: c.border, backgroundColor: c.elevated, marginBottom: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: '500', color: c.t2 }}>Skip this card →</Text>
          </TouchableOpacity>
        )}
        {revealed && (
          <View style={[s.ratings, { paddingBottom: 6 + insets.bottom }]}>
            {RATINGS.map(({ label, value, bg, text }) => (
              <TouchableOpacity key={value} onPress={() => handleRate(value)} style={[s.ratingBtn, { backgroundColor: bg }]}>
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
  screen: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12, borderBottomWidth: 1 },
  track: { height: 2 },
  fill: { height: 2 },
  body: { flex: 1, padding: 20, justifyContent: 'space-between' },
  cardWrap: { flex: 1, marginBottom: 20 },
  card: { flex: 1, borderRadius: 16, borderWidth: 1, padding: 28, alignItems: 'center', justifyContent: 'center' },
  answerLabel: { position: 'absolute', top: 16, fontSize: 10, fontWeight: '700', letterSpacing: 2 },
  mainText: { fontSize: 19, fontWeight: '500', textAlign: 'center', lineHeight: 28 },
  hint: { position: 'absolute', bottom: 14, fontSize: 11 },
  ratings: { flexDirection: 'row', gap: 8, paddingBottom: 6 },
  ratingBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  ratingLabel: { fontWeight: '700', fontSize: 13 },
})
