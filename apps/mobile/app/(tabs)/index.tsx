import { useCallback, useEffect, useState } from 'react'
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import { useAppStore } from '@/store'
import { dashboardApi, getHeatmap } from '@/api/dashboard'
import { useRealtimeSync } from '@/hooks/useRealtimeSync'
import { useColors } from '@/lib/colors'
import { ContributionHeatmap } from '@/components/heatmap'
import type { DashboardStats, User } from '@flashlearn/shared-types'

function StatCard({
  label, value, sub, onPress, valueColor, c,
}: {
  label: string; value: string | number; sub?: string
  onPress?: () => void; valueColor?: string; c: ReturnType<typeof useColors>
}) {
  const card = (
    <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 12, padding: 16, gap: 4 }}>
      <Text style={{ fontSize: 10, fontWeight: '600', color: c.t3, textTransform: 'uppercase', letterSpacing: 1.2 }}>{label}</Text>
      <Text style={{ fontSize: 28, fontWeight: '700', color: valueColor ?? c.t1, letterSpacing: -0.5 }}>{value}</Text>
      {sub ? <Text style={{ fontSize: 11, color: c.t3 }}>{sub}</Text> : null}
    </View>
  )
  return onPress ? <TouchableOpacity onPress={onPress} activeOpacity={0.75}>{card}</TouchableOpacity> : card
}

