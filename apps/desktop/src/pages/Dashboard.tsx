import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAppStore } from '../store'
import { dashboardApi, getHeatmap } from '../api/dashboard'
import { useRealtimeSync } from '../hooks/useRealtimeSync'
import { ContributionHeatmap } from '../components/ui/heatmap'
import type { DashboardStats } from '@flashlearn/shared-types'

function SectionLabel({ children }: { children: string }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] mb-3" style={{ color: 'rgb(var(--fl-t3))' }}>
      {children}
    </p>
  )
}

function SCard({
  label, value, sub, to, accent, onClick,
}: {
  label: string; value: string | number; sub?: string; to?: string; accent?: string; onClick?: () => void
}) {
  const inner = (
    <div
      className="rounded-xl border p-5 flex flex-col gap-1.5 transition-all duration-100"
      style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', borderRadius: '16px' }}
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
  title, count, cta, to, emptyHint, busy,
}: {
  title: string; count: number; cta: string; to: string; emptyHint: string; busy?: boolean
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
            <span className="text-base font-medium ml-1.5" style={{ color: 'rgb(var(--fl-t3))' }}>{count === 1 ? 'card' : 'cards'}</span>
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
        {hasCards ? (title === 'Due Today' ? 'Ready for review — spaced repetition picks this moment.' : 'Cards with >30% error rate — strengthen them.') : emptyHint}
      </p>
    </Link>
  )
}

export default function Dashboard() {
  const user = useAppStore((s) => s.user)
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [heatmap, setHeatmap] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    try {
      setLoading(true); setError(null)
      const [s, h] = await Promise.all([dashboardApi.getStats(user.id), getHeatmap(user.id)])
      setStats(s); setHeatmap(h)
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load stats') }
    finally { setLoading(false) }
  }, [user])

  useEffect(() => { load() }, [load])
  useRealtimeSync(user?.id, ['topics', 'flashcards', 'review_logs'], load)

  if (!user) return null

  // Determine primary focus: Weak > Due > progress — gọn nhưng giàu thông tin
  const focus = (() => {
    if (!stats) return null
    const est = (n: number) => `~${Math.max(2, Math.ceil(n * 1.2))} min`
    if (stats.weakFlashcards > 0) return {
      title: 'Strengthen Weak Cards',
      sub: `${stats.weakFlashcards} ${stats.weakFlashcards === 1 ? 'card needs' : 'cards need'} attention`,
      meta: `${stats.dueFlashcards} due · ${stats.weakFlashcards} weak · ${est(stats.weakFlashcards)} · ${stats.reviewsToday} done today`,
      to: '/study/weak', cta: 'Start Review', accent: true
    }
    if (stats.dueFlashcards > 0) return {
      title: 'Due Today',
      sub: `${stats.dueFlashcards} ${stats.dueFlashcards === 1 ? 'card due' : 'cards due'} · keep your streak alive`,
      meta: `${stats.dueFlashcards} due · ${stats.weakFlashcards} weak · ${est(stats.dueFlashcards)} · streak ${stats.currentStreak}d`,
      to: '/study/due', cta: 'Study Now', accent: true
    }
    if (stats.reviewsToday === 0) return {
      title: 'Start fresh',
      sub: 'No cards due — build a mixed session from your library',
      meta: `${stats.totalFlashcards} cards in ${stats.totalTopics} topics`,
      to: '/study/mixed', cta: 'Mixed Review', accent: false
    }
    return {
      title: 'All caught up',
      sub: `You reviewed ${stats.reviewsToday} today`,
      meta: `Best streak ${stats.longestStreak}d · ${stats.totalFlashcards} cards total`,
      to: '/study/weak', cta: 'Review Weak', accent: false
    }
  })()

  return (
    <div className="w-full max-w-5xl xl:max-w-6xl mx-auto px-8 py-8 flex flex-col h-full min-h-0">
      {/* ── Page header ── */}
      <div className="shrink-0 mb-7">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] mb-1" style={{ color: 'rgb(var(--fl-t3))' }}>Dashboard</p>
        <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>
          {(() => {
            const h = new Date().getHours()
            const greeting = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
            const name = user?.email?.split('@')[0] ?? ''
            const display = name.charAt(0).toUpperCase() + name.slice(1)
            return `${greeting}${display ? `, ${display}` : ''}.`
          })()}
        </h1>
        <p className="text-sm mt-1" style={{ color: 'rgb(var(--fl-t2))' }}>
          What should you study right now?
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
          <h2 className="text-xl font-semibold mb-2 tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>Welcome to FlashLearn</h2>
          <p className="text-sm mb-8 max-w-sm leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
            Create your first topic to start building a flashcard library. Add cards, then study with spaced repetition.
          </p>
          <Link to="/topics" className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold text-white" style={{ background: 'rgb(var(--fl-accent))', boxShadow: '0 4px 16px rgba(99,102,241,0.35)' }}>
            Create your first topic →
          </Link>
        </div>
      ) : stats && focus ? (
        <div className="flex-1 flex flex-col gap-5 min-h-0">
          {/* ── 1. PRIMARY FOCUS — to hơn, nổi bật */}
          <section className="shrink-0">
            <SectionLabel>Today&apos;s Focus</SectionLabel>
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
                    {focus.title === 'All caught up' ? "You're all set" : 'Next up'}
                  </p>
                  <h2 className="text-2xl md:text-[28px] font-bold tracking-tight leading-tight" style={{ color: 'rgb(var(--fl-t1))' }}>
                    {focus.title}
                  </h2>
                  <p className="text-[15px] mt-2 leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
                    {focus.sub}
                  </p>
                  <p className="text-xs mt-3 flex items-center gap-2 flex-wrap" style={{ color: 'rgb(var(--fl-t3))' }}>
                    <span>{focus.meta}</span>
                    <span className="w-1 h-1 rounded-full" style={{ background: 'rgb(var(--fl-border) / 0.20)' }} />
                    <span>{stats.totalFlashcards} cards in library</span>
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

          {/* ── 2. Due / Weak — secondary */}
          <section className="shrink-0">
            <SectionLabel>Review queue</SectionLabel>
            <div className="grid grid-cols-2 gap-3">
              <FocusCard title="Due Today" count={stats.dueFlashcards} cta="Study now →" to="/study/due" emptyHint="All caught up." />
              <FocusCard title="Weak Cards" count={stats.weakFlashcards} cta="Strengthen →" to="/study/weak" emptyHint="No weak cards." />
            </div>
          </section>

          {/* ── 3. Progress — gọn 1 hàng */}
          <section className="shrink-0">
            <SectionLabel>Progress</SectionLabel>
            <div className="grid grid-cols-3 gap-3">
              <SCard label="Reviewed today" value={stats.reviewsToday} sub={stats.reviewsToday === 0 ? 'Start' : 'Keep going'} accent={stats.reviewsToday > 0 ? '#818CF8' : undefined} />
              <SCard label="Streak" value={`${stats.currentStreak}d`} sub={stats.currentStreak === 0 ? 'Begin' : `${stats.currentStreak}d run`} accent={stats.currentStreak > 0 ? '#F59E0B' : undefined} />
              <SCard label="Best" value={`${stats.longestStreak}d`} sub="Personal best" />
            </div>
          </section>

          <div className="shrink-0">
            <ContributionHeatmap data={heatmap} />
          </div>
        </div>
      ) : null}
    </div>
  )
}
