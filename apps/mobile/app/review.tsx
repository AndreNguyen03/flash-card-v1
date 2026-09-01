import { useCallback, useEffect, useMemo, useState } from 'react'
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import { useAppStore } from '@/store'
import { t } from '@flashlearn/shared-utils'
import { flashcardsApi } from '@/api/flashcards'
import { topicsApi } from '@/api/topics'
import { useColors } from '@/lib/colors'
import type { Flashcard } from '@flashlearn/shared-types'

function groupByTopic(cards: Flashcard[], topicMap: Record<string,string>) {
  const m = new Map<string, { topicId: string; topicName: string; cards: Flashcard[] }>()
  for (const c of cards) {
    const name = topicMap[c.topicId] ?? '-'
    const g = m.get(c.topicId) ?? { topicId: c.topicId, topicName: name, cards: [] }
    g.cards.push(c)
    m.set(c.topicId, g)
  }
  return [...m.values()].sort((a,b)=>b.cards.length-a.cards.length)
}

export default function ReviewCenterMobile() {
  const lang = useAppStore((s:any)=>s.language) as 'vi'|'en'
  const user = useAppStore((s:any)=>s.user)
  const c = useColors()
  const [buckets, setBuckets] = useState<any>(null)
  const [topicMap, setTopicMap] = useState<Record<string,string>>({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async()=>{
    if(!user) return
    try{
      if(!refreshing) setLoading(true)
      const [b, topics] = await Promise.all([flashcardsApi.getReviewBuckets(user.id), topicsApi.getAll(user.id)])
      setBuckets(b)
      const m: Record<string,string> = {}
      for(const tt of topics) m[tt.id]=tt.name
      setTopicMap(m)
    }catch(e){ console.error(e)}
    finally{ setLoading(false); setRefreshing(false)}
  },[user, refreshing])

  useEffect(()=>{ load() },[load])
  const onRefresh = useCallback(()=>{ setRefreshing(true); load() },[load])

  const grouped = useMemo(()=>{
    if(!buckets) return null
    return {
      dueNow: groupByTopic(buckets.dueNow, topicMap),
      d1: groupByTopic(buckets.d1, topicMap),
      d3: groupByTopic(buckets.d3, topicMap),
      d7: groupByTopic(buckets.d7, topicMap),
      later: groupByTopic(buckets.later, topicMap),
    }
  },[buckets, topicMap])

  if(!user) return null
  if(loading) return <View style={{flex:1, justifyContent:'center', alignItems:'center', backgroundColor:c.bg}}><ActivityIndicator color={c.accent}/><Text style={{color:c.t3, marginTop:8}}>{t(lang,'common.loading')}</Text></View>

  const totalDue = buckets?.dueNow.length ?? 0
  const Bucket = ({title, count, groups, color}:{title:string; count:number; groups:any[]; color:string})=>(
    <View style={{ backgroundColor:c.surface, borderColor:c.border, borderWidth:1, borderRadius:14, padding:12, marginBottom:12 }}>
      <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginBottom:10}}>
        <Text style={{fontSize:12, fontWeight:'700', color:color}}>{title}</Text>
        <View style={{backgroundColor:color+'18', paddingHorizontal:8, paddingVertical:3, borderRadius:20, borderWidth:1, borderColor:color+'30'}}><Text style={{fontSize:11, fontWeight:'700', color}}>{count}</Text></View>
      </View>
      {groups.length===0 ? <Text style={{color:c.t3, fontSize:12, textAlign:'center', paddingVertical:12}}>-</Text> : groups.map((g:any)=>(
        <View key={g.topicId} style={{backgroundColor:c.elevated, borderWidth:1, borderColor:c.border, borderRadius:10, padding:10, marginBottom:8}}>
          <View style={{flexDirection:'row', justifyContent:'space-between', marginBottom:6}}><Text style={{color:c.t1, fontSize:12, fontWeight:'600', flex:1}} numberOfLines={1}>{g.topicName}</Text><Text style={{color:c.t3, fontSize:10, backgroundColor:c.surface, paddingHorizontal:6, paddingVertical:2, borderRadius:10}}>{g.cards.length}</Text></View>
          {g.cards.slice(0,3).map((cc:any)=><Text key={cc.id} style={{color:c.t2, fontSize:11}} numberOfLines={1}>- {cc.question}</Text>)}
          {g.cards.length>3 && <Text style={{color:c.t3, fontSize:10, marginTop:4}}>+{g.cards.length-3} more</Text>}
          <TouchableOpacity onPress={()=>router.push(`/topics/${g.topicId}` as never)} style={{marginTop:8, backgroundColor:c.surface, borderWidth:1, borderColor:c.border, paddingVertical:6, borderRadius:8, alignItems:'center'}}><Text style={{color:c.t2, fontSize:11, fontWeight:'600'}}>Học</Text></TouchableOpacity>
        </View>
      ))}
    </View>
  )

  return (
    <SafeAreaView style={{flex:1, backgroundColor:c.bg}} edges={['top']}>
      <View style={{padding:16, borderBottomWidth:1, borderBottomColor:c.border, flexDirection:'row', alignItems:'center', gap:10}}>
        <TouchableOpacity onPress={()=>router.back()} style={{width:36, height:36, borderRadius:18, backgroundColor:c.surface, borderWidth:1, borderColor:c.border, alignItems:'center', justifyContent:'center'}}><Ionicons name="chevron-back" size={18} color={c.t1}/></TouchableOpacity>
        <Text style={{fontSize:17, fontWeight:'700', color:c.t1}}>{lang==='vi'?'Lịch ôn tập':'Review Schedule'}</Text>
      </View>
      <ScrollView contentContainerStyle={{padding:16, paddingBottom:32}} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent}/>}>
        <Text style={{color:c.t2, fontSize:12, marginBottom:12}}>{lang==='vi'?'He thong tu goi y - ban chi can bam Lai/Kho/Duoc/De':'Auto-scheduled - just rate Again/Hard/Good/Easy'}</Text>
        <View style={{flexDirection:'row', gap:8, marginBottom:12}}>
          <View style={{flex:1, backgroundColor:c.surface, borderWidth:1, borderColor:c.border, borderRadius:12, padding:12}}><Text style={{color:c.t3, fontSize:10, fontWeight:'600'}}>ĐẾn hạn</Text><Text style={{color:'#F87171', fontSize:20, fontWeight:'700', marginTop:4}}>{buckets?.dueNow.length ?? 0}</Text></View>
          <View style={{flex:1, backgroundColor:c.surface, borderWidth:1, borderColor:c.border, borderRadius:12, padding:12}}><Text style={{color:c.t3, fontSize:10, fontWeight:'600'}}>Ngày 1</Text><Text style={{color:c.t1, fontSize:20, fontWeight:'700', marginTop:4}}>{buckets?.d1.length ?? 0}</Text></View>
          <View style={{flex:1, backgroundColor:c.surface, borderWidth:1, borderColor:c.border, borderRadius:12, padding:12}}><Text style={{color:c.t3, fontSize:10, fontWeight:'600'}}>Ngày 3</Text><Text style={{color:c.t1, fontSize:20, fontWeight:'700', marginTop:4}}>{buckets?.d3.length ?? 0}</Text></View>
          <View style={{flex:1, backgroundColor:c.surface, borderWidth:1, borderColor:c.border, borderRadius:12, padding:12}}><Text style={{color:c.t3, fontSize:10, fontWeight:'600'}}>Ngày 7</Text><Text style={{color:c.t1, fontSize:20, fontWeight:'700', marginTop:4}}>{buckets?.d7.length ?? 0}</Text></View>
        </View>
        <Bucket title="Ngay 1" count={buckets?.d1.length ?? 0} groups={grouped?.d1 ?? []} color={c.accent}/>
        <Bucket title="Ngay 3" count={buckets?.d3.length ?? 0} groups={grouped?.d3 ?? []} color="#06B6D4"/>
        <Bucket title="Ngay 7" count={buckets?.d7.length ?? 0} groups={grouped?.d7 ?? []} color="#8B5CF6"/>
        <Bucket title="Sau 7 ngay" count={buckets?.later.length ?? 0} groups={grouped?.later ?? []} color={c.t2}/>
        <View style={{backgroundColor:c.surface, borderWidth:1, borderColor:c.accent+'30', borderRadius:14, padding:14, marginTop:8}}>
          <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginBottom:10}}><Text style={{color:c.t1, fontSize:13, fontWeight:'700'}}>Đến hạn hôm nay</Text><Text style={{color:'#F87171', fontSize:12, fontWeight:'700'}}>{totalDue} the</Text></View>
          {grouped?.dueNow.length===0 ? <Text style={{color:c.t3, fontSize:12, textAlign:'center', paddingVertical:12}}>{t(lang,'study.allCaughtUp')}</Text> : grouped?.dueNow.map((g:any)=>(
            <View key={g.topicId} style={{backgroundColor:c.elevated, borderWidth:1, borderColor:c.border, borderRadius:10, padding:10, marginBottom:8}}>
              <Text style={{color:c.t1, fontSize:12, fontWeight:'600'}}>{g.topicName} - {g.cards.length} the</Text>
              {g.cards.slice(0,4).map((cc:any)=><Text key={cc.id} style={{color:c.t2, fontSize:11, marginTop:4}} numberOfLines={1}>{cc.question}</Text>)}
              <TouchableOpacity onPress={()=>router.push(`/study/${g.topicId}` as never)} style={{marginTop:8, backgroundColor:c.accent, paddingVertical:8, borderRadius:8, alignItems:'center'}}><Text style={{color:'#fff', fontWeight:'700', fontSize:12}}>Học topic nay</Text></TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity onPress={()=>router.push('/study/due' as never)} disabled={totalDue===0} style={{marginTop:10, backgroundColor: totalDue?c.accent:c.elevated, paddingVertical:12, borderRadius:10, alignItems:'center', opacity: totalDue?1:0.5}}><Text style={{color: totalDue?'#fff':c.t3, fontWeight:'700'}}>{lang==='vi'?'Học ngay':'Study now'} {totalDue? ' - '+totalDue:''}</Text></TouchableOpacity>
        </View>
        <View style={{backgroundColor:c.elevated, borderWidth:1, borderColor:c.border, borderRadius:12, padding:12, marginTop:12, flexDirection:'row', gap:8}}><Ionicons name="information-circle" size={16} color="#F59E0B" style={{marginTop:2}}/><Text style={{color:c.t2, fontSize:11, flex:1, lineHeight:16}}>{lang==='vi'?'Ban khong can chon ngay. Chi can bam Lai/Kho/Duoc/De khi hoc, he thong se tu xep lich.':'You dont pick dates. Just rate Again/Hard/Good/Easy.'}</Text></View>
      </ScrollView>
    </SafeAreaView>
  )
}
