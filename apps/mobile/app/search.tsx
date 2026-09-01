import { useEffect, useState, useCallback } from 'react'
import { View, Text, TextInput, TouchableOpacity, FlatList, ActivityIndicator } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import { useAppStore } from '@/store'
import { flashcardsApi } from '@/api/flashcards'
import { topicsApi } from '@/api/topics'
import { useColors } from '@/lib/colors'
import { t } from '@flashlearn/shared-utils'
import type { Flashcard } from '@flashlearn/shared-types'

export default function GlobalSearch() {
  const lang = useAppStore((s: any) => s.language) as 'vi'|'en'
  const user = useAppStore((s) => s.user)
  const c = useColors()
  const insets = useSafeAreaInsets()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Flashcard[]>([])
  const [topicMap, setTopicMap] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)

  const loadTopics = useCallback(async () => {
    if (!user) return
    const topics = await topicsApi.getAll(user.id)
    const m: Record<string, string> = {}
    topics.forEach((tt) => { m[tt.id] = tt.name })
    setTopicMap(m)
  }, [user])
  useEffect(() => { loadTopics() }, [loadTopics])

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) { setResults([]); setHasSearched(false); return }
    const id = setTimeout(async () => {
      if (!user) return
      setLoading(true)
      try {
        const data = await flashcardsApi.search(user.id, q)
        setResults(data); setHasSearched(true)
      } catch { setResults([]) }
      finally { setLoading(false) }
    }, 350)
    return () => clearTimeout(id)
  }, [query, user])

  return (
    <SafeAreaView style={{ flex:1, backgroundColor: c.bg }} edges={['top']}>
      <View style={{ padding:16, borderBottomWidth:1, borderBottomColor:c.border, flexDirection:'row', alignItems:'center', gap:12 }}>
        <TouchableOpacity onPress={() => router.back()} style={{ width:40, height:40, borderRadius:12, backgroundColor:c.surface, borderWidth:1, borderColor:c.border, alignItems:'center', justifyContent:'center' }}>
          <Ionicons name="chevron-back" size={20} color={c.t1} />
        </TouchableOpacity>
        <Text style={{ fontSize:17, fontWeight:'700', color:c.t1 }}>{t(lang, 'search.title')}</Text>
      </View>
      <View style={{ padding:16 }}>
        <View style={{ flexDirection:'row', alignItems:'center', gap:8, backgroundColor:c.surface, borderWidth:1, borderColor:c.border, borderRadius:10, paddingHorizontal:12, paddingVertical:10 }}>
          <Ionicons name="search" size={16} color={c.t3} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder={t(lang, 'search.placeholder')}
            placeholderTextColor={c.t3}
            style={{ flex:1, color:c.t1, fontSize:14, padding:0 }}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}><Ionicons name="close-circle" size={16} color={c.t3} /></TouchableOpacity>
          )}
        </View>
      </View>
      {loading && <View style={{ padding:20, alignItems:'center' }}><ActivityIndicator color={c.accent} /></View>}
      {!loading && hasSearched && results.length === 0 && query.trim().length >=2 && (
        <View style={{ flex:1, justifyContent:'center', alignItems:'center', padding:32 }}>
          <Ionicons name="search-outline" size={28} color={c.t3} style={{ marginBottom:10 }} />
          <Text style={{ color:c.t1, fontWeight:'600' }}>{t(lang, 'search.noResults')}</Text>
          <Text style={{ color:c.t3, fontSize:12, marginTop:4 }}>{t(lang, 'search.noMatch', { query })}</Text>
        </View>
      )}
      {results.length > 0 && (
        <FlatList
          data={results}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding:16, paddingBottom: 16 + insets.bottom }}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => router.push(`/topics/${item.topicId}`)}
              style={{ backgroundColor:c.surface, borderWidth:1, borderColor:c.border, borderRadius:12, padding:14, marginBottom:10 }}
            >
              <View style={{ flexDirection:'row', alignItems:'center', gap:6, marginBottom:6 }}>
                <View style={{ backgroundColor:c.accent+'14', paddingHorizontal:8, paddingVertical:3, borderRadius:20 }}>
                  <Text style={{ fontSize:11, fontWeight:'700', color:c.accent }}>{topicMap[item.topicId] ?? t(lang, 'search.topicFallback')}</Text>
                </View>
                <Text style={{ fontSize:11, color:c.t3 }}>{t(lang, 'search.open')}</Text>
              </View>
              <Text style={{ fontSize:14, fontWeight:'600', color:c.t1 }}>{item.question}</Text>
              <Text style={{ fontSize:13, color:c.t2, marginTop:4 }}>{item.answer}</Text>
            </TouchableOpacity>
          )}
        />
      )}
      {!hasSearched && !loading && (
        <Text style={{ color:c.t3, fontSize:12, textAlign:'center', marginTop:20 }}>{t(lang, 'search.hint')}</Text>
      )}
    </SafeAreaView>
  )
}
