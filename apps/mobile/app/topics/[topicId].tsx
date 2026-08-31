import { useCallback, useEffect, useState } from 'react'
import { View, Text, TouchableOpacity, TextInput, Alert, ActivityIndicator, Modal, FlatList } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { router, useLocalSearchParams } from 'expo-router'
import { useAppStore } from '@/store'
import { topicsApi } from '@/api/topics'
import { flashcardsApi } from '@/api/flashcards'
import { useRealtimeSync } from '@/hooks/useRealtimeSync'
import { useColors } from '@/lib/colors'
import { useToast } from '@/hooks/useToast'
import { Toast } from '@/components/Toast'
import type { Flashcard, User } from '@flashlearn/shared-types'

function masteryInfo(card: Flashcard) {
  const total = card.correctCount + card.wrongCount
  if (total === 0)               return { color: '#5A6070', label: 'New' }
  const err = card.wrongCount / total
  if (err > 0.5)                 return { color: '#F87171', label: 'Struggling' }
  if (err > 0.2)                 return { color: '#FCD34D', label: 'Learning' }
  if (card.reviewLevel >= 5)     return { color: '#818CF8', label: 'Mastered' }
  return                                { color: '#34D399', label: 'Good' }
}

export default function TopicDetail() {
  const { topicId } = useLocalSearchParams<{ topicId: string }>()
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

  const load = useCallback(async () => {
    if (!user || !topicId) return
    const isInitial = flashcards.length === 0 && !topicName
    try {
      if (isInitial) setLoading(true); setError(null)
      const [topic, cards] = await Promise.all([topicsApi.getById(topicId), flashcardsApi.getByTopic(topicId)])
      setTopicName(topic?.name ?? ''); setFlashcards(cards)
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load') }
    finally { if (isInitial) setLoading(false) }
  }, [user, topicId, flashcards.length, topicName])

  useEffect(() => { load() }, [load])
  useRealtimeSync(user?.id, ['flashcards'], load)

  const handleCreate = async () => {
    if (!user || !topicId || !formQ.trim() || !formA.trim()) return
    try {
      const q = formQ.trim()
      await flashcardsApi.create(user.id, topicId, q, formA.trim())
      setFormQ(''); setFormA(''); setShowCreate(false); await load()
      showToast(`Added: "${q.length > 40 ? q.slice(0, 40) + '…' : q}"`)
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to create'); showToast('Failed to create card', 'error') }
  }
  const handleUpdate = async () => {
    if (!editing || !formQ.trim() || !formA.trim()) return
    try {
      const q = formQ.trim()
      await flashcardsApi.update(editing.id, q, formA.trim())
      setEditing(null); setFormQ(''); setFormA(''); await load()
      showToast(`Updated: "${q.length > 40 ? q.slice(0, 40) + '…' : q}"`)
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to update'); showToast('Failed to update card', 'error') }
  }
  const handleDelete = (id: string) => {
    Alert.alert('Delete Card', 'Delete this flashcard? This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await flashcardsApi.delete(id); await load(); showToast('Card deleted') }
        catch (err) { setError(err instanceof Error ? err.message : 'Failed to delete'); showToast('Failed to delete card', 'error') }
      }},
    ])
  }

  if (!user) return null

  const inputStyle = {
    backgroundColor: c.elevated, borderColor: c.border, borderWidth: 1,
    borderRadius: 10, padding: 12, color: c.t1, fontSize: 14,
    textAlignVertical: 'top' as const,
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      {/* Header — gọn, không nút trên đầu */}
      <View style={{ padding: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.border, flexDirection:'row', alignItems:'center', gap:12 }}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={{
            width: 40, height: 40, borderRadius: 12,
            backgroundColor: c.surface, borderWidth:1, borderColor:c.border,
            alignItems:'center', justifyContent:'center',
          }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="chevron-back" size={20} color={c.t1} />
        </TouchableOpacity>
        <View style={{ flex: 1, flexDirection:'row', gap:10, alignItems:'center' }}>
          <View style={{ width:36, height:36, borderRadius:10, backgroundColor: c.accent+'14', alignItems:'center', justifyContent:'center', borderWidth:1, borderColor:c.accent+'1A' }}>
            <Ionicons name="folder-open" size={16} color={c.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: c.t1, letterSpacing: -0.3 }} numberOfLines={1}>{topicName || '…'}</Text>
            {!loading && <Text style={{ fontSize: 12, color: c.t3, marginTop: 1 }}>{flashcards.length} {flashcards.length === 1 ? 'card' : 'cards'}</Text>}
          </View>
        </View>
      </View>

      {error && (
        <View style={{ margin: 16, padding: 12, backgroundColor: c.errorMuted, borderRadius: 10 }}>
          <Text style={{ color: c.error, fontSize: 13 }}>{error}</Text>
        </View>
      )}

      {flashcards.length > 3 && (
        <View style={{ marginHorizontal: 16, marginBottom: 8, flexDirection:'row', alignItems:'center', gap:8, backgroundColor: c.surface, borderWidth:1, borderColor:c.border, borderRadius:10, paddingHorizontal:10, paddingVertical:8 }}>
          <Ionicons name="search" size={14} color={c.t3} />
          <TextInput value={search} onChangeText={setSearch} placeholder="Search cards…" placeholderTextColor={c.t3} style={{ flex:1, color: c.t1, fontSize:13, padding:0 }} />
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
            No cards yet. Tap + to create your first card.
          </Text>
        </View>
      ) : (() => {
        const filtered = flashcards.filter(c => !search || c.question.toLowerCase().includes(search.toLowerCase()) || c.answer.toLowerCase().includes(search.toLowerCase()))
        if (filtered.length === 0) return (
          <View style={{ flex:1, justifyContent:'center', alignItems:'center', padding:32 }}>
            <Ionicons name="search-outline" size={28} color={c.t3} style={{ marginBottom:10 }} />
            <Text style={{ color: c.t1, fontWeight:'600', fontSize:14 }}>No cards found</Text>
            <Text style={{ color: c.t3, fontSize:12, marginTop:4 }}>No card matches “{search}”</Text>
          </View>
        )
        return (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 96 + insets.bottom }}
          renderItem={({ item: card, index }) => (
            <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 18, marginBottom: 12 }}>
              <View style={{ flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginBottom: 12 }}>
                <View style={{ flexDirection:'row', alignItems:'center', gap:8 }}>
                  <View style={{ paddingHorizontal:8, paddingVertical:3, borderRadius:20, backgroundColor: c.elevated, borderWidth:1, borderColor:c.border }}>
                    <Text style={{ fontSize:10, fontWeight:'700', color:c.t3, letterSpacing:1 }}>#{String(index+1).padStart(2,'0')}</Text>
                  </View>
                  {(() => { const m = masteryInfo(card); return <View style={{ paddingHorizontal:7, paddingVertical:3, borderRadius:20, backgroundColor: m.color + '22' }}><Text style={{ fontSize:10, fontWeight:'700', color: m.color }}>{m.label}</Text></View> })()}
                </View>
                <View style={{ flexDirection:'row', gap:8 }}>
                  <TouchableOpacity onPress={() => { setEditing(card); setFormQ(card.question); setFormA(card.answer) }} hitSlop={{ top:8, bottom:8, left:8, right:8 }} style={{ width:32, height:32, borderRadius:9, backgroundColor: c.elevated, borderWidth:1, borderColor:c.border, alignItems:'center', justifyContent:'center' }}>
                    <Ionicons name="pencil" size={13} color={c.t2} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDelete(card.id)} hitSlop={{ top:8, bottom:8, left:8, right:8 }} style={{ width:32, height:32, borderRadius:9, backgroundColor: c.surface, borderWidth:1, borderColor:c.border, alignItems:'center', justifyContent:'center' }}>
                    <Ionicons name="trash-outline" size={13} color={c.error} />
                  </TouchableOpacity>
                </View>
              </View>
          <View style={{ alignItems:'center', gap:10, paddingVertical: 4 }}>
                <View style={{ alignItems:'center', gap:6 }}>
                  <Text style={{ fontSize:10, fontWeight:'700', color:c.accent, letterSpacing:1.2, textTransform:'uppercase' }}>Question</Text>
                  <Text style={{ fontSize:15, fontWeight:'600', color:c.t1, textAlign:'center', lineHeight:22 }}>{card.question}</Text>
                </View>
                <View style={{ width:28, height:1, backgroundColor:c.border, marginVertical:2 }} />
                <View style={{ alignItems:'center', gap:6 }}>
                  <Text style={{ fontSize:10, fontWeight:'700', color:c.t3, letterSpacing:1.2, textTransform:'uppercase' }}>Answer</Text>
                  <Text style={{ fontSize:13, color:c.t2, textAlign:'center', lineHeight:20 }}>{card.answer}</Text>
                </View>
              </View>
            </View>
          )}
        />
        )})()
      }

      {/* Create modal */}
      <Modal visible={showCreate} transparent animationType="fade" onRequestClose={() => setShowCreate(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 20, padding: 24, width: '100%' }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: c.t1, marginBottom: 16 }}>Add Flashcard</Text>
            <Text style={{ fontSize: 12, color: c.t2, marginBottom: 6 }}>Question</Text>
            <TextInput value={formQ} onChangeText={setFormQ} placeholder="What is…" placeholderTextColor={c.t3} multiline numberOfLines={3} style={[inputStyle, { minHeight: 76, marginBottom: 12 }]} autoFocus />
            <Text style={{ fontSize: 12, color: c.t2, marginBottom: 6 }}>Answer</Text>
            <TextInput value={formA} onChangeText={setFormA} placeholder="The answer is…" placeholderTextColor={c.t3} multiline numberOfLines={3} style={[inputStyle, { minHeight: 76, marginBottom: 16 }]} />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <TouchableOpacity onPress={() => setShowCreate(false)} style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
                <Text style={{ color: c.t2, fontSize: 14 }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCreate}
                disabled={!formQ.trim() || !formA.trim()}
                style={{ backgroundColor: c.accent, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, opacity: !formQ.trim() || !formA.trim() ? 0.4 : 1 }}
              >
                <Text style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>Add Card</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit modal */}
      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 20, padding: 24, width: '100%' }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: c.t1, marginBottom: 16 }}>Edit Flashcard</Text>
            <Text style={{ fontSize: 12, color: c.t2, marginBottom: 6 }}>Question</Text>
            <TextInput value={formQ} onChangeText={setFormQ} placeholderTextColor={c.t3} multiline numberOfLines={3} style={[inputStyle, { minHeight: 76, marginBottom: 12 }]} autoFocus />
            <Text style={{ fontSize: 12, color: c.t2, marginBottom: 6 }}>Answer</Text>
            <TextInput value={formA} onChangeText={setFormA} placeholderTextColor={c.t3} multiline numberOfLines={3} style={[inputStyle, { minHeight: 76, marginBottom: 16 }]} />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <TouchableOpacity onPress={() => setEditing(null)} style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
                <Text style={{ color: c.t2, fontSize: 14 }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleUpdate}
                disabled={!formQ.trim() || !formA.trim()}
                style={{ backgroundColor: c.accent, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, opacity: !formQ.trim() || !formA.trim() ? 0.4 : 1 }}
              >
                <Text style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Bottom bar — thumb zone: Back + Study + Add */}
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
        {/* Study — primary, rộng, dễ bấm bằng ngón cái */}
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
          <Text style={{ color: flashcards.length > 0 ? '#fff' : c.t3, fontWeight:'700', fontSize:14 }}>Study {flashcards.length > 0 ? `· ${flashcards.length}` : ''}</Text>
        </TouchableOpacity>

        {/* Add — nổi hơn, không mờ */}
        <TouchableOpacity
          onPress={() => { setFormQ(''); setFormA(''); setShowCreate(true) }}
          activeOpacity={0.85}
          style={{
            width: 48, height: 48, borderRadius: 12,
            backgroundColor: flashcards.length === 0 ? c.accent : c.accentMuted,
            borderWidth:1, borderColor: flashcards.length === 0 ? c.accent : c.accent+'22',
            alignItems:'center', justifyContent:'center',
            shadowColor: flashcards.length === 0 ? c.accent : 'transparent',
            shadowOpacity: flashcards.length === 0 ? 0.25 : 0,
            shadowRadius: 8,
            elevation: flashcards.length === 0 ? 4 : 0,
          }}
        >
          <Ionicons name="add" size={22} color={flashcards.length === 0 ? '#fff' : c.accent} />
        </TouchableOpacity>
      </View>
      {toastMsg && <Toast text={toastMsg.text} type={toastMsg.type} />}
    </SafeAreaView>
  )
}
