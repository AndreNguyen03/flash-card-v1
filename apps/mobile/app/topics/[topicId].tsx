import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { View, Text, TouchableOpacity, TextInput, Alert, ActivityIndicator, Modal, FlatList, Animated, PanResponder, ScrollView, RefreshControl } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { router, useLocalSearchParams } from 'expo-router'
import * as DocumentPicker from 'expo-document-picker'
import * as FileSystem from 'expo-file-system'
import { useAppStore } from '@/store'
import { topicsApi } from '@/api/topics'
import { flashcardsApi } from '@/api/flashcards'
import { useRealtimeSync } from '@/hooks/useRealtimeSync'
import { useColors } from '@/lib/colors'
import { useToast } from '@/hooks/useToast'
import { Toast } from '@/components/Toast'
import { t, parseImportText, chunkNormalizedText, normalizeText } from '@flashlearn/shared-utils'
import { supabase } from '@/lib/supabase'
import type { Flashcard, User } from '@flashlearn/shared-types'

const MOBILE_SUPPORTED_TEXT_EXTS = ['txt', 'md', 'csv', 'json']

interface AiCard { id: string; question: string; answer: string }
type AiStatus = 'idle' | 'picking' | 'generating' | 'ready' | 'importing' | 'error'

function masteryInfo(card: Flashcard, lang: 'vi'|'en') {
  const total = card.correctCount + card.wrongCount
  if (total === 0)               return { color: '#5A6070', label: t(lang, 'common.new') }
  const err = card.wrongCount / total
  if (err > 0.5)                 return { color: '#F87171', label: t(lang, 'common.struggling') }
  if (err > 0.2)                 return { color: '#FCD34D', label: t(lang, 'common.learning') }
  if (card.reviewLevel >= 5)     return { color: '#818CF8', label: t(lang, 'topics.filterMastered') }
  return                                { color: '#34D399', label: t(lang, 'common.goodLabel') }
}

function SwipeableRow({ children, onDelete, c }: { children: React.ReactNode; onDelete: () => void; c: any }) {
  const translateX = useRef(new Animated.Value(0)).current
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dy) < 30,
      onPanResponderMove: (_, g) => {
        if (g.dx < 0) translateX.setValue(Math.max(g.dx, -110))
        else if (g.dx > 0) translateX.setValue(Math.min(g.dx, 0))
      },
      onPanResponderRelease: (_, g) => {
        if (g.dx < -60) {
          Animated.spring(translateX, { toValue: -88, useNativeDriver: true, tension: 80, friction: 10 }).start()
        } else {
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start()
        }
      },
    })
  ).current

  return (
    <View style={{ marginBottom: 12, overflow: 'hidden', borderRadius: 16 }}>
      <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 100, backgroundColor: '#EF4444', justifyContent: 'center', alignItems: 'center', borderRadius: 16 }}>
        <TouchableOpacity onPress={onDelete} style={{ padding: 16 }}>
          <Ionicons name="trash" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
      <Animated.View
        {...panResponder.panHandlers}
        style={{ transform: [{ translateX }], backgroundColor: c.surface }}
      >
        {children}
      </Animated.View>
    </View>
  )
}

