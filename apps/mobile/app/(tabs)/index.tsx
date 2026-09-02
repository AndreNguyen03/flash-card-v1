import { useCallback, useEffect, useState } from 'react'
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import { useAppStore } from '@/store'
import { dashboardApi, getHeatmap } from '@/api/dashboard'
import { topicsApi } from '@/api/topics'
import { flashcardsApi } from '@/api/flashcards'
import { useRealtimeSync } from '@/hooks/useRealtimeSync'
import { useColors } from '@/lib/colors'
import { ContributionHeatmap } from '@/components/heatmap'
import { t } from '@flashlearn/shared-utils'
import { useFocusEffect } from 'expo-router'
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
  const lang = useAppStore((s: any) => s.language) as 'vi'|'en'
  const user = useAppStore((s: { user: User | null }) => s.user)
  const c    = useColors()

  const [stats, setStats]   = useState<DashboardStats | null>(null)
  const [heatmap, setHeatmap] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError]   = useState<string | null>(null)

  const storeTopicsCount = useAppStore((s: any) => s.topics?.length ?? 0)
  const load = useCallback(async () => {
    if (!user) return
    try {
      setLoading(true); setError(null)
      const [s,h]=await Promise.all([dashboardApi.getStats(user.id), getHeatmap(user.id)])
      try {
        const localTopics = await topicsApi.getAll(user.id)
        if (localTopics.length > s.totalTopics) s.totalTopics = localTopics.length
        const ids = localTopics.map((tt:any)=>tt.id)
        const [localTotalMap, localDue, localWeak] = await Promise.all([
          flashcardsApi.getCountsByTopics(ids),
          flashcardsApi.getDue(user.id),
          flashcardsApi.getWeak(user.id),
        ])
        const localTotal = Object.values(localTotalMap as Record<string,number>).reduce((a,b)=>a+b,0)
        if (localTotal > s.totalFlashcards) s.totalFlashcards = localTotal
        if (localDue.length > s.dueFlashcards) s.dueFlashcards = localDue.length
        if (localWeak.length > s.weakFlashcards) s.weakFlashcards = localWeak.length
      } catch {}
      setStats(s); setHeatmap(h)
    }
    catch (err) { setError(err instanceof Error ? err.message : t(lang, 'common.failedLoad')) }
    finally { setLoading(false) }
  }, [user, lang])

  useEffect(() => { load() }, [load])
  useEffect(() => { if (user && storeTopicsCount > 0) load() }, [storeTopicsCount, user, load])
  // Refresh when tab regains focus (user comes back from Topics)
  useFocusEffect(useCallback(() => { if (user) load() }, [user, load]))
  useRealtimeSync(user?.id, ['topics', 'flashcards', 'review_logs'], load)

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    try { await load() } finally { setRefreshing(false) }
  }, [load])

  if (!user) return null

  const est = (n:number) => `~${Math.max(2, Math.ceil(n*1.2))} min`
  const focus = (() => {
    if (!stats) return null
    if (stats.weakFlashcards > 0) return { title: t(lang, 'dashboard.strengthenWeak'), sub: t(lang, 'dashboard.cardsNeedAttention', { count: stats.weakFlashcards }), meta: `${t(lang, 'dashboard.dueToday')}: ${stats.dueFlashcards} · ${t(lang, 'dashboard.weakCards')}: ${stats.weakFlashcards} · ${est(stats.weakFlashcards)}`, to: '/study/weak' as const, cta: t(lang, 'dashboard.startReview') }
    if (stats.dueFlashcards > 0) return { title: t(lang, 'dashboard.dueToday'), sub: t(lang, 'dashboard.cardsDue', { count: stats.dueFlashcards }), meta: `${stats.dueFlashcards} ${t(lang, 'common.cards')} · ${est(stats.dueFlashcards)} · ${t(lang, 'common.streak')} ${stats.currentStreak}d`, to: '/study/due' as const, cta: t(lang, 'common.start') }
    if (stats.reviewsToday===0) return { title: t(lang, 'dashboard.startFresh'), sub: t(lang, 'dashboard.noCardsDueDesc'), meta: t(lang, 'dashboard.cardsInLibrary', { count: stats.totalFlashcards }), to: '/study/mixed' as const, cta: t(lang, 'dashboard.startReview') }
    return { title: t(lang, 'study.allCaughtUp'), sub: t(lang, 'dashboard.reviewedToday', { count: stats.reviewsToday }), meta: `${t(lang, 'common.best')} ${stats.longestStreak}d · ${t(lang, 'dashboard.cardsInLibrary', { count: stats.totalFlashcards })}`, to: '/study/weak' as const, cta: t(lang, 'dashboard.strengthenWeak') }
  })()

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} />}>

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
          <Text style={{ fontSize: 20, fontWeight: '700', color: c.t1, letterSpacing: -0.3, marginBottom: 8 }}>{t(lang, 'dashboard.welcome')}</Text>
          <Text style={{ fontSize: 14, color: c.t2, textAlign: 'center', lineHeight: 22, marginBottom: 28 }}>
            {t(lang, 'dashboard.welcomeDesc')}
          </Text>
          <TouchableOpacity onPress={() => router.push('/(tabs)/topics')} style={{ backgroundColor: c.accent, paddingHorizontal: 24, paddingVertical: 13, borderRadius: 12, shadowColor: c.accent, shadowOpacity: 0.3, shadowRadius: 12, elevation: 4 }}>
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>{t(lang, 'dashboard.createFirst')}</Text>
          </TouchableOpacity>
        </View>
      ) : stats && focus ? (
        <View style={{ gap: 18 }}>
          {/* Today's Focus — to hơn */}
          <View>
            <Text style={{ fontSize: 10, fontWeight: '700', color: c.t3, textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 8 }}>{t(lang, 'dashboard.todayFocus')}</Text>
            <TouchableOpacity onPress={() => router.push(focus.to as any)} activeOpacity={0.85} style={{ backgroundColor: c.surface, borderColor: focus.title===t(lang, 'dashboard.strengthenWeak')||focus.title===t(lang, 'dashboard.dueToday')? c.accent+'33' : c.border, borderWidth: 1, borderRadius: 16, padding: 22, shadowColor: focus.title===t(lang, 'dashboard.strengthenWeak')||focus.title===t(lang, 'dashboard.dueToday')? c.accent : 'transparent', shadowOpacity: 0.12, shadowRadius: 16, elevation: 2 }}>
              <View style={{ flexDirection:'row', alignItems:'center', gap:6, marginBottom:8 }}>
                <Ionicons name={focus.title===t(lang, 'dashboard.strengthenWeak') ? 'flame' : focus.title===t(lang, 'dashboard.dueToday') ? 'time' : 'checkmark-circle'} size={16} color={focus.title===t(lang, 'study.allCaughtUp')? c.t3 : c.accent} />
                <Text style={{ fontSize: 11, fontWeight: '700', color: focus.title===t(lang, 'study.allCaughtUp')? c.t3 : c.accent, textTransform:'uppercase', letterSpacing:1.2 }}>{focus.title===t(lang, 'study.allCaughtUp')?t(lang, 'dashboard.allSet'):t(lang, 'dashboard.nextUp')}</Text>
              </View>
              <Text style={{ fontSize: 22, fontWeight: '800', color: c.t1, marginBottom:6, letterSpacing: -0.5 }}>{focus.title}</Text>
              <Text style={{ fontSize: 14, color: c.t2, marginBottom:6, lineHeight:20 }}>{focus.sub}</Text>
              <Text style={{ fontSize: 12, color: c.t3, marginBottom:16 }}>{focus.meta} · {t(lang, 'dashboard.cardsInLibrary', { count: stats.totalFlashcards })}</Text>
              <View style={{ backgroundColor: c.accent, paddingVertical:12, borderRadius:12, alignItems:'center', flexDirection:'row', justifyContent:'center', gap:6 }}>
                <Text style={{ color:'#fff', fontWeight:'700', fontSize:14 }}>{focus.cta}</Text>
                <Ionicons name="arrow-forward" size={16} color="#fff" />
              </View>
            </TouchableOpacity>
          </View>

          {/* Review queue — 2 card */}
          <View>
            <Text style={{ fontSize: 10, fontWeight: '700', color: c.t3, textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 8 }}>{t(lang, 'dashboard.reviewQueue')}</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <StatCard label={t(lang, 'dashboard.dueToday')} value={stats.dueFlashcards}
                  sub={stats.dueFlashcards > 0 ? t(lang, 'common.ready') : t(lang, 'study.allCaughtUp')}
                  onPress={() => router.push('/study/due')}
                  valueColor={stats.dueFlashcards > 0 ? c.accent : undefined}
                  c={c}
                />
              </View>
              <View style={{ flex: 1 }}>
                <StatCard label={t(lang, 'dashboard.weakCards')} value={stats.weakFlashcards}
                  sub={stats.weakFlashcards > 0 ? t(lang, 'common.needsAttention') : t(lang, 'common.solid')}
                  onPress={() => router.push('/study/weak')}
                  valueColor={stats.weakFlashcards > 0 ? c.error : undefined}
                  c={c}
                />
              </View>
            </View>
          </View>

          {/* Progress — gọn */}
          <View>
            <Text style={{ fontSize: 10, fontWeight: '700', color: c.t3, textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 8 }}>{t(lang, 'dashboard.progress')}</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <StatCard label={t(lang, 'common.today')} value={stats.reviewsToday} sub={stats.reviewsToday===0?t(lang, 'common.start'):t(lang, 'common.keepGoing')} valueColor={stats.reviewsToday>0?c.accent:undefined} c={c} />
              </View>
              <View style={{ flex: 1 }}>
                <StatCard label={t(lang, 'common.streak')} value={`${stats.currentStreak}d`} sub={stats.currentStreak===0?t(lang, 'common.begin'):`${stats.currentStreak}d run`} valueColor={stats.currentStreak>0?c.warning:undefined} c={c} />
              </View>
              <View style={{ flex: 1 }}>
                <StatCard label={t(lang, 'common.best')} value={`${stats.longestStreak}d`} c={c} />
              </View>
            </View>
          </View>
          <ContributionHeatmap data={heatmap} lang={lang} />
        </View>
      ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}
