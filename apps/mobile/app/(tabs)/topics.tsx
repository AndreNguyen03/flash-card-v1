import { useCallback, useEffect, useState } from 'react'
import { View, Text, TouchableOpacity, TextInput, Alert, ActivityIndicator, Modal, FlatList } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import { useAppStore } from '@/store'
import { topicsApi } from '@/api/topics'
import { flashcardsApi } from '@/api/flashcards'
import { useRealtimeSync } from '@/hooks/useRealtimeSync'
import { useColors } from '@/lib/colors'
import { useToast } from '@/hooks/useToast'
import { Toast } from '@/components/Toast'
import type { Topic, User } from '@flashlearn/shared-types'

export default function Topics() {
  const user = useAppStore((s: { user: User | null }) => s.user)
  const c    = useColors()
  const insets = useSafeAreaInsets()
  const { toast: toastMsg, show: showToast } = useToast()

  const [topics, setTopics]       = useState<Topic[]>([])
  const [cardCounts, setCardCounts] = useState<Record<string, number>>({})
  const [loading, setLoading]     = useState(true)
  const [error, setError]         = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [editing, setEditing]     = useState<Topic | null>(null)
  const [formName, setFormName]   = useState('')
  const [search, setSearch]       = useState('')

  const load = useCallback(async () => {
    if (!user) return
    const isInitial = topics.length === 0
    try {
      if (isInitial) setLoading(true)
      const data = await topicsApi.getAll(user.id)
      setTopics(data)
      setCardCounts(await flashcardsApi.getCountsByTopics(data.map((t) => t.id)))
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load') }
    finally { if (isInitial) setLoading(false) }
  }, [user, topics.length])

  useEffect(() => { if (user) load() }, [user, load])
  useRealtimeSync(user?.id, ['topics', 'flashcards'], load)

  const handleCreate = async () => {
    if (!user || !formName.trim()) return
    try { await topicsApi.create(user.id, formName.trim()); setFormName(''); setShowCreate(false); await load(); showToast('Topic created') }
    catch (err) { setError(err instanceof Error ? err.message : 'Failed to create'); showToast('Failed to create topic', 'error') }
  }
  const handleUpdate = async () => {
    if (!editing || !formName.trim()) return
    try { await topicsApi.update(editing.id, formName.trim()); setEditing(null); setFormName(''); await load(); showToast('Topic updated') }
    catch (err) { setError(err instanceof Error ? err.message : 'Failed to update'); showToast('Failed to update topic', 'error') }
  }
  const handleDelete = (topic: Topic) => {
    Alert.alert('Delete Topic', `Delete "${topic.name}"? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await topicsApi.delete(topic.id); await load(); showToast('Topic deleted') }
        catch (err) { setError(err instanceof Error ? err.message : 'Failed to delete'); showToast('Failed to delete topic', 'error') }
      }},
    ])
  }

  const filtered = topics.filter(t => t.name.toLowerCase().includes(search.toLowerCase()))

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
              <Text style={{ fontSize: 22, fontWeight: '700', color: c.t1, letterSpacing: -0.5 }}>Topics</Text>
              <Text style={{ fontSize: 12, color: c.t3, marginTop: 1 }}>
                {!loading ? `${filtered.length}/${topics.length} ${topics.length === 1 ? 'topic' : 'topics'}` : ''}
              </Text>
            </View>
          </View>
          <View style={{ paddingHorizontal:10, paddingVertical:6, borderRadius:8, backgroundColor: c.elevated, borderWidth:1, borderColor: c.border }}>
            <Text style={{ color: c.t3, fontSize: 11, fontWeight:'600' }}>{topics.length} topics</Text>
          </View>
        </View>
        {/* Quick actions */}
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: topics.length > 3 ? 10 : 0 }}>
          {([
            { label: 'Due', path: '/study/due', color: c.accent, icon: 'time' as const },
            { label: 'Mixed', path: '/study/mixed', color: '#8B5CF6', icon: 'shuffle' as const },
            { label: 'Weak', path: '/study/weak', color: c.error, icon: 'flame' as const },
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
              placeholder="Search topics…"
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
          <Text style={{ color: c.t2, fontSize: 14, textAlign: 'center' }}>
            No topics yet. Tap "New" to get started.
          </Text>
        </View>
      ) : filtered.length === 0 ? (
        <View style={{ flex:1, justifyContent:'center', alignItems:'center', padding:32 }}>
          <Ionicons name="search-outline" size={28} color={c.t3} style={{ marginBottom:10 }} />
          <Text style={{ color: c.t1, fontWeight:'600', fontSize:14 }}>No topics found</Text>
          <Text style={{ color: c.t3, fontSize:12, marginTop:4 }}>No topic matches “{search}”</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 96 + insets.bottom }}
          renderItem={({ item: topic }) => {
            const count = cardCounts[topic.id] ?? 0
            return (
              <TouchableOpacity
                onPress={() => router.push(`/topics/${topic.id}`)}
                style={{
                  backgroundColor: c.surface, borderColor: c.border, borderWidth: 1,
                  borderRadius: 16, padding: 16, marginBottom: 10,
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
                        {count} {count === 1 ? 'card' : 'cards'}
                      </Text>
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
              </TouchableOpacity>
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
              <Text style={{ fontSize: 16, fontWeight: '600', color: c.t1 }}>New Topic</Text>
            </View>
            <TextInput
              value={formName}
              onChangeText={setFormName}
              placeholder="Topic name"
              placeholderTextColor={c.t3}
              autoFocus
              style={{ backgroundColor: c.elevated, borderColor: c.border, borderWidth: 1, borderRadius: 10, padding: 12, color: c.t1, fontSize: 14, marginBottom: 16 }}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <TouchableOpacity onPress={() => setShowCreate(false)} style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
                <Text style={{ color: c.t2, fontSize: 14 }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleCreate} style={{ backgroundColor: c.accent, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 }}>
                <Text style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>Create</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit modal */}
      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 20, padding: 24, width: '100%' }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: c.t1, marginBottom: 16 }}>Edit Topic</Text>
            <TextInput
              value={formName}
              onChangeText={setFormName}
              placeholderTextColor={c.t3}
              autoFocus
              style={{ backgroundColor: c.elevated, borderColor: c.border, borderWidth: 1, borderRadius: 10, padding: 12, color: c.t1, fontSize: 14, marginBottom: 16 }}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <TouchableOpacity onPress={() => setEditing(null)} style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
                <Text style={{ color: c.t2, fontSize: 14 }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleUpdate} style={{ backgroundColor: c.accent, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 }}>
                <Text style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>Save</Text>
              </TouchableOpacity>
            </View>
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
