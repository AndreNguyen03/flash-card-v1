import { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text, TouchableOpacity, TextInput, Alert, ActivityIndicator, Modal, FlatList, Animated, PanResponder, RefreshControl, ScrollView } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import * as DocumentPicker from 'expo-document-picker'
import * as FileSystem from 'expo-file-system'
import { useAppStore } from '@/store'
import { topicsApi } from '@/api/topics'
import { flashcardsApi } from '@/api/flashcards'
import { useRealtimeSync } from '@/hooks/useRealtimeSync'
import { useColors } from '@/lib/colors'
import { useToast } from '@/hooks/useToast'
import { Toast } from '@/components/Toast'
import { supabase } from '@/lib/supabase'
import { t, chunkNormalizedText, normalizeText } from '@flashlearn/shared-utils'
import type { Topic, User } from '@flashlearn/shared-types'

const MOBILE_SUPPORTED_TEXT_EXTS = ['txt', 'md', 'csv', 'json']
interface AiCard { id: string; question: string; answer: string }
type AiStatus = 'idle' | 'picking' | 'generating' | 'ready' | 'importing' | 'error'
function nameFromFile(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, '')
  return base.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 80)
}
function nameFromText(text: string): string {
  const first = text.split(/\r?\n/).find((l) => l.trim())?.trim() ?? ''
  return first.slice(0, 80)
}
function SwipeableRow({ children, onDelete, c }: { children: React.ReactNode; onDelete: () => void; c: any }) {
  const translateX = useRef(new Animated.Value(0)).current
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dy) < 30,
      onPanResponderMove: (_, g) => { if (g.dx < 0) translateX.setValue(Math.max(g.dx, -110)) },
      onPanResponderRelease: (_, g) => {
        if (g.dx < -60) Animated.spring(translateX, { toValue: -88, useNativeDriver: true }).start()
        else Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start()
      },
    })
  ).current
  return (
    <View style={{ marginBottom: 10, overflow: 'hidden', borderRadius: 16 }}>
      <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 100, backgroundColor: '#EF4444', justifyContent: 'center', alignItems: 'center', borderRadius: 16 }}>
        <TouchableOpacity onPress={onDelete} style={{ padding: 16 }}><Ionicons name="trash" size={20} color="#fff" /></TouchableOpacity>
      </View>
      <Animated.View {...panResponder.panHandlers} style={{ transform: [{ translateX }], backgroundColor: c.surface }}>{children}</Animated.View>
    </View>
  )
}