export default function Dashboard() {
  const user = useAppStore((s: { user: User | null }) => s.user)
  const c    = useColors()

  const [stats, setStats]   = useState<DashboardStats | null>(null)
  const [heatmap, setHeatmap] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError]   = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    try { setLoading(true); setError(null); const [s,h]=await Promise.all([dashboardApi.getStats(user.id), getHeatmap(user.id)]); setStats(s); setHeatmap(h) }
    catch (err) { setError(err instanceof Error ? err.message : 'Failed to load') }
    finally { setLoading(false) }
  }, [user])

  useEffect(() => { load() }, [load])
  useRealtimeSync(user?.id, ['topics', 'flashcards', 'review_logs'], load)

  if (!user) return null

  const est = (n:number) => `~${Math.max(2, Math.ceil(n*1.2))} min`
  const focus = (() => {
    if (!stats) return null
    if (stats.weakFlashcards > 0) return { title: 'Strengthen Weak Cards', sub: `${stats.weakFlashcards} ${stats.weakFlashcards===1?'card needs':'cards need'} attention`, meta: `${stats.dueFlashcards} due · ${stats.weakFlashcards} weak · ${est(stats.weakFlashcards)}`, to: '/study/weak' as const, cta: 'Start Review' }
    if (stats.dueFlashcards > 0) return { title: 'Due Today', sub: `${stats.dueFlashcards} ${stats.dueFlashcards===1?'card due':'cards due'} · keep streak`, meta: `${stats.dueFlashcards} due · ${est(stats.dueFlashcards)} · streak ${stats.currentStreak}d`, to: '/study/due' as const, cta: 'Study Now' }
    if (stats.reviewsToday===0) return { title: 'Start fresh', sub: 'No cards due — build a mixed session', meta: `${stats.totalFlashcards} cards in ${stats.totalTopics} topics`, to: '/study/mixed' as const, cta: 'Mixed Review' }
    return { title: 'All caught up', sub: `You reviewed ${stats.reviewsToday} today`, meta: `Best ${stats.longestStreak}d · ${stats.totalFlashcards} cards`, to: '/study/weak' as const, cta: 'Review Weak' }
  })()

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 32 }}>

      {error && (
        <View style={{ marginBottom: 16, padding: 12, backgroundColor: c.errorMuted, borderRadius: 10, borderWidth: 1, borderColor: c.error + '30' }}>
          <Text style={{ color: c.error, fontSize: 13 }}>{error}</Text>
        </View>
      )}

      {loading ? (
        <View style={{ alignItems: 'center', paddingTop: 60 }}>
          <ActivityIndicator size="large" color={c.accent} />
        </View>
      ) : stats && stats.totalTopics === 0 ? (
        <View style={{ alignItems: 'center', paddingTop: 60, paddingBottom: 40, paddingHorizontal: 12 }}>
          <View style={{ width: 80, height: 80, borderRadius: 20, backgroundColor: c.accentMuted, borderWidth: 1, borderColor: c.accent + '30', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
            <Text style={{ fontSize: 36 }}>✦</Text>
          </View>
          <Text style={{ fontSize: 20, fontWeight: '700', color: c.t1, letterSpacing: -0.3, marginBottom: 8 }}>Welcome to FlashLearn</Text>
          <Text style={{ fontSize: 14, color: c.t2, textAlign: 'center', lineHeight: 22, marginBottom: 28 }}>
            Create your first topic to start building flashcards and study with spaced repetition.
          </Text>
          <TouchableOpacity onPress={() => router.push('/(tabs)/topics')} style={{ backgroundColor: c.accent, paddingHorizontal: 24, paddingVertical: 13, borderRadius: 12, shadowColor: c.accent, shadowOpacity: 0.3, shadowRadius: 12, elevation: 4 }}>
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>Create your first topic →</Text>
          </TouchableOpacity>
        </View>
      ) : stats && focus ? (
        <View style={{ gap: 18 }}>
          {/* Today's Focus — to hơn */}
          <View>
            <Text style={{ fontSize: 10, fontWeight: '700', color: c.t3, textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 8 }}>Today&apos;s Focus</Text>
            <TouchableOpacity onPress={() => router.push(focus.to as any)} activeOpacity={0.85} style={{ backgroundColor: c.surface, borderColor: focus.title.includes('Weak')||focus.title.includes('Due')? c.accent+'33' : c.border, borderWidth: 1, borderRadius: 16, padding: 22, shadowColor: focus.title.includes('Weak')||focus.title.includes('Due')? c.accent : 'transparent', shadowOpacity: 0.12, shadowRadius: 16, elevation: 2 }}>
              <View style={{ flexDirection:'row', alignItems:'center', gap:6, marginBottom:8 }}>
                <Ionicons name={focus.title.includes('Weak') ? 'flame' : focus.title.includes('Due') ? 'time' : 'checkmark-circle'} size={16} color={focus.title.includes('caught')? c.t3 : c.accent} />
                <Text style={{ fontSize: 11, fontWeight: '700', color: focus.title.includes('caught')? c.t3 : c.accent, textTransform:'uppercase', letterSpacing:1.2 }}>{focus.title.includes('caught')?'You’re all set':'Next up'}</Text>
              </View>
              <Text style={{ fontSize: 22, fontWeight: '800', color: c.t1, marginBottom:6, letterSpacing: -0.5 }}>{focus.title}</Text>
              <Text style={{ fontSize: 14, color: c.t2, marginBottom:6, lineHeight:20 }}>{focus.sub}</Text>
              <Text style={{ fontSize: 12, color: c.t3, marginBottom:16 }}>{focus.meta} · {stats.totalFlashcards} cards</Text>
              <View style={{ backgroundColor: c.accent, paddingVertical:12, borderRadius:12, alignItems:'center', flexDirection:'row', justifyContent:'center', gap:6 }}>
                <Text style={{ color:'#fff', fontWeight:'700', fontSize:14 }}>{focus.cta}</Text>
                <Ionicons name="arrow-forward" size={16} color="#fff" />
              </View>
            </TouchableOpacity>
          </View>

          {/* Review queue — 2 card */}
          <View>
            <Text style={{ fontSize: 10, fontWeight: '700', color: c.t3, textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 8 }}>Review queue</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <StatCard label="Due Today" value={stats.dueFlashcards}
                  sub={stats.dueFlashcards > 0 ? 'Ready' : 'All caught up'}
                  onPress={() => router.push('/study/due')}
                  valueColor={stats.dueFlashcards > 0 ? c.accent : undefined}
                  c={c}
                />
              </View>
              <View style={{ flex: 1 }}>
                <StatCard label="Weak Cards" value={stats.weakFlashcards}
                  sub={stats.weakFlashcards > 0 ? 'Needs attention' : 'Solid'}
                  onPress={() => router.push('/study/weak')}
                  valueColor={stats.weakFlashcards > 0 ? c.error : undefined}
                  c={c}
                />
              </View>
            </View>
          </View>

          {/* Progress — gọn */}
          <View>
            <Text style={{ fontSize: 10, fontWeight: '700', color: c.t3, textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 8 }}>Progress</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <StatCard label="Today" value={stats.reviewsToday} sub={stats.reviewsToday===0?'Start':'Keep going'} valueColor={stats.reviewsToday>0?c.accent:undefined} c={c} />
              </View>
              <View style={{ flex: 1 }}>
                <StatCard label="Streak" value={`${stats.currentStreak}d`} sub={stats.currentStreak===0?'Begin':`${stats.currentStreak}d run`} valueColor={stats.currentStreak>0?c.warning:undefined} c={c} />
              </View>
              <View style={{ flex: 1 }}>
                <StatCard label="Best" value={`${stats.longestStreak}d`} c={c} />
              </View>
            </View>
          </View>
          <ContributionHeatmap data={heatmap} />
        </View>
      ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}
