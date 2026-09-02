import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAppStore } from '../store'
import { t } from '@flashlearn/shared-utils'
import { dashboardApi, getHeatmap } from '../api/dashboard'
import { topicsApi } from '../api/topics'
import { flashcardsApi } from '../api/flashcards'
import { localDb } from '../lib/localDb'
import { useRealtimeSync } from '../hooks/useRealtimeSync'
import { ContributionHeatmap } from '../components/ui/heatmap'
import type { DashboardStats } from '@flashlearn/shared-types'

function computeStreaksLocal(logs: { reviewed_at: string }[]): { currentStreak: number; longestStreak: number } {
  if (logs.length === 0) return { currentStreak: 0, longestStreak: 0 }
  const toLocalDate = (iso: string) => {
    const d = new Date(iso)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const dateSet = new Set(logs.map((l) => toLocalDate(l.reviewed_at)))
  const dates = [...dateSet].sort().reverse()
  const today = toLocalDate(new Date().toISOString())
  const yesterday = toLocalDate(new Date(Date.now() - 86_400_000).toISOString())
  let currentStreak = 0
  if (dates[0] === today || dates[0] === yesterday) {
    currentStreak = 1
    for (let i = 1; i < dates.length; i++) {
      const diffMs = new Date(dates[i - 1]).getTime() - new Date(dates[i]).getTime()
      if (Math.round(diffMs / 86_400_000) === 1) currentStreak++
      else break
    }
  }
  let longestStreak = dates.length > 0 ? 1 : 0
  let run = 1
  for (let i = 1; i < dates.length; i++) {
    const diffMs = new Date(dates[i - 1]).getTime() - new Date(dates[i]).getTime()
    if (Math.round(diffMs / 86_400_000) === 1) { run++; if (run > longestStreak) longestStreak = run } else { run = 1 }
  }
  return { currentStreak, longestStreak: Math.max(longestStreak, currentStreak) }
}

async function getLocalStats(userId: string): Promise<DashboardStats> {
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)
  const todayISO = todayStart.toISOString()
  const topics = await topicsApi.getAll(userId)
  const ids = topics.map(t => t.id)
  const [totalMap, dueCards, weakCards, allLogs, todayLogs] = await Promise.all([
    ids.length ? flashcardsApi.getCountsByTopics(ids) : Promise.resolve({} as Record<string, number>),
    flashcardsApi.getDue(userId),
    flashcardsApi.getWeak(userId),
    localDb.query<{ reviewed_at: string }>('SELECT reviewed_at FROM review_logs WHERE user_id = ? ORDER BY reviewed_at DESC', [userId]),
    localDb.query<{ reviewed_at: string }>('SELECT reviewed_at FROM review_logs WHERE user_id = ? AND reviewed_at >= ?', [userId, todayISO]),
  ])
  const totalFlashcards = Object.values(totalMap).reduce((a, b) => a + (b as number), 0)
  const { currentStreak, longestStreak } = computeStreaksLocal(allLogs)
  return {
    totalTopics: topics.length,
    totalFlashcards,
    dueFlashcards: dueCards.length,
    weakFlashcards: weakCards.length,
    reviewsToday: todayLogs.length,
    currentStreak,
    longestStreak,
  }
}

async function getLocalHeatmap(userId: string): Promise<Record<string, number>> {
  const rows = await localDb.query<{ reviewed_at: string }>('SELECT reviewed_at FROM review_logs WHERE user_id = ?', [userId])
  const map: Record<string, number> = {}
  for (const r of rows) {
    const d = new Date(r.reviewed_at)
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    map[k] = (map[k] ?? 0) + 1
  }
  return map
}

function SCard({
  label, value, sub, to, accent, onClick,
}: {
  label: string; value: string | number; sub?: string; to?: string; accent?: string; onClick?: () => void
}) {
  const inner = (
    <div
      className="rounded-xl border p-5 flex flex-col gap-1.5 transition-all duration-100"
      style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', borderRadius: '16px', boxShadow: '0 2px 10px rgba(0,0,0,0.14), 0 0 0 1px rgba(255,255,255,0.03)' }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.14)' }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.08)' }}
    >
      <span className="text-[11px] font-medium uppercase tracking-widest" style={{ color: 'rgb(var(--fl-t3))' }}>{label}</span>
      <span className="text-3xl font-semibold tracking-tight" style={{ color: accent ?? 'rgb(var(--fl-t1))' }}>{value}</span>
      {sub && <span className="text-xs" style={{ color: 'rgb(var(--fl-t3))' }}>{sub}</span>}
    </div>
  )
  if (to) return <Link to={to} className="block">{inner}</Link>
  if (onClick) return <button onClick={onClick} className="block w-full text-left">{inner}</button>
  return inner
}