export default function Topics() {
  const lang = useAppStore((s: any) => s.language) as 'vi'|'en'
  const user = useAppStore((s: { user: User | null }) => s.user)
  const c    = useColors()
  const insets = useSafeAreaInsets()
  const { toast: toastMsg, show: showToast } = useToast()

  const [topics, setTopics]           = useState<Topic[]>([])
  const [cardCounts, setCardCounts]   = useState<Record<string, number>>({})
  const [masteredCounts, setMasteredCounts] = useState<Record<string, number>>({})
  const [loading, setLoading]         = useState(true)
  const [error, setError]         = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [editing, setEditing]     = useState<Topic | null>(null)
  const [formName, setFormName]   = useState('')
  const [search, setSearch]       = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const firstLoad = useRef(true)

  // AI Import — new topic flow (like desktop)
  const [showAiImport, setShowAiImport] = useState(false)
  const [aiTab, setAiTab] = useState<'file' | 'text'>('file')
  const [aiStatus, setAiStatus] = useState<AiStatus>('idle')
  const [aiStatusMsg, setAiStatusMsg] = useState('')
  const [aiRawText, setAiRawText] = useState('')
  const [aiCards, setAiCards] = useState<AiCard[]>([])
  const [aiTopicName, setAiTopicName] = useState('')
  const cancelledRef = useRef(false)

  const load = useCallback(async () => {
    if (!user) return
    try {
      if (firstLoad.current) setLoading(true)
      const data = await topicsApi.getAll(user.id)
      const topicIds = data.map((tt) => tt.id)
      const [counts, mastered] = await Promise.all([
        flashcardsApi.getCountsByTopics(topicIds),
        flashcardsApi.getMasteredCountsByTopics(topicIds),
      ])
      // Batch together to avoid 0 → real flash
      setTopics(data)
      setCardCounts(counts)
      setMasteredCounts(mastered)
    } catch (err) { setError(err instanceof Error ? err.message : t(lang, 'common.failedLoad')) }
    finally { setLoading(false); firstLoad.current = false }
  }, [user, lang])

  useEffect(() => { if (user) load() }, [user, load])
  useRealtimeSync(user?.id, ['topics', 'flashcards'], load)

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    try { await load() } finally { setRefreshing(false) }
  }, [load])

  const generateAiCards = useCallback(async (text: string, suggestedName?: string) => {
    const cleaned = normalizeText(text, lang)
    if (!cleaned.trim()) return
    cancelledRef.current = false
    setAiStatus('generating')
    setAiStatusMsg(t(lang, 'aiImport.generating'))
    if (suggestedName) setAiTopicName(normalizeText(suggestedName, lang).slice(0,80))
    const chunks = chunkNormalizedText(cleaned, lang)
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 60_000))
    try {
      const result: any = await Promise.race([
        supabase.functions.invoke('generate-cards', { body: { chunks, language: lang } }),
        timeout,
      ])
      if (cancelledRef.current) return
      const data = result.data as any
      const invokeError = result.error as any
      if (invokeError || data?.error) {
        const rawMsg = (data as any)?.error ?? (data as any)?.message ?? invokeError?.message ?? t(lang, 'aiImport.generationFailed')
        const statusCode = (invokeError as any)?.context?.status ?? (data as any)?.status
        const isRateLimited = rawMsg.includes('RATE_LIMITED') || statusCode === 429 || (data as any)?.error === 'RATE_LIMITED'
        const isInsufficient =
          rawMsg.includes('INSUFFICIENT_CREDIT') ||
          statusCode === 402 ||
          (data as any)?.error === 'INSUFFICIENT_CREDIT'
        setAiStatus('error')
        if (isRateLimited) {
          setAiStatusMsg((data as any)?.message ?? t(lang, 'aiImport.errorRateLimit'))
        } else if (isInsufficient) {
          const bal = (data as any)?.balance ?? ''
          const req = (data as any)?.required ?? ''
          setAiStatusMsg(t(lang, 'aiImport.errorInsufficient', { balance: String(bal), required: String(req) }))
        } else {
          setAiStatusMsg(rawMsg)
        }
        return
      }
      const cards: AiCard[] = ((data?.cards ?? []) as { question: string; answer: string }[]).map(
        (cc, i) => ({ id: String(i), question: normalizeText(cc.question, lang), answer: normalizeText(cc.answer, lang) }),
      )
      if (cards.length === 0) { setAiStatus('error'); setAiStatusMsg(t(lang, 'aiImport.noCards')); return }
      setAiCards(cards); setAiStatus('ready')
    } catch (err) {
      if (cancelledRef.current) return
      const isTimeout = err instanceof Error && err.message === 'TIMEOUT'
      setAiStatus('error')
      setAiStatusMsg(isTimeout ? t(lang, 'aiImport.errorTimeout') : (err instanceof Error ? err.message : t(lang, 'aiImport.generationFailed')))
    }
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
      if (!text.trim()) { setAiStatus('error'); setAiStatusMsg(t(lang, 'aiImport.noCardsDesc')); return }
      const cleaned = normalizeText(text, lang)
      if (!cleaned.trim()) { setAiStatus('error'); setAiStatusMsg(t(lang, 'aiImport.noCardsDesc')); return }
      await generateAiCards(cleaned, nameFromFile(name))
    } catch (err) {
      setAiStatus('error'); setAiStatusMsg(err instanceof Error ? err.message : t(lang, 'aiImport.failedRead'))
    }
  }, [generateAiCards, lang])

  const handleAiImport = async () => {
    if (!user || aiCards.length === 0 || aiStatus === 'importing') return
    if (!aiTopicName.trim()) { showToast(t(lang, 'aiImport.topicRequired'), 'error'); return }
    setAiStatus('importing')
    try {
      const normalizedName = normalizeText(aiTopicName.trim(), lang)
      const newTopic = await topicsApi.create(user.id, normalizedName)
      const normalizedCards = aiCards.map(cc => ({ question: normalizeText(cc.question, lang), answer: normalizeText(cc.answer, lang) }))
      await flashcardsApi.bulkCreate(user.id, newTopic.id, normalizedCards)
      showToast(t(lang, 'topics.created'))
      setShowAiImport(false); setAiCards([]); setAiStatus('idle'); setAiRawText(''); setAiTopicName('')
      await load()
      router.push(`/topics/${newTopic.id}`)
    } catch (err) {
      setAiStatus('ready'); showToast(err instanceof Error ? err.message : t(lang, 'aiImport.importFailed'), 'error')
    }
  }

  const resetAiImport = () => { cancelledRef.current = true; setAiStatus('idle'); setAiCards([]); setAiStatusMsg(''); setAiRawText(''); setAiTopicName('') }
  const handleAiCancel = () => { cancelledRef.current = true; setAiStatus('idle'); setAiStatusMsg('') }

  const handleCreate = async () => {
    if (!user || !formName.trim() || submitting) return
    setSubmitting(true)
    try { await topicsApi.create(user.id, normalizeText(formName.trim(), lang)); setFormName(''); setShowCreate(false); await load(); showToast(t(lang, 'topics.created')) }
    catch (err) { setError(err instanceof Error ? err.message : t(lang, 'common.failedCreate')); showToast(t(lang, 'topics.createFailed'), 'error') }
    finally { setSubmitting(false) }
  }
  const handleUpdate = async () => {
    if (!editing || !formName.trim() || submitting) return
    setSubmitting(true)
    try { await topicsApi.update(editing.id, normalizeText(formName.trim(), lang)); setEditing(null); setFormName(''); await load(); showToast(t(lang, 'topics.updated')) }
    catch (err) { setError(err instanceof Error ? err.message : t(lang, 'common.failedUpdate')); showToast(t(lang, 'topics.updateFailed'), 'error') }
    finally { setSubmitting(false) }
  }
  const handleDelete = (topic: Topic) => {
    Alert.alert(t(lang, 'common.delete'), t(lang, 'common.confirmDelete', { name: topic.name }), [
      { text: t(lang, 'common.cancel'), style: 'cancel' },
      { text: t(lang, 'common.delete'), style: 'destructive', onPress: async () => {
        try { await topicsApi.delete(topic.id); await load(); showToast(t(lang, 'topics.deleted')) }
        catch (err) { setError(err instanceof Error ? err.message : t(lang, 'common.failedDelete')); showToast(t(lang, 'topics.deleteFailed'), 'error') }
      }},
    ])
  }

  const filtered = topics.filter(tt => tt.name.toLowerCase().includes(search.toLowerCase()))

  if (!user) return null

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      {/* Header */}
      <View style={{ padding: 20, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.border }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <View style={{ flexDirection:'row', alignItems:'center', gap:10 }}>
            <View style={{ width:32, height:32, borderRadius:9, backgroundColor: c.accent+'14', alignItems:'center', justifyContent:'center', borderWidth:1, borderColor:c.accent+'1A' }}>
              <Ionicons name="library" size={16} color={c.accent} />
            </View>
            <View>
              <Text style={{ fontSize: 22, fontWeight: '700', color: c.t1, letterSpacing: -0.5 }}>{t(lang, 'topics.title')}</Text>
              <Text style={{ fontSize: 12, color: c.t3, marginTop: 1 }}>
                {!loading ? `${filtered.length}/${topics.length} ${topics.length === 1 ? t(lang, 'common.topic') : t(lang, 'common.topics')}` : ''}
              </Text>
            </View>
          </View>
          <View style={{ paddingHorizontal:10, paddingVertical:6, borderRadius:8, backgroundColor: c.elevated, borderWidth:1, borderColor: c.border }}>
            <Text style={{ color: c.t3, fontSize: 11, fontWeight:'600' }}>{t(lang, 'topics.cardCount', { count: topics.length })}</Text>
          </View>
        </View>
        {/* Quick actions */}
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: topics.length > 3 ? 10 : 0 }}>
          {([
            { label: t(lang, 'topics.filterDue'), path: '/study/due', color: c.accent, icon: 'time' as const },
            { label: t(lang, 'nav.mixed'), path: '/study/mixed', color: '#8B5CF6', icon: 'shuffle' as const },
            { label: t(lang, 'topics.filterWeak'), path: '/study/weak', color: c.error, icon: 'flame' as const },
          ] as const).map(({ label, path, color, icon }) => (
            <TouchableOpacity
              key={path}
              onPress={() => router.push(path)}
              style={{ flex: 1, backgroundColor: color + '14', paddingVertical: 8, borderRadius: 8, alignItems: 'center', flexDirection:'row', justifyContent:'center', gap:5, borderWidth:1, borderColor: color+'1A' }}
            >
              <Ionicons name={icon} size={12} color={color} />
              <Text style={{ color, fontWeight: '600', fontSize: 12 }}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {topics.length > 3 && (
          <View style={{ flexDirection:'row', alignItems:'center', gap:8, backgroundColor: c.surface, borderWidth:1, borderColor:c.border, borderRadius:10, paddingHorizontal:10, paddingVertical:8 }}>
            <Ionicons name="search" size={14} color={c.t3} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={t(lang, 'topics.searchPlaceholder')}
              placeholderTextColor={c.t3}
              style={{ flex:1, color: c.t1, fontSize:13, padding:0 }}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top:8, bottom:8, left:8, right:8 }}>
                <Ionicons name="close-circle" size={16} color={c.t3} />
              </TouchableOpacity>
            )}
          </View>
        )}
        <TouchableOpacity onPress={() => router.push('/search')} style={{ flexDirection:'row', alignItems:'center', gap:6, marginTop:10, alignSelf:'flex-start', paddingHorizontal:10, paddingVertical:6, borderRadius:8, backgroundColor: c.surface, borderWidth:1, borderColor:c.border }}>
          <Ionicons name="search" size={12} color={c.accent} />
          <Text style={{ color:c.accent, fontSize:12, fontWeight:'600' }}>{t(lang, 'topics.searchAllCards')}</Text>
          <Ionicons name="chevron-forward" size={12} color={c.accent} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => { resetAiImport(); setShowAiImport(true) }} style={{ flexDirection:'row', alignItems:'center', gap:6, marginTop:10, alignSelf:'flex-start', paddingHorizontal:12, paddingVertical:8, borderRadius:10, backgroundColor: c.accent+'14', borderWidth:1, borderColor: c.accent+'30' }}>
          <Ionicons name="sparkles" size={14} color={c.accent} />
          <Text style={{ color:c.accent, fontSize:12, fontWeight:'700' }}>{t(lang, 'aiImport.titleNew')}</Text>
        </TouchableOpacity>
      </View>

      {error && (
        <View style={{ margin: 16, padding: 12, backgroundColor: c.errorMuted, borderRadius: 10 }}>
          <Text style={{ color: c.error, fontSize: 13 }}>{error}</Text>
        </View>
      )}

      {loading ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color={c.accent} />
        </View>
      ) : topics.length === 0 ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 }}>
          <View style={{ width:64, height:64, borderRadius:16, backgroundColor: c.elevated, borderWidth:1, borderColor:c.border, alignItems:'center', justifyContent:'center', marginBottom:12 }}>
            <Ionicons name="library-outline" size={28} color={c.t3} />
          </View>
          <Text style={{ color: c.t1, fontSize: 16, fontWeight:'700', textAlign: 'center' }}>{t(lang, 'topics.noTopics')}</Text>
          <Text style={{ color: c.t2, fontSize: 13, textAlign: 'center', marginTop:6, lineHeight:18 }}>
            {t(lang, 'topics.noTopicsDescShort')}
          </Text>
          <View style={{ flexDirection:'row', gap:10, marginTop:16 }}>
            <TouchableOpacity onPress={() => { resetAiImport(); setShowAiImport(true) }} style={{ backgroundColor: c.accent, paddingHorizontal:18, paddingVertical:11, borderRadius:12, flexDirection:'row', alignItems:'center', gap:6 }}>
              <Ionicons name="sparkles" size={16} color="#fff" />
              <Text style={{ color:'#fff', fontWeight:'700', fontSize:13 }}>{t(lang, 'topics.aiImport')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { setFormName(''); setShowCreate(true) }} style={{ backgroundColor: c.surface, borderWidth:1, borderColor:c.border, paddingHorizontal:18, paddingVertical:11, borderRadius:12 }}>
              <Text style={{ color:c.t1, fontWeight:'600', fontSize:13 }}>{t(lang, 'common.create')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : filtered.length === 0 ? (
        <View style={{ flex:1, justifyContent:'center', alignItems:'center', padding:32 }}>
          <Ionicons name="search-outline" size={28} color={c.t3} style={{ marginBottom:10 }} />
          <Text style={{ color: c.t1, fontWeight:'600', fontSize:14 }}>{t(lang, 'topics.noFound')}</Text>
          <Text style={{ color: c.t3, fontSize:12, marginTop:4 }}>{t(lang, 'topics.noMatch', { query: search })}</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 96 + insets.bottom }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} />}
          renderItem={({ item: topic }) => {
            const count    = cardCounts[topic.id] ?? 0
            const mastered = masteredCounts[topic.id] ?? 0
            const progress = count > 0 ? mastered / count : 0
            return (
              <SwipeableRow c={c} onDelete={() => handleDelete(topic)}>
              <TouchableOpacity
                onPress={() => router.push(`/topics/${topic.id}`)}
                style={{
                  backgroundColor: c.surface, borderColor: c.border, borderWidth: 1,
                  borderRadius: 16, padding: 16,
                }}
                activeOpacity={0.75}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ flexDirection:'row', gap:10, flex:1 }}>
                    <View style={{ width:36, height:36, borderRadius:10, backgroundColor: c.elevated, borderWidth:1, borderColor:c.border, alignItems:'center', justifyContent:'center' }}>
                      <Ionicons name="folder-open" size={16} color={c.t2} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 15, fontWeight: '600', color: c.t1 }}>{topic.name}</Text>
                      <Text style={{ fontSize: 12, color: c.t3, marginTop: 3 }}>
                        {t(lang, 'topics.cardCount', { count })}
                        {count > 0 ? ` · ${t(lang, 'topics.masteredCount', { count: mastered })}` : ''}
                      </Text>
                      {count > 0 && (
                        <View style={{ height: 3, borderRadius: 2, backgroundColor: c.border, marginTop: 8, overflow: 'hidden' }}>
                          <View style={{ height: 3, borderRadius: 2, backgroundColor: '#34D399', width: `${progress * 100}%` as any }} />
                        </View>
                      )}
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8, marginLeft: 8, alignItems:'center' }}>
                    {count > 0 && (
                      <TouchableOpacity
                        onPress={(e) => { e.stopPropagation(); router.push(`/study/${topic.id}`) }}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: c.accent, alignItems:'center', justifyContent:'center' }}
                      >
                        <Ionicons name="play" size={14} color="#fff" />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      onPress={(e) => { e.stopPropagation(); setEditing(topic); setFormName(topic.name) }}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: c.elevated, borderWidth:1, borderColor:c.border, alignItems:'center', justifyContent:'center' }}
                    >
                      <Ionicons name="pencil" size={13} color={c.t2} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={(e) => { e.stopPropagation(); handleDelete(topic) }}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: c.surface, borderWidth:1, borderColor:c.border, alignItems:'center', justifyContent:'center' }}
                    >
                      <Ionicons name="trash-outline" size={13} color={c.error} />
                    </TouchableOpacity>
                  </View>
                </View>
                <Text style={{ fontSize:10, color:c.t3, marginTop:8, textAlign:'right' }}>{t(lang, 'topicDetail.swipeToDelete')}</Text>
              </TouchableOpacity>
              </SwipeableRow>
            )
          }}
        />
      )}

      {/* Create modal */}
      <Modal visible={showCreate} transparent animationType="fade" onRequestClose={() => setShowCreate(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 20, padding: 24, width: '100%' }}>
            <View style={{ flexDirection:'row', alignItems:'center', gap:8, marginBottom:14 }}>
              <Ionicons name="add-circle" size={18} color={c.accent} />
              <Text style={{ fontSize: 16, fontWeight: '600', color: c.t1 }}>{t(lang, 'topics.newTopic')}</Text>
            </View>
            <TextInput
              value={formName}
              onChangeText={setFormName}
              placeholder={t(lang, 'aiImport.topicPlaceholder')}
              placeholderTextColor={c.t3}
              autoFocus
              style={{ backgroundColor: c.elevated, borderColor: c.border, borderWidth: 1, borderRadius: 10, padding: 12, color: c.t1, fontSize: 14, marginBottom: 16 }}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <TouchableOpacity onPress={() => setShowCreate(false)} style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
                <Text style={{ color: c.t2, fontSize: 14 }}>{t(lang, 'common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleCreate} disabled={submitting || !formName.trim()} style={{ backgroundColor: c.accent, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, opacity: submitting || !formName.trim() ? 0.5 : 1 }}>
                <Text style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>{submitting ? t(lang, 'common.creating') : t(lang, 'common.create')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit modal */}
      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 20, padding: 24, width: '100%' }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: c.t1, marginBottom: 16 }}>{t(lang, 'common.edit')}</Text>
            <TextInput
              value={formName}
              onChangeText={setFormName}
              placeholderTextColor={c.t3}
              autoFocus
              style={{ backgroundColor: c.elevated, borderColor: c.border, borderWidth: 1, borderRadius: 10, padding: 12, color: c.t1, fontSize: 14, marginBottom: 16 }}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <TouchableOpacity onPress={() => setEditing(null)} style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
                <Text style={{ color: c.t2, fontSize: 14 }}>{t(lang, 'common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleUpdate} disabled={submitting || !formName.trim()} style={{ backgroundColor: c.accent, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, opacity: submitting || !formName.trim() ? 0.5 : 1 }}>
                <Text style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>{submitting ? t(lang, 'common.saving') : t(lang, 'common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* AI Import modal — new topic */}
      <Modal visible={showAiImport} transparent animationType="fade" onRequestClose={() => { if (aiStatus !== 'generating' && aiStatus !== 'importing' && aiStatus !== 'picking') { setShowAiImport(false); resetAiImport() } }}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 20, width: '100%', maxHeight: '88%', overflow: 'hidden' }}>
            <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', padding: 20, paddingBottom: 12 }}>
              <View style={{ flexDirection:'row', alignItems:'center', gap:8 }}>
                <Ionicons name="sparkles" size={16} color={c.accent} />
                <Text style={{ fontSize:16, fontWeight:'700', color:c.t1 }}>{t(lang, 'aiImport.titleNew')}</Text>
              </View>
              <TouchableOpacity onPress={() => { setShowAiImport(false); resetAiImport() }} disabled={aiStatus === 'generating' || aiStatus === 'importing'} hitSlop={{ top:10, bottom:10, left:10, right:10 }}>
                <Ionicons name="close" size={20} color={c.t2} />
              </TouchableOpacity>
            </View>
            {(aiStatus === 'idle' || aiStatus === 'error') && (
              <View style={{ flexDirection:'row', marginHorizontal:20, marginBottom:12, backgroundColor: c.elevated, borderRadius:12, padding:4, gap:4 }}>
                {(['file', 'text'] as const).map((tt) => (
                  <TouchableOpacity key={tt} onPress={() => { setAiTab(tt); setAiStatus('idle'); setAiStatusMsg('') }} style={{ flex:1, flexDirection:'row', alignItems:'center', justifyContent:'center', gap:6, paddingVertical:8, borderRadius:10, backgroundColor: aiTab === tt ? c.surface : 'transparent' }}>
                    <Ionicons name={tt === 'file' ? 'document-outline' : 'text'} size={14} color={aiTab === tt ? c.t1 : c.t3} />
                    <Text style={{ fontSize:13, fontWeight:'600', color: aiTab === tt ? c.t1 : c.t3 }}>{tt === 'file' ? t(lang, 'aiImport.file') : t(lang, 'aiImport.text')}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ padding: 20, paddingTop: 0 }}>
              {(aiStatus === 'idle' || aiStatus === 'error') && aiTab === 'file' && (
                <View style={{ gap:12 }}>
                  <Text style={{ fontSize:12, color:c.t2 }}>{t(lang, 'aiImport.supportMobile')}</Text>
                  <TouchableOpacity onPress={handleAiFilePick} style={{ borderWidth:2, borderColor: c.accent+'40', borderStyle:'dashed', borderRadius:14, padding:28, alignItems:'center', gap:10, backgroundColor: c.elevated }}>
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
              {(aiStatus === 'idle' || aiStatus === 'error') && aiTab === 'text' && (
                <View style={{ gap:12 }}>
                  <Text style={{ fontSize:12, color:c.t2 }}>{t(lang, 'aiImport.textDesc')}</Text>
                  <TextInput value={aiRawText} onChangeText={setAiRawText} placeholder={t(lang, 'aiImport.pastePlaceholder')} placeholderTextColor={c.t3} multiline style={{ backgroundColor: c.elevated, borderColor: c.border, borderWidth:1, borderRadius:10, padding:12, color:c.t1, fontSize:13, minHeight:120, textAlignVertical:'top' }} autoFocus />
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
                  <TouchableOpacity onPress={() => generateAiCards(aiRawText, nameFromText(aiRawText))} disabled={!aiRawText.trim()} style={{ backgroundColor: c.accent, borderRadius:12, padding:14, alignItems:'center', opacity: aiRawText.trim() ? 1 : 0.4 }}>
                    <Text style={{ color:'#fff', fontWeight:'700', fontSize:14 }}>{t(lang, 'aiImport.generate')}</Text>
                  </TouchableOpacity>
                </View>
              )}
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
              {aiStatus === 'ready' && (
                <View style={{ gap:10 }}>
                  <Text style={{ fontSize:12, color:c.t2, fontWeight:'600', marginBottom:2 }}>{t(lang, 'aiImport.topicName')}</Text>
                  <TextInput value={aiTopicName} onChangeText={setAiTopicName} placeholder={t(lang, 'aiImport.topicPlaceholder')} placeholderTextColor={c.t3} style={{ backgroundColor: c.elevated, borderColor: c.border, borderWidth:1, borderRadius:10, padding:12, color:c.t1, fontSize:13, marginBottom:8 }} />
                  <Text style={{ fontSize:12, color:c.t2, fontWeight:'600' }}>{t(lang, 'aiImport.previewShort', { count: aiCards.length })}</Text>
                  {aiCards.map((card) => (
                    <View key={card.id} style={{ flexDirection:'row', gap:10, backgroundColor: c.elevated, borderRadius:12, padding:12, borderWidth:1, borderColor:c.border }}>
                      <View style={{ flex:1, gap:4 }}>
                        <Text style={{ fontSize:12, fontWeight:'700', color:c.t1 }} numberOfLines={2}>{card.question}</Text>
                        <Text style={{ fontSize:11, color:c.t2, lineHeight:16 }} numberOfLines={3}>{card.answer}</Text>
                      </View>
                      <TouchableOpacity onPress={() => setAiCards(prev => prev.filter(x => x.id !== card.id))} hitSlop={{ top:8, bottom:8, left:8, right:8 }} style={{ width:26, height:26, borderRadius:8, backgroundColor:'rgba(239,68,68,0.10)', alignItems:'center', justifyContent:'center', alignSelf:'flex-start' }}>
                        <Ionicons name="trash-outline" size={13} color="#F87171" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
            {aiStatus === 'ready' && (
              <View style={{ flexDirection:'row', justifyContent:'flex-end', gap:10, padding:20, paddingTop:12, borderTopWidth:1, borderTopColor:c.border }}>
                <TouchableOpacity onPress={() => { setShowAiImport(false); resetAiImport() }} style={{ paddingHorizontal:16, paddingVertical:10 }}>
                  <Text style={{ color:c.t2, fontSize:14 }}>{t(lang, 'common.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleAiImport} disabled={aiCards.length === 0 || !aiTopicName.trim()} style={{ backgroundColor: c.accent, paddingHorizontal:18, paddingVertical:10, borderRadius:10, opacity: aiCards.length === 0 || !aiTopicName.trim() ? 0.4 : 1, flexDirection:'row', alignItems:'center', gap:6 }}>
                  <Ionicons name="sparkles" size={14} color="#fff" />
                  <Text style={{ color:'#fff', fontWeight:'700', fontSize:14 }}>{t(lang, 'aiImport.createTopic', { count: aiCards.length })}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* FAB — подня lên trên navigation bar + gesture */}
      <TouchableOpacity
        onPress={() => { setFormName(''); setShowCreate(true) }}
        activeOpacity={0.85}
        style={{
          position: 'absolute',
          right: 16,
          bottom: 16 + insets.bottom,
          backgroundColor: c.accent,
          width: 56,
          height: 56,
          borderRadius: 16,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: c.accent,
          shadowOpacity: 0.35,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        }}
      >
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>
      {toastMsg && <Toast text={toastMsg.text} type={toastMsg.type} />}
    </SafeAreaView>
  )
}
