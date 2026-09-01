import { useCallback, useEffect, useRef, useState } from 'react'
import { Animated, Easing, StyleSheet, View, Text, TouchableOpacity, ActivityIndicator, Modal, TextInput } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { router, useLocalSearchParams } from 'expo-router'
import { useAppStore } from '@/store'
import { flashcardsApi } from '@/api/flashcards'
import { topicsApi } from '@/api/topics'
import { useColors } from '@/lib/colors'
import { useToast } from '@/hooks/useToast'
import { Toast } from '@/components/Toast'
import { t } from '@flashlearn/shared-utils'
import type { Flashcard, ReviewRating, User } from '@flashlearn/shared-types'

export default function Study() {
  const { topicId } = useLocalSearchParams<{ topicId: string }>()
  const lang = useAppStore((s: any) => s.language) as 'vi'|'en'
  const user = useAppStore((s: { user: User | null }) => s.user)
  const c    = useColors()
  const insets = useSafeAreaInsets()
  const { toast: toastMsg, show: showToast } = useToast()

  const RATINGS: { label: string; value: ReviewRating; bg: string; text: string }[] = [
    { label: t(lang, 'study.again'), value: 'again', bg: c.elevated, text: c.t2 },
    { label: t(lang, 'study.hard'),  value: 'hard',  bg: c.elevated, text: c.t2 },
    { label: t(lang, 'study.good'),  value: 'good',  bg: c.accent, text: '#fff' },
    { label: t(lang, 'study.easy'),  value: 'easy',  bg: c.accent + '22', text: c.accent },
  ]

  const [topicName, setTopicName] = useState('')
  const [cards, setCards]           = useState<Flashcard[]>([])
  const [index, setIndex]           = useState(0)
  const [showingBack, setShowingBack] = useState(false)
  const [revealed, setRevealed]     = useState(false)
  const [done, setDone]             = useState(false)
  const [loading, setLoading]       = useState(true)
  const [error, setError]           = useState<string | null>(null)
  const [ratingCounts, setRatingCounts] = useState({ again: 0, hard: 0, good: 0, easy: 0 })
  const [editing, setEditing] = useState(false)
  const [formQ, setFormQ] = useState('')
  const [formA, setFormA] = useState('')

  const flipAnim = useRef(new Animated.Value(1)).current

  const load = useCallback(async () => {
    if (!user || !topicId) return
    try {
      setLoading(true); setError(null)
      const [topic, data] = await Promise.all([topicsApi.getById(topicId), flashcardsApi.getByTopic(topicId)])
      setTopicName(topic?.name ?? ''); setCards(data); setIndex(0)
      setShowingBack(false); setRevealed(false); setDone(false); flipAnim.setValue(1)
    } catch (err) { setError(err instanceof Error ? err.message : t(lang, 'common.failedLoad')) }
    finally { setLoading(false) }
  }, [user, topicId, lang])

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

  const handleEditSave = async () => {
    if (!formQ.trim() || !formA.trim()) return
    try {
      const updated = await flashcardsApi.update(cards[index].id, formQ.trim(), formA.trim())
      setCards(prev => prev.map((x, i) => i === index ? updated : x))
      setEditing(false)
      showToast(t(lang, 'study.cardUpdated'))
    } catch { showToast(t(lang, 'common.failedUpdate'), 'error') }
  }

  if (!user) return null

  if (loading) return <View style={[s.center, { backgroundColor: c.bg }]}><ActivityIndicator size="large" color={c.accent} /></View>
  if (error)   return <View style={[s.center, { backgroundColor: c.bg, padding: 32 }]}><Text style={{ color: c.error, marginBottom: 16, textAlign: 'center' }}>{error}</Text><TouchableOpacity onPress={() => router.back()}><Text style={{ color: c.accent }}>← {t(lang, 'common.back')}</Text></TouchableOpacity></View>

  if (cards.length === 0) return (
    <View style={[s.center, { backgroundColor: c.bg, padding: 32 }]}>
      <Text style={{ color: c.t2, textAlign: 'center', marginBottom: 20, fontSize: 14 }}>{t(lang, 'study.noCards')}</Text>
      <TouchableOpacity onPress={() => router.back()} style={{ backgroundColor: c.accent, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 }}>
        <Text style={{ color: '#fff', fontWeight: '600' }}>{t(lang, 'common.back')}</Text>
      </TouchableOpacity>
    </View>
  )

  if (done) return (
    <View style={[s.center, { backgroundColor: c.bg, padding: 32 }]}>
      <Text style={{ fontSize: 24, fontWeight: '700', color: c.t1, marginBottom: 6, letterSpacing: -0.3 }}>{t(lang, 'study.allCaughtUp')}</Text>
      <Text style={{ color: c.t2, marginBottom: 20, fontSize: 14 }}>{t(lang, 'study.cardsReviewed', { count: cards.length })}</Text>
      <View style={{ flexDirection: 'row', gap: 28, marginBottom: 32 }}>
        <View style={{ alignItems: 'center' }}><Text style={{ fontSize: 22, fontWeight: '700', color: '#34D399' }}>{ratingCounts.good + ratingCounts.easy}</Text><Text style={{ fontSize: 11, color: c.t3, marginTop: 3 }}>{t(lang, 'common.goodLabel')} + Easy</Text></View>
        <View style={{ alignItems: 'center' }}><Text style={{ fontSize: 22, fontWeight: '700', color: '#FCD34D' }}>{ratingCounts.hard}</Text><Text style={{ fontSize: 11, color: c.t3, marginTop: 3 }}>{t(lang, 'study.hard')}</Text></View>
        <View style={{ alignItems: 'center' }}><Text style={{ fontSize: 22, fontWeight: '700', color: '#F87171' }}>{ratingCounts.again}</Text><Text style={{ fontSize: 11, color: c.t3, marginTop: 3 }}>{t(lang, 'study.again')}</Text></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <TouchableOpacity onPress={() => { load(); setRatingCounts({ again: 0, hard: 0, good: 0, easy: 0 }) }} style={{ backgroundColor: c.accent, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12 }}>
          <Text style={{ color: '#fff', fontWeight: '600' }}>{t(lang, 'study.again')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.back()} style={{ backgroundColor: c.elevated, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: c.border }}>
          <Text style={{ color: c.t1, fontWeight: '600' }}>{t(lang, 'common.done')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  )

  const card     = cards[index]
  const progress = ((index + 1) / cards.length) * 100

  return (
    <SafeAreaView style={[s.screen, { backgroundColor: c.bg }]} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={[s.header, { borderBottomColor: c.border, paddingTop: 12 + insets.top, paddingBottom: 12 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="chevron-back" size={20} color={c.t1} />
        </TouchableOpacity>
        <View style={{ flexDirection:'row', alignItems:'center', gap:6, maxWidth: 160 }}>
          <Ionicons name="layers" size={14} color={c.t3} />
          <Text style={{ color: c.t3, fontSize: 13 }} numberOfLines={1}>{topicName || t(lang, 'common.topic')}</Text>
          <Text style={{ color: c.t3, fontSize: 13 }}>{index + 1} / {cards.length}</Text>
        </View>
        <TouchableOpacity
          onPress={() => { setFormQ(card.question); setFormA(card.answer); setEditing(true) }}
          style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.elevated, borderWidth:1, borderColor:c.border, alignItems:'center', justifyContent:'center' }}
        >
          <Ionicons name="pencil" size={14} color={c.t2} />
        </TouchableOpacity>
      </View>
      {/* Progress */}
      <View style={[s.track, { backgroundColor: c.border }]}>
        <View style={[s.fill, { width: `${progress}%` as unknown as number, backgroundColor: c.accent }]} />
      </View>

      <View style={s.body}>
        <TouchableOpacity onPress={handleFlip} activeOpacity={1} style={s.cardWrap}>
          <Animated.View style={[s.card, { backgroundColor: showingBack ? c.elevated : c.surface, borderColor: c.border, transform: [{ scaleX: flipAnim }] }]}>
            {showingBack ? (
              <>
                <TouchableOpacity onPress={() => { setFormQ(card.question); setFormA(card.answer); setEditing(true) }} style={{ position:'absolute', top:12, right:12, width:32, height:32, borderRadius:9, backgroundColor: c.surface, borderWidth:1, borderColor:c.border, alignItems:'center', justifyContent:'center' }}>
                  <Ionicons name="pencil" size={13} color={c.t2} />
                </TouchableOpacity>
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

      <Modal visible={editing} transparent animationType="fade" onRequestClose={() => setEditing(false)}>
        <View style={{ flex:1, backgroundColor:'rgba(0,0,0,0.6)', justifyContent:'center', alignItems:'center', padding:20 }}>
          <View style={{ backgroundColor: c.surface, borderWidth:1, borderColor:c.border, borderRadius:20, padding:24, width:'100%' }}>
            <Text style={{ fontSize:16, fontWeight:'600', color:c.t1, marginBottom:16 }}>{t(lang, 'topicDetail.editCard')}</Text>
            <Text style={{ fontSize:12, color:c.t2, marginBottom:6 }}>{t(lang, 'topicDetail.question')}</Text>
            <TextInput value={formQ} onChangeText={setFormQ} placeholderTextColor={c.t3} multiline style={{ backgroundColor:c.elevated, borderWidth:1, borderColor:c.border, borderRadius:10, padding:12, color:c.t1, minHeight:76, textAlignVertical:'top', marginBottom:12 }} />
            <Text style={{ fontSize:12, color:c.t2, marginBottom:6 }}>{t(lang, 'topicDetail.answer')}</Text>
            <TextInput value={formA} onChangeText={setFormA} placeholderTextColor={c.t3} multiline style={{ backgroundColor:c.elevated, borderWidth:1, borderColor:c.border, borderRadius:10, padding:12, color:c.t1, minHeight:76, textAlignVertical:'top', marginBottom:16 }} />
            <View style={{ flexDirection:'row', justifyContent:'flex-end', gap:10 }}>
              <TouchableOpacity onPress={() => setEditing(false)} style={{ paddingHorizontal:16, paddingVertical:10 }}>
                <Text style={{ color:c.t2 }}>{t(lang, 'common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleEditSave} disabled={!formQ.trim() || !formA.trim()} style={{ backgroundColor:c.accent, paddingHorizontal:16, paddingVertical:10, borderRadius:10, opacity: !formQ.trim() || !formA.trim() ? 0.4 : 1 }}>
                <Text style={{ color:'#fff', fontWeight:'600' }}>{t(lang, 'common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {toastMsg && <Toast text={toastMsg.text} type={toastMsg.type} />}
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