export default function TopicDetail() {
  const { topicId } = useLocalSearchParams<{ topicId: string }>()
  const lang = useAppStore((s: any) => s.language) as 'vi'|'en'
  const user = useAppStore((s: { user: User | null }) => s.user)
  const c    = useColors()
  const insets = useSafeAreaInsets()
  const { toast: toastMsg, show: showToast } = useToast()

  const [topicName, setTopicName] = useState('')
  const [flashcards, setFlashcards] = useState<Flashcard[]>([])
  const [loading, setLoading]     = useState(true)
  const [error, setError]         = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [editing, setEditing]     = useState<Flashcard | null>(null)
  const [formQ, setFormQ]         = useState('')
  const [formA, setFormA]         = useState('')
  const [search, setSearch]       = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [importText, setImportText] = useState('')
  const [undoCard, setUndoCard] = useState<Flashcard | null>(null)
  const [showAiImport, setShowAiImport] = useState(false)
  const [aiTab, setAiTab] = useState<'file' | 'text'>('file')
  const [aiStatus, setAiStatus] = useState<AiStatus>('idle')
  const [aiStatusMsg, setAiStatusMsg] = useState('')
  const [aiRawText, setAiRawText] = useState('')
  const [aiCards, setAiCards] = useState<AiCard[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const cancelledRef = useRef(false)
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const firstLoad = useRef(true)

  const load = useCallback(async () => {
    if (!user || !topicId) return
    try {
      if (firstLoad.current) setLoading(true)
      setError(null)
      const [topic, cards] = await Promise.all([topicsApi.getById(topicId), flashcardsApi.getByTopic(topicId)])
      setTopicName(topic?.name ?? ''); setFlashcards(cards)
    } catch (err) { setError(err instanceof Error ? err.message : t(lang, 'common.failedLoad')) }
    finally { setLoading(false); firstLoad.current = false }
  }, [user, topicId, lang])

  useEffect(() => { load() }, [load])
  useRealtimeSync(user?.id, ['flashcards'], load)

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    try { await load() } finally { setRefreshing(false) }
  }, [load])

  const importParsed = useMemo(() => parseImportText(importText), [importText])

  const handleCreate = async () => {
    if (!user || !topicId || !formQ.trim() || !formA.trim() || submitting) return
    setSubmitting(true)
    try {
      const q = normalizeText(formQ.trim(), lang)
      const a = normalizeText(formA.trim(), lang)
      await flashcardsApi.create(user.id, topicId, q, a)
      setFormQ(''); setFormA(''); setShowCreate(false); await load()
      showToast(t(lang, 'common.added'))
    } catch (err) { setError(err instanceof Error ? err.message : t(lang, 'common.failedCreate')); showToast(t(lang, 'common.failedCreate'), 'error') }
    finally { setSubmitting(false) }
  }
  const handleUpdate = async () => {
    if (!editing || !formQ.trim() || !formA.trim() || submitting) return
    setSubmitting(true)
    try {
      const q = normalizeText(formQ.trim(), lang)
      const a = normalizeText(formA.trim(), lang)
      await flashcardsApi.update(editing.id, q, a)
      setEditing(null); setFormQ(''); setFormA(''); await load()
      showToast(t(lang, 'common.updated'))
    } catch (err) { setError(err instanceof Error ? err.message : t(lang, 'common.failedUpdate')); showToast(t(lang, 'common.failedUpdate'), 'error') }
    finally { setSubmitting(false) }
  }
  const handleDelete = (card: Flashcard) => {
    Alert.alert(t(lang, 'common.delete'), t(lang, 'topicDetail.deleteConfirm'), [
      { text: t(lang, 'common.cancel'), style: 'cancel' },
      { text: t(lang, 'common.delete'), style: 'destructive', onPress: async () => {
        try {
          await flashcardsApi.delete(card.id); await load()
          setUndoCard(card)
          if (undoTimer.current) clearTimeout(undoTimer.current)
          undoTimer.current = setTimeout(() => setUndoCard(null), 5000)
          showToast(t(lang, 'common.cardDeletedUndo'))
        }
        catch (err) { setError(err instanceof Error ? err.message : t(lang, 'common.failedDelete')); showToast(t(lang, 'common.failedDelete'), 'error') }
      }},
    ])
  }
  const handleUndo = async () => {
    if (!undoCard) return
    if (undoTimer.current) clearTimeout(undoTimer.current)
    try { await flashcardsApi.restore(undoCard); await load(); setUndoCard(null); showToast(t(lang, 'common.cardRestored')) }
    catch { showToast(t(lang, 'common.failedRestore'), 'error') }
  }
  const handleImport = async () => {
    if (!user || !topicId || importParsed.valid.length === 0 || submitting) return
    setSubmitting(true)
    try {
      const normalized = importParsed.valid.map(cc => ({ question: normalizeText(cc.question, lang), answer: normalizeText(cc.answer, lang) }))
      await flashcardsApi.bulkCreate(user.id, topicId, normalized)
      setImportText(''); setShowImport(false); await load()
      showToast(t(lang, 'common.importedCount', { count: normalized.length }))
    } catch (err) { showToast(t(lang, 'common.failedImport'), 'error') }
    finally { setSubmitting(false) }
  }

  const generateAiCards = useCallback(async (text: string) => {
    const cleaned = normalizeText(text, lang)
    if (!cleaned.trim()) return
    cancelledRef.current = false
    setAiStatus('generating')
    setAiStatusMsg(t(lang, 'aiImport.generating'))
    const chunks = chunkNormalizedText(cleaned, lang)
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 60_000))
    let data: any = null
    let invokeError: any = null
    try {
      const result: any = await Promise.race([
        supabase.functions.invoke('generate-cards', { body: { chunks, language: lang } }),
        timeout,
      ])
      if (cancelledRef.current) return
      data = result.data
      invokeError = result.error
    } catch (err) {
      if (cancelledRef.current) return
      const isTimeout = err instanceof Error && err.message === 'TIMEOUT'
      setAiStatus('error')
      setAiStatusMsg(isTimeout ? t(lang, 'aiImport.errorTimeout') : (err instanceof Error ? err.message : t(lang, 'aiImport.generationFailed')))
      return
    }
    if (cancelledRef.current) return
    const rawMsg2 = (data as any)?.error ?? (data as any)?.message ?? (invokeError as any)?.message ?? t(lang, 'aiImport.generationFailed')
    if (invokeError || (data as any)?.error) {
      const statusCode2 = (invokeError as any)?.context?.status ?? (data as any)?.status
      const isRateLimited2 = rawMsg2.includes('RATE_LIMITED') || statusCode2 === 429 || (data as any)?.error === 'RATE_LIMITED'
      const isInsufficient2 =
        rawMsg2.includes('INSUFFICIENT_CREDIT') ||
        statusCode2 === 402 ||
        (data as any)?.error === 'INSUFFICIENT_CREDIT'
      setAiStatus('error')
      if (isRateLimited2) {
        setAiStatusMsg((data as any)?.message ?? t(lang, 'aiImport.errorRateLimit'))
      } else if (isInsufficient2) {
        const bal = (data as any)?.balance ?? ''
        const req = (data as any)?.required ?? ''
        setAiStatusMsg(t(lang, 'aiImport.errorInsufficient', { balance: String(bal), required: String(req) }))
      } else {
        setAiStatusMsg(rawMsg2)
      }
      return
    }
    const cards: AiCard[] = ((data?.cards ?? []) as { question: string; answer: string }[]).map(
      (card, i) => ({ id: String(i), question: normalizeText(card.question, lang), answer: normalizeText(card.answer, lang) })
    )
    if (cards.length === 0) {
      setAiStatus('error'); setAiStatusMsg(t(lang, 'aiImport.noCards'))
      return
    }
    setAiCards(cards); setAiStatus('ready')
  }, [lang])

  const handleAiFilePick = useCallback(async () => {
    setAiStatus('picking'); setAiStatusMsg(t(lang, 'aiImport.pickingFile'))
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true })
      if (result.canceled) { setAiStatus('idle'); return }
      const { uri, name } = result.assets[0]
      const ext = name?.split('.').pop()?.toLowerCase() ?? ''
      if (!MOBILE_SUPPORTED_TEXT_EXTS.includes(ext)) {
        setAiStatus('error')
        setAiStatusMsg(t(lang, 'aiImport.unsupported', { ext: MOBILE_SUPPORTED_TEXT_EXTS.map(e => `.${e}`).join(', ') }))
        return
      }
      setAiStatus('generating'); setAiStatusMsg(t(lang, 'aiImport.readingFile', { file: name }))
      const text = await FileSystem.readAsStringAsync(uri, { encoding: 'utf8' as const })
      const cleaned = normalizeText(text, lang)
      if (!cleaned.trim()) { setAiStatus('error'); setAiStatusMsg(t(lang, 'aiImport.noCardsDesc')); return }
      await generateAiCards(cleaned)
    } catch (err) {
      setAiStatus('error'); setAiStatusMsg(err instanceof Error ? err.message : t(lang, 'aiImport.failedRead'))
    }
  }, [generateAiCards, lang])

  const handleAiImport = async () => {
    if (!user || !topicId || aiCards.length === 0 || aiStatus === 'importing') return
    setAiStatus('importing')
    try {
      const normalized = aiCards.map(cc => ({ question: normalizeText(cc.question, lang), answer: normalizeText(cc.answer, lang) }))
      await flashcardsApi.bulkCreate(user.id, topicId, normalized)
      showToast(t(lang, 'common.importedCount', { count: normalized.length }))
      setShowAiImport(false); setAiCards([]); setAiStatus('idle'); setAiRawText('')
      await load()
    } catch (err) {
      setAiStatus('ready'); showToast(t(lang, 'aiImport.importFailed'), 'error')
    }
  }

  const resetAiImport = () => { cancelledRef.current = true; setAiStatus('idle'); setAiCards([]); setAiStatusMsg(''); setAiRawText('') }
  const handleAiCancel = () => { cancelledRef.current = true; setAiStatus('idle'); setAiStatusMsg('') }

  if (!user) return null

  const inputStyle = {
    backgroundColor: c.elevated, borderColor: c.border, borderWidth: 1,
    borderRadius: 10, padding: 12, color: c.t1, fontSize: 14,
    textAlignVertical: 'top' as const,
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      {/* Header — polished back + title */}
      <View style={{ paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.border, flexDirection:'row', alignItems:'center', gap:10 }}>
        <TouchableOpacity
          onPress={() => router.back()}
          activeOpacity={0.7}
          style={{
            width: 36, height: 36, borderRadius: 18,
            backgroundColor: c.surface, borderWidth:1, borderColor:c.border,
            alignItems:'center', justifyContent:'center',
            shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2,
          }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="chevron-back" size={18} color={c.t1} style={{ marginLeft: -1 }} />
        </TouchableOpacity>
        <View style={{ flex: 1, flexDirection:'row', gap:9, alignItems:'center' }}>
          <View style={{ width:34, height:34, borderRadius:9, backgroundColor: c.accent+'12', alignItems:'center', justifyContent:'center', borderWidth:1, borderColor:c.accent+'14' }}>
            <Ionicons name="folder-open" size={15} color={c.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: c.t1, letterSpacing: -0.25 }} numberOfLines={1}>{topicName || '…'}</Text>
            {!loading && <Text style={{ fontSize: 11.5, color: c.t3, marginTop: 1, fontWeight: '500' }}>{t(lang, 'topics.cardCount', { count: flashcards.length })}</Text>}
          </View>
        </View>
        <TouchableOpacity
          onPress={() => { setImportText(''); setShowImport(true) }}
          activeOpacity={0.7}
          style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.surface, borderWidth:1, borderColor:c.border, alignItems:'center', justifyContent:'center' }}
        >
          <Ionicons name="download-outline" size={16} color={c.t2} />
        </TouchableOpacity>
      </View>

      {error && (
        <View style={{ margin: 16, padding: 12, backgroundColor: c.errorMuted, borderRadius: 10 }}>
          <Text style={{ color: c.error, fontSize: 13 }}>{error}</Text>
        </View>
      )}

      {undoCard && (
        <View style={{ marginHorizontal: 16, marginTop: 8, padding: 12, backgroundColor: c.surface, borderWidth:1, borderColor:c.border, borderRadius:10, flexDirection:'row', justifyContent:'space-between', alignItems:'center' }}>
          <Text style={{ color: c.t1, fontSize: 13, flex:1 }} numberOfLines={1}>{t(lang, 'common.cardDeletedUndo')}</Text>
          <TouchableOpacity onPress={handleUndo} style={{ backgroundColor: c.accent, paddingHorizontal:14, paddingVertical:6, borderRadius:8, marginLeft:10 }}>
            <Text style={{ color:'#fff', fontWeight:'700', fontSize:12 }}>{t(lang, 'common.undo')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {flashcards.length > 3 && (
        <View style={{ marginHorizontal: 16, marginBottom: 8, flexDirection:'row', alignItems:'center', gap:8, backgroundColor: c.surface, borderWidth:1, borderColor:c.border, borderRadius:10, paddingHorizontal:10, paddingVertical:8 }}>
          <Ionicons name="search" size={14} color={c.t3} />
          <TextInput value={search} onChangeText={setSearch} placeholder={t(lang, 'topicDetail.searchPlaceholder')} placeholderTextColor={c.t3} style={{ flex:1, color: c.t1, fontSize:13, padding:0 }} />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top:8, bottom:8, left:8, right:8 }}>
              <Ionicons name="close-circle" size={16} color={c.t3} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {loading ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color={c.accent} />
        </View>
      ) : flashcards.length === 0 ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 }}>
          <View style={{ width:64, height:64, borderRadius:16, backgroundColor: c.elevated, borderWidth:1, borderColor:c.border, alignItems:'center', justifyContent:'center', marginBottom:12 }}>
            <Ionicons name="documents-outline" size={28} color={c.t3} />
          </View>
          <Text style={{ color: c.t2, fontSize: 14, textAlign: 'center' }}>
            {t(lang, 'topicDetail.noCardsHint')}
          </Text>
          <TouchableOpacity onPress={() => setShowImport(true)} style={{ marginTop:12, paddingHorizontal:16, paddingVertical:10, borderRadius:10, backgroundColor: c.surface, borderWidth:1, borderColor:c.border }}>
            <Text style={{ color: c.t1, fontWeight:'600', fontSize:13 }}>{t(lang, 'topicDetail.importTextTitle')}</Text>
          </TouchableOpacity>
        </View>
      ) : (() => {
        const filtered = flashcards.filter(cc => !search || cc.question.toLowerCase().includes(search.toLowerCase()) || cc.answer.toLowerCase().includes(search.toLowerCase()))
        if (filtered.length === 0) return (
          <View style={{ flex:1, justifyContent:'center', alignItems:'center', padding:32 }}>
            <Ionicons name="search-outline" size={28} color={c.t3} style={{ marginBottom:10 }} />
            <Text style={{ color: c.t1, fontWeight:'600', fontSize:14 }}>{t(lang, 'topicDetail.noFound')}</Text>
            <Text style={{ color: c.t3, fontSize:12, marginTop:4 }}>{t(lang, 'topicDetail.noMatch', { query: search })}</Text>
          </View>
        )
        return (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 96 + insets.bottom }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} />}
          renderItem={({ item: card, index }) => (
            <SwipeableRow onDelete={() => handleDelete(card)} c={c}>
              <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 18 }}>
                <View style={{ flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginBottom: 12 }}>
                  <View style={{ flexDirection:'row', alignItems:'center', gap:8 }}>
                    <View style={{ paddingHorizontal:8, paddingVertical:3, borderRadius:20, backgroundColor: c.elevated, borderWidth:1, borderColor:c.border }}>
                      <Text style={{ fontSize:10, fontWeight:'700', color:c.t3, letterSpacing:1 }}>#{String(index+1).padStart(2,'0')}</Text>
                    </View>
                    {(() => { const m = masteryInfo(card, lang); return <View style={{ paddingHorizontal:7, paddingVertical:3, borderRadius:20, backgroundColor: m.color + '22' }}><Text style={{ fontSize:10, fontWeight:'700', color: m.color }}>{m.label}</Text></View> })()}
                  </View>
                  <View style={{ flexDirection:'row', gap:8 }}>
                    <TouchableOpacity onPress={() => { setEditing(card); setFormQ(card.question); setFormA(card.answer) }} hitSlop={{ top:8, bottom:8, left:8, right:8 }} style={{ width:32, height:32, borderRadius:9, backgroundColor: c.elevated, borderWidth:1, borderColor:c.border, alignItems:'center', justifyContent:'center' }}>
                      <Ionicons name="pencil" size={13} color={c.t2} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDelete(card)} hitSlop={{ top:8, bottom:8, left:8, right:8 }} style={{ width:32, height:32, borderRadius:9, backgroundColor: c.surface, borderWidth:1, borderColor:c.border, alignItems:'center', justifyContent:'center' }}>
                      <Ionicons name="trash-outline" size={13} color={c.error} />
                    </TouchableOpacity>
                  </View>
                </View>
                <View style={{ alignItems:'center', gap:10, paddingVertical: 4 }}>
                  <View style={{ alignItems:'center', gap:6 }}>
                    <Text style={{ fontSize:10, fontWeight:'700', color:c.accent, letterSpacing:1.2, textTransform:'uppercase' }}>{t(lang, 'topicDetail.question')}</Text>
                    <Text style={{ fontSize:15, fontWeight:'600', color:c.t1, textAlign:'center', lineHeight:22 }}>{card.question}</Text>
                  </View>
                  <View style={{ width:28, height:1, backgroundColor:c.border, marginVertical:2 }} />
                  <View style={{ alignItems:'center', gap:6 }}>
                    <Text style={{ fontSize:10, fontWeight:'700', color:c.t3, letterSpacing:1.2, textTransform:'uppercase' }}>{t(lang, 'topicDetail.answer')}</Text>
                    <Text style={{ fontSize:13, color:c.t2, textAlign:'center', lineHeight:20 }}>{card.answer}</Text>
                  </View>
                </View>
                <Text style={{ fontSize:10, color:c.t3, textAlign:'center', marginTop:8 }}>{t(lang, 'topicDetail.swipeToDelete')}</Text>
              </View>
            </SwipeableRow>
          )}
        />
        )})()
      }

      {/* Import modal */}
      <Modal visible={showImport} transparent animationType="fade" onRequestClose={() => setShowImport(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 20, padding: 24, width: '100%', maxHeight: '85%' }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: c.t1, marginBottom: 8 }}>{t(lang, 'topicDetail.importTextTitle')}</Text>
            <Text style={{ fontSize: 11, color: c.t2, marginBottom: 10 }}>{t(lang, 'topicDetail.importHint')}</Text>
            <View style={{ backgroundColor: c.elevated, borderWidth:1, borderColor:c.border, borderRadius:8, padding:10, marginBottom:12 }}>
              <Text style={{ fontSize:10, color:c.t3, lineHeight:14 }}>{t(lang, 'topicDetail.importExample')}</Text>
            </View>
            <TextInput
              value={importText}
              onChangeText={setImportText}
              placeholder={t(lang, 'topicDetail.importPlaceholder')}
              placeholderTextColor={c.t3}
              multiline
              style={{ backgroundColor: c.elevated, borderColor: c.border, borderWidth:1, borderRadius:10, padding:12, color:c.t1, fontSize:13, minHeight:120, textAlignVertical:'top', marginBottom:12 }}
              autoFocus
            />
            {importText.trim().length > 0 && (
              <View style={{ marginBottom:12 }}>
                <Text style={{ fontSize:12, color: importParsed.valid.length ? '#34D399' : c.t3, marginBottom:6 }}>{t(lang, 'topicDetail.validCount', { valid: importParsed.valid.length, errors: importParsed.errors.length })}</Text>
                {importParsed.errors.length > 0 && (
                  <View style={{ backgroundColor: c.errorMuted, borderRadius:8, padding:8, marginBottom:6 }}>
                    {importParsed.errors.slice(0,3).map((e,i) => <Text key={i} style={{ color:c.error, fontSize:11 }}>Line {e.line}: {e.reason}</Text>)}
                    {importParsed.errors.length > 3 && <Text style={{ color:c.error, fontSize:11 }}>+ {importParsed.errors.length -3} more</Text>}
                  </View>
                )}
              </View>
            )}
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <TouchableOpacity onPress={() => setShowImport(false)} style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
                <Text style={{ color: c.t2, fontSize: 14 }}>{t(lang, 'common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleImport}
                disabled={importParsed.valid.length === 0 || submitting}
                style={{ backgroundColor: c.accent, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, opacity: importParsed.valid.length === 0 || submitting ? 0.4 : 1 }}
              >
                <Text style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>{submitting ? t(lang, 'common.importing') : `${t(lang, 'topicDetail.import')} ${importParsed.valid.length ? importParsed.valid.length : ''}`.trim()}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Create modal */}
      <Modal visible={showCreate} transparent animationType="fade" onRequestClose={() => setShowCreate(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 20, padding: 24, width: '100%' }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: c.t1, marginBottom: 16 }}>{t(lang, 'topicDetail.addCard')}</Text>
            <Text style={{ fontSize: 12, color: c.t2, marginBottom: 6 }}>{t(lang, 'topicDetail.question')}</Text>
            <TextInput value={formQ} onChangeText={setFormQ} placeholder={t(lang, 'topicDetail.addCardPlaceholderQ')} placeholderTextColor={c.t3} multiline numberOfLines={3} style={[inputStyle, { minHeight: 76, marginBottom: 12 }]} autoFocus />
            <Text style={{ fontSize: 12, color: c.t2, marginBottom: 6 }}>{t(lang, 'topicDetail.answer')}</Text>
            <TextInput value={formA} onChangeText={setFormA} placeholder={t(lang, 'topicDetail.addCardPlaceholderA')} placeholderTextColor={c.t3} multiline numberOfLines={3} style={[inputStyle, { minHeight: 76, marginBottom: 16 }]} />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <TouchableOpacity onPress={() => setShowCreate(false)} style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
                <Text style={{ color: c.t2, fontSize: 14 }}>{t(lang, 'common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCreate}
                disabled={!formQ.trim() || !formA.trim() || submitting}
                style={{ backgroundColor: c.accent, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, opacity: !formQ.trim() || !formA.trim() || submitting ? 0.4 : 1 }}
              >
                <Text style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>{submitting ? t(lang, 'common.creating') : t(lang, 'topicDetail.addCard')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit modal */}
      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 20, padding: 24, width: '100%' }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: c.t1, marginBottom: 16 }}>{t(lang, 'topicDetail.editCard')}</Text>
            <Text style={{ fontSize: 12, color: c.t2, marginBottom: 6 }}>{t(lang, 'topicDetail.question')}</Text>
            <TextInput value={formQ} onChangeText={setFormQ} placeholderTextColor={c.t3} multiline numberOfLines={3} style={[inputStyle, { minHeight: 76, marginBottom: 12 }]} autoFocus />
            <Text style={{ fontSize: 12, color: c.t2, marginBottom: 6 }}>{t(lang, 'topicDetail.answer')}</Text>
            <TextInput value={formA} onChangeText={setFormA} placeholderTextColor={c.t3} multiline numberOfLines={3} style={[inputStyle, { minHeight: 76, marginBottom: 16 }]} />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <TouchableOpacity onPress={() => setEditing(null)} style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
                <Text style={{ color: c.t2, fontSize: 14 }}>{t(lang, 'common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleUpdate}
                disabled={!formQ.trim() || !formA.trim() || submitting}
                style={{ backgroundColor: c.accent, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, opacity: !formQ.trim() || !formA.trim() || submitting ? 0.4 : 1 }}
              >
                <Text style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>{submitting ? t(lang, 'common.saving') : t(lang, 'common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Bottom bar — thumb zone: Back + Study + Add + Import */}
      <View
        style={{
          position: 'absolute',
          left: 0, right: 0,
          bottom: 0,
          padding: 16,
          paddingBottom: 16 + insets.bottom,
          backgroundColor: c.surface,
          borderTopWidth: 1, borderTopColor: c.border,
          flexDirection: 'row', alignItems: 'center', gap: 12,
        }}
      >
        <TouchableOpacity
          onPress={() => flashcards.length > 0 && router.push(`/study/${topicId}`)}
          disabled={flashcards.length === 0}
          activeOpacity={0.85}
          style={{
            flex: 1,
            backgroundColor: flashcards.length > 0 ? c.accent : c.elevated,
            borderWidth: 1, borderColor: flashcards.length > 0 ? c.accent : c.border,
            height: 48, borderRadius: 12,
            flexDirection:'row', alignItems:'center', justifyContent:'center', gap:8,
            opacity: flashcards.length > 0 ? 1 : 0.5,
          }}
        >
          <Ionicons name="play" size={16} color={flashcards.length > 0 ? '#fff' : c.t3} />
          <Text style={{ color: flashcards.length > 0 ? '#fff' : c.t3, fontWeight:'700', fontSize:14 }}>{t(lang, 'topicDetail.studyCount', { count: flashcards.length })}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => { setImportText(''); setShowImport(true) }}
          activeOpacity={0.85}
          style={{
            width: 48, height: 48, borderRadius: 12,
            backgroundColor: c.surface, borderWidth:1, borderColor:c.border,
            alignItems:'center', justifyContent:'center',
          }}
        >
          <Ionicons name="download-outline" size={18} color={c.t2} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => { resetAiImport(); setShowAiImport(true) }}
          activeOpacity={0.85}
          style={{
            width: 48, height: 48, borderRadius: 12,
            backgroundColor: c.accent + '18', borderWidth:1, borderColor: c.accent + '30',
            alignItems:'center', justifyContent:'center',
          }}
        >
          <Ionicons name="sparkles" size={18} color={c.accent} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => { setFormQ(''); setFormA(''); setShowCreate(true) }}
          activeOpacity={0.85}
          style={{
            width: 48, height: 48, borderRadius: 12,
            backgroundColor: flashcards.length === 0 ? c.accent : c.accentMuted,
            borderWidth:1, borderColor: flashcards.length === 0 ? c.accent : c.accent+'22',
            alignItems:'center', justifyContent:'center',
          }}
        >
          <Ionicons name="add" size={22} color={flashcards.length === 0 ? '#fff' : c.accent} />
        </TouchableOpacity>
      </View>
      {/* AI Import modal */}
      <Modal visible={showAiImport} transparent animationType="fade" onRequestClose={() => { if (aiStatus !== 'generating' && aiStatus !== 'importing') { setShowAiImport(false); resetAiImport() } }}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 20, width: '100%', maxHeight: '88%', overflow: 'hidden' }}>
            {/* Header */}
            <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', padding: 20, paddingBottom: 12 }}>
              <View style={{ flexDirection:'row', alignItems:'center', gap:8 }}>
                <Ionicons name="sparkles" size={16} color={c.accent} />
                <Text style={{ fontSize:16, fontWeight:'700', color:c.t1 }}>{t(lang, 'aiImport.title')}</Text>
              </View>
              <TouchableOpacity
                onPress={() => { setShowAiImport(false); resetAiImport() }}
                disabled={aiStatus === 'generating' || aiStatus === 'importing'}
                hitSlop={{ top:10, bottom:10, left:10, right:10 }}
              >
                <Ionicons name="close" size={20} color={c.t2} />
              </TouchableOpacity>
            </View>

            {/* Tabs — only show when idle or error */}
            {(aiStatus === 'idle' || aiStatus === 'error') && (
              <View style={{ flexDirection:'row', marginHorizontal:20, marginBottom:12, backgroundColor: c.elevated, borderRadius:12, padding:4, gap:4 }}>
                {(['file', 'text'] as const).map((tt) => (
                  <TouchableOpacity
                    key={tt}
                    onPress={() => { setAiTab(tt); setAiStatus('idle'); setAiStatusMsg('') }}
                    style={{ flex:1, flexDirection:'row', alignItems:'center', justifyContent:'center', gap:6, paddingVertical:8, borderRadius:10, backgroundColor: aiTab === tt ? c.surface : 'transparent' }}
                  >
                    <Ionicons name={tt === 'file' ? 'document-outline' : 'text'} size={14} color={aiTab === tt ? c.t1 : c.t3} />
                    <Text style={{ fontSize:13, fontWeight:'600', color: aiTab === tt ? c.t1 : c.t3 }}>{tt === 'file' ? t(lang, 'aiImport.file') : t(lang, 'aiImport.text')}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ padding: 20, paddingTop: 0 }}>
              {/* File tab */}
              {(aiStatus === 'idle' || aiStatus === 'error') && aiTab === 'file' && (
                <View style={{ gap:12 }}>
                  <Text style={{ fontSize:12, color:c.t2 }}>{t(lang, 'aiImport.supportMobile')}</Text>
                  <TouchableOpacity
                    onPress={handleAiFilePick}
                    style={{ borderWidth:2, borderColor: c.accent+'40', borderStyle:'dashed', borderRadius:14, padding:28, alignItems:'center', gap:10, backgroundColor: c.elevated }}
                  >
                    <Ionicons name="cloud-upload-outline" size={32} color={c.accent} />
                    <Text style={{ fontSize:14, fontWeight:'600', color:c.t1 }}>{t(lang, 'aiImport.tapToPick')}</Text>
                    <Text style={{ fontSize:11, color:c.t3 }}>.txt · .md · .csv · .json</Text>
                  </TouchableOpacity>
                  {aiStatus === 'error' && (
                    <View style={{ backgroundColor: c.errorMuted, borderRadius:10, padding:12, gap:8 }}>
                      <Text style={{ color:c.error, fontSize:12 }}>{aiStatusMsg}</Text>
                      {aiStatusMsg.includes('credit') || aiStatusMsg.includes('Credit') || aiStatusMsg.includes('Hết credit') ? (
                        <TouchableOpacity onPress={() => { setShowAiImport(false); resetAiImport(); router.push('/pricing' as never) }} style={{ backgroundColor: c.accent, paddingVertical:8, borderRadius:8, alignItems:'center' }}>
                          <Text style={{ color:'#fff', fontWeight:'700', fontSize:12 }}>{t(lang, 'aiImport.goPricing')}</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  )}
                </View>
              )}

              {/* Text tab */}
              {(aiStatus === 'idle' || aiStatus === 'error') && aiTab === 'text' && (
                <View style={{ gap:12 }}>
                  <Text style={{ fontSize:12, color:c.t2 }}>{t(lang, 'aiImport.textDesc')}</Text>
                  <TextInput
                    value={aiRawText}
                    onChangeText={setAiRawText}
                    placeholder={t(lang, 'aiImport.pastePlaceholder')}
                    placeholderTextColor={c.t3}
                    multiline
                    style={{ backgroundColor: c.elevated, borderColor: c.border, borderWidth:1, borderRadius:10, padding:12, color:c.t1, fontSize:13, minHeight:120, textAlignVertical:'top' }}
                    autoFocus
                  />
                  {aiStatus === 'error' && (
                    <View style={{ backgroundColor: c.errorMuted, borderRadius:10, padding:12, gap:8 }}>
                      <Text style={{ color:c.error, fontSize:12 }}>{aiStatusMsg}</Text>
                      {aiStatusMsg.includes('credit') || aiStatusMsg.includes('Credit') || aiStatusMsg.includes('Hết credit') ? (
                        <TouchableOpacity onPress={() => { setShowAiImport(false); resetAiImport(); router.push('/pricing' as never) }} style={{ backgroundColor: c.accent, paddingVertical:8, borderRadius:8, alignItems:'center' }}>
                          <Text style={{ color:'#fff', fontWeight:'700', fontSize:12 }}>{t(lang, 'aiImport.goPricing')}</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  )}
                  <TouchableOpacity
                    onPress={() => generateAiCards(aiRawText)}
                    disabled={!aiRawText.trim()}
                    style={{ backgroundColor: c.accent, borderRadius:12, padding:14, alignItems:'center', opacity: aiRawText.trim() ? 1 : 0.4 }}
                  >
                    <Text style={{ color:'#fff', fontWeight:'700', fontSize:14 }}>{t(lang, 'aiImport.generate')}</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Loading */}
              {(aiStatus === 'picking' || aiStatus === 'generating' || aiStatus === 'importing') && (
                <View style={{ alignItems:'center', justifyContent:'center', paddingVertical:40, gap:12 }}>
                  <ActivityIndicator size="large" color={c.accent} />
                  <Text style={{ fontSize:13, color:c.t2, textAlign:'center' }}>{aiStatusMsg}</Text>
                  {aiStatus === 'generating' && (
                    <TouchableOpacity onPress={handleAiCancel} style={{ marginTop:8, paddingHorizontal:16, paddingVertical:8, borderRadius:10, backgroundColor: c.elevated, borderWidth:1, borderColor:c.border }}>
                      <Text style={{ color:c.t3, fontSize:12, fontWeight:'600' }}>{t(lang, 'aiImport.cancel')}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {/* Cards preview */}
              {aiStatus === 'ready' && (
                <View style={{ gap:10 }}>
                  <Text style={{ fontSize:12, color:c.t2, fontWeight:'600' }}>{t(lang, 'aiImport.previewShort', { count: aiCards.length })}</Text>
                  {aiCards.map((card) => (
                    <View key={card.id} style={{ flexDirection:'row', gap:10, backgroundColor: c.elevated, borderRadius:12, padding:12, borderWidth:1, borderColor:c.border }}>
                      <View style={{ flex:1, gap:4 }}>
                        <Text style={{ fontSize:12, fontWeight:'700', color:c.t1 }} numberOfLines={2}>{card.question}</Text>
                        <Text style={{ fontSize:11, color:c.t2, lineHeight:16 }} numberOfLines={3}>{card.answer}</Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => setAiCards(prev => prev.filter(cc => cc.id !== card.id))}
                        hitSlop={{ top:8, bottom:8, left:8, right:8 }}
                        style={{ width:26, height:26, borderRadius:8, backgroundColor:'rgba(239,68,68,0.10)', alignItems:'center', justifyContent:'center', alignSelf:'flex-start' }}
                      >
                        <Ionicons name="trash-outline" size={13} color="#F87171" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>

            {/* Footer */}
            {aiStatus === 'ready' && (
              <View style={{ flexDirection:'row', justifyContent:'flex-end', gap:10, padding:20, paddingTop:12, borderTopWidth:1, borderTopColor:c.border }}>
                <TouchableOpacity onPress={() => { setShowAiImport(false); resetAiImport() }} style={{ paddingHorizontal:16, paddingVertical:10 }}>
                  <Text style={{ color:c.t2, fontSize:14 }}>{t(lang, 'common.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleAiImport}
                  disabled={aiCards.length === 0}
                  style={{ backgroundColor: c.accent, paddingHorizontal:18, paddingVertical:10, borderRadius:10, opacity: aiCards.length === 0 ? 0.4 : 1, flexDirection:'row', alignItems:'center', gap:6 }}
                >
                  <Ionicons name="sparkles" size={14} color="#fff" />
                  <Text style={{ color:'#fff', fontWeight:'700', fontSize:14 }}>{t(lang, 'aiImport.importCards', { count: aiCards.length })}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {toastMsg && <Toast text={toastMsg.text} type={toastMsg.type} />}
    </SafeAreaView>
  )
}