function FocusCard({
  title, count, cta, to, emptyHint, busy, lang,
}: {
  title: string; count: number; cta: string; to: string; emptyHint: string; busy?: boolean; lang: 'vi'|'en'
}) {
  const hasCards = count > 0
  return (
    <Link
      to={hasCards ? to : '#'}
      onClick={(e) => { if (!hasCards) e.preventDefault() }}
      className={`group rounded-xl border p-6 flex flex-col gap-4 transition-all duration-100 ${!hasCards ? 'opacity-60 cursor-default' : ''}`}
      style={{
        background: hasCards ? 'rgb(var(--fl-surface))' : 'rgb(var(--fl-surface))',
        borderColor: hasCards ? 'rgb(var(--fl-accent) / 0.18)' : 'rgb(var(--fl-border) / 0.08)',
        borderRadius: '16px',
        boxShadow: hasCards ? '0 4px 24px rgba(0,0,0,0.16)' : 'none',
      }}
    >
      <div className="flex justify-between items-start">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={{ color: hasCards ? 'rgb(var(--fl-accent))' : 'rgb(var(--fl-t3))' }}>
            {title}
          </p>
          <p className="text-3xl font-semibold tracking-tight" style={{ color: hasCards ? 'rgb(var(--fl-t1))' : 'rgb(var(--fl-t2))' }}>
            {count}
            <span className="text-base font-medium ml-1.5" style={{ color: 'rgb(var(--fl-t3))' }}>{count === 1 ? t(lang, 'common.card') : t(lang, 'common.cards')}</span>
          </p>
        </div>
        {hasCards && !busy && (
          <span
            className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-100"
            style={{ background: 'rgb(var(--fl-accent))', color: '#fff' }}
          >
            {cta}
          </span>
        )}
      </div>
      <p className="text-xs leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
        {hasCards ? (title === t(lang, 'dashboard.dueToday') ? t(lang, 'dashboard.readyHint') : t(lang, 'dashboard.weakHint')) : emptyHint}
      </p>
    </Link>
  )
}

export default function Dashboard() {
  const lang = useAppStore((s) => s.language) as 'vi'|'en'
  const user = useAppStore((s) => s.user)
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [heatmap, setHeatmap] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const storeTopicsCount = useAppStore((s) => s.topics.length)

  const load = useCallback(async () => {
    if (!user) return
    try {
      setLoading(true); setError(null)
      // Guest (isAnonymous) has no Supabase data — use local SQLite directly so dashboard works offline
      if ((user as any).isAnonymous) {
        const [s, h] = await Promise.all([getLocalStats(user.id), getLocalHeatmap(user.id)])
        setStats(s); setHeatmap(h)
        return
      }
      const [s, h] = await Promise.all([dashboardApi.getStats(user.id), getHeatmap(user.id)])
      // Merge with local DB so dashboard reflects newly created topics before sync
      try {
        const localTopics = await topicsApi.getAll(user.id)
        if (localTopics.length > s.totalTopics) s.totalTopics = localTopics.length
        const ids = localTopics.map(t => t.id)
        const [localTotalMap, localDueMap, localWeak] = await Promise.all([
          flashcardsApi.getCountsByTopics(ids),
          flashcardsApi.getDue(user.id),
          flashcardsApi.getWeak(user.id),
        ])
        const localTotal = Object.values(localTotalMap).reduce((a,b)=>a+(b as number),0)
        if (localTotal > s.totalFlashcards) s.totalFlashcards = localTotal
        if (localDueMap.length > s.dueFlashcards) s.dueFlashcards = localDueMap.length
        if (localWeak.length > s.weakFlashcards) s.weakFlashcards = localWeak.length
        // Merge heatmap: include local pending logs not yet synced
        try {
          const localH = await getLocalHeatmap(user.id)
          for (const [k, v] of Object.entries(localH)) h[k] = Math.max(h[k] ?? 0, v)
        } catch {}
      } catch { /* non-critical */ }
      setStats(s); setHeatmap(h)
    } catch (err) { setError(err instanceof Error ? err.message : t(lang, 'common.failedLoad')) }
    finally { setLoading(false) }
  }, [user, lang])

  useEffect(() => { load() }, [load])
  // Refresh when store topics changes (local creation) so first topic shows immediately
  useEffect(() => { if (user && storeTopicsCount > 0) load() }, [storeTopicsCount, user, load])
  // Refresh on window focus / visibility (user navigates back from Topics)
  useEffect(() => {
    const onFocus = () => { if (user) load() }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') onFocus() })
    return () => { window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onFocus as any) }
  }, [user, load])
  useRealtimeSync(user?.id, ['topics', 'flashcards', 'review_logs'], load)

  if (!user) return null

  const focus = (() => {
    if (!stats) return null
    const est = (n: number) => `~${Math.max(2, Math.ceil(n * 1.2))} min`
    if (stats.weakFlashcards > 0) return {
      title: t(lang, 'dashboard.weakCards'),
      sub: t(lang, 'dashboard.cardsNeedAttention', { count: stats.weakFlashcards }),
      meta: `${stats.dueFlashcards} ${t(lang, 'common.cards')} · ${stats.weakFlashcards} ${t(lang, 'common.cards')} · ${est(stats.weakFlashcards)} · ${stats.reviewsToday} ${t(lang, 'common.cards')}`,
      to: '/study/weak', cta: t(lang, 'dashboard.strengthenWeak'), accent: true
    }
    if (stats.dueFlashcards > 0) return {
      title: t(lang, 'dashboard.dueToday'),
      sub: t(lang, 'dashboard.cardsDue', { count: stats.dueFlashcards }),
      meta: `${stats.dueFlashcards} ${t(lang, 'common.cards')} · ${stats.weakFlashcards} ${t(lang, 'common.cards')} · ${est(stats.dueFlashcards)} · ${t(lang, 'common.streak')} ${stats.currentStreak}d`,
      to: '/study/due', cta: t(lang, 'dashboard.startReview'), accent: true
    }
    if (stats.reviewsToday === 0) return {
      title: t(lang, 'dashboard.startFresh'),
      sub: t(lang, 'dashboard.noCardsDueDesc'),
      meta: t(lang, 'dashboard.cardsInLibrary', { count: stats.totalFlashcards }),
      to: '/study/mixed', cta: t(lang, 'nav.mixed'), accent: false
    }
    return {
      title: t(lang, 'dashboard.allSet'),
      sub: t(lang, 'dashboard.reviewedToday', { count: stats.reviewsToday }),
      meta: `${t(lang, 'dashboard.best')} ${stats.longestStreak}d · ${t(lang, 'dashboard.cardsInLibrary', { count: stats.totalFlashcards })}`,
      to: '/study/weak', cta: t(lang, 'dashboard.weakCards'), accent: false
    }
  })()

  return (
    <div className="w-full max-w-5xl xl:max-w-6xl mx-auto px-8 py-8 flex flex-col h-full min-h-0">
      <div className="shrink-0 mb-7">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] mb-1" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'nav.dashboard')}</p>
        <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>
          {(() => {
            const h = new Date().getHours()
            const greeting = h < 12 ? t(lang, 'dashboard.greetingMorning') : h < 17 ? t(lang, 'dashboard.greetingAfternoon') : t(lang, 'dashboard.greetingEvening')
            const name = user?.email?.split('@')[0] ?? ''
            const display = name.charAt(0).toUpperCase() + name.slice(1)
            return `${greeting}${display ? `, ${display}` : ''}.`
          })()}
        </h1>
        <p className="text-sm mt-1" style={{ color: 'rgb(var(--fl-t2))' }}>
          {t(lang, 'dashboard.whatStudy')}
        </p>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl text-sm border" style={{ background: 'rgba(239,68,68,0.07)', borderColor: 'rgba(239,68,68,0.15)', color: '#F87171', borderRadius: '12px' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="h-36 rounded-2xl border animate-pulse" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', borderRadius: '16px' }} />
          <div className="grid grid-cols-2 gap-3">
            {[1, 2].map((i) => <div key={i} className="rounded-xl border h-24 animate-pulse" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', borderRadius: '16px' }} />)}
          </div>
        </div>
      ) : stats && stats.totalTopics === 0 ? (
        <div className="flex flex-col items-center justify-center flex-1 text-center py-16 px-8 rounded-2xl border" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', borderStyle: 'dashed', borderRadius: '16px' }}>
          <div className="w-20 h-20 rounded-2xl flex items-center justify-center mb-5" style={{ background: 'rgba(99,102,241,0.10)', border: '1px solid rgba(99,102,241,0.18)' }}>
            <span style={{ fontSize: 36 }}>✦</span>
          </div>
          <h2 className="text-xl font-semibold mb-2 tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'dashboard.welcome')}</h2>
          <p className="text-sm mb-8 max-w-sm leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
            {t(lang, 'dashboard.welcomeDesc')}
          </p>
          <Link to="/topics" className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold text-white" style={{ background: 'rgb(var(--fl-accent))', boxShadow: '0 4px 16px rgba(99,102,241,0.35)' }}>
            {t(lang, 'dashboard.createFirst')}
          </Link>
        </div>
      ) : stats && focus ? (
        <div className="flex-1 flex flex-col gap-5 min-h-0">
          <section className="shrink-0">
            <Link
              to={focus.to}
              className="block rounded-2xl border p-7 md:p-8 transition-all duration-100 group"
              style={{
                background: 'rgb(var(--fl-surface))',
                borderColor: focus.accent ? 'rgb(var(--fl-accent) / 0.24)' : 'rgb(var(--fl-border) / 0.08)',
                borderRadius: '16px',
                boxShadow: focus.accent ? '0 8px 32px rgba(0,0,0,0.18), 0 0 0 1px rgba(99,102,241,0.08)' : '0 1px 3px rgba(0,0,0,0.08)',
              }}
            >
              <div className="flex items-start justify-between gap-6">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] mb-2" style={{ color: focus.accent ? 'rgb(var(--fl-accent))' : 'rgb(var(--fl-t3))' }}>
                    {focus.title === t(lang, 'dashboard.allSet') ? t(lang, 'dashboard.allSet') : t(lang, 'dashboard.nextUp')}
                  </p>
                  <h2 className="text-2xl md:text-[28px] font-bold tracking-tight leading-tight" style={{ color: 'rgb(var(--fl-t1))' }}>
                    {focus.title}
                  </h2>
                  <p className="text-[15px] mt-2 leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
                    {focus.sub}
                  </p>
                  <p className="text-xs mt-3 flex items-center gap-2 flex-wrap" style={{ color: 'rgb(var(--fl-t2))' }}>
                    <span>{focus.meta}</span>
                    <span className="w-1 h-1 rounded-full" style={{ background: 'rgb(var(--fl-border) / 0.20)' }} />
                    <span>{t(lang, 'dashboard.cardsInLibrary', { count: stats.totalFlashcards })}</span>
                  </p>
                </div>
                <span
                  className="shrink-0 inline-flex items-center gap-1.5 px-6 py-3 rounded-xl text-[15px] font-semibold text-white transition-all duration-100 group-hover:brightness-110 shadow-sm"
                  style={{ background: 'rgb(var(--fl-accent))', boxShadow: '0 4px 16px rgba(99,102,241,0.35)' }}
                >
                  {focus.cta} <span aria-hidden>→</span>
                </span>
              </div>
            </Link>
          </section>

          <section className="shrink-0 space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <SCard label={t(lang, 'dashboard.today')} value={stats.reviewsToday} sub={stats.reviewsToday === 0 ? t(lang, 'dashboard.begin') : t(lang, 'dashboard.keepGoing')} accent={stats.reviewsToday > 0 ? '#818CF8' : undefined} />
              <SCard label={t(lang, 'common.streak')} value={`${stats.currentStreak}d`} sub={stats.currentStreak === 0 ? t(lang, 'dashboard.begin') : `${stats.currentStreak}d`} accent={stats.currentStreak > 0 ? '#F59E0B' : undefined} />
              <SCard label={t(lang, 'dashboard.best')} value={`${stats.longestStreak}d`} sub={t(lang, 'dashboard.best')} />
            </div>
            <ContributionHeatmap data={heatmap} />
          </section>
        </div>
      ) : null}
    </div>
  )
}
