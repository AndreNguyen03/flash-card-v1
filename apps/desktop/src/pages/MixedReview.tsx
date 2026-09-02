import { t } from '@flashlearn/shared-utils'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Coffee, Zap, Database, Bot, Layers } from 'lucide-react'
import { toast } from 'sonner'
import { useAppStore } from '../store'
import { topicsApi } from '../api/topics'
import { flashcardsApi } from '../api/flashcards'
import type { Flashcard, ReviewRating, Topic } from '@flashlearn/shared-types'

function TopicPillIcon({ name }: { name: string }) {
  const k = name.toLowerCase()
  const cls = 'w-5 h-5 stroke-[1.6]'
  if (k.includes('java')) return <Coffee className={cls} />
  if (k.includes('kafka')) return <Zap className={cls} />
  if (k.includes('sql') || k.includes('database')) return <Database className={cls} />
  if (k.includes('ai') || k.includes('ml')) return <Bot className={cls} />
  return <Layers className={cls} />
}

type FlipState = 'idle' | 'squishing' | 'expanding'

function shuffle<T>(a: T[]): T[] {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]]
  }
  return r
}

export default function MixedReview() {
  const navigate = useNavigate()
  const lang = useAppStore((s: any) => s.language) as 'vi'|'en'
  const user     = useAppStore((s) => s.user)

  const RATINGS: { label: string; value: ReviewRating; bg: string; hover: string; text: string; k: string; border: string; hint: string }[] = [
    { label: t(lang, 'study.again'), value: 'again', bg: 'rgb(var(--fl-elev))', hover: 'rgb(var(--fl-surface))', text: 'rgb(var(--fl-t2))', k: '1', border: 'rgb(var(--fl-border) / 0.10)', hint: lang === 'vi' ? '~10 phút' : '~10 min' },
    { label: t(lang, 'study.hard'),  value: 'hard',  bg: 'rgb(var(--fl-elev))', hover: 'rgb(var(--fl-surface))', text: 'rgb(var(--fl-t2))', k: '2', border: 'rgb(var(--fl-border) / 0.10)', hint: lang === 'vi' ? '~1 ngày' : '~1 day' },
    { label: t(lang, 'study.good'),  value: 'good',  bg: 'rgb(var(--fl-accent))', hover: 'rgb(var(--fl-accent) / 0.9)', text: '#fff', k: '3', border: 'transparent', hint: lang === 'vi' ? '~3 ngày' : '~3 days' },
    { label: t(lang, 'study.easy'),  value: 'easy',  bg: 'rgba(99,102,241,0.12)', hover: 'rgba(99,102,241,0.18)', text: '#818CF8', k: '4', border: 'rgba(99,102,241,0.18)', hint: lang === 'vi' ? '~1 tuần' : '~1 week' },
  ]

  // Selection
  const [topics, setTopics]           = useState<Topic[]>([])
  const [cardCounts, setCardCounts]   = useState<Record<string, number>>({})
  const [selected, setSelected]       = useState<Set<string>>(new Set())
  const [loadingTopics, setLoadingTopics] = useState(true)
  const [starting, setStarting]       = useState(false)

  // Study
  const [cards, setCards]             = useState<Flashcard[]>([])
  const [phase, setPhase]             = useState<'select' | 'study'>('select')
  const [index, setIndex]             = useState(0)
  const [showingBack, setShowingBack] = useState(false)
  const [revealed, setRevealed]       = useState(false)
  const [flipState, setFlipState]     = useState<FlipState>('idle')
  const [done, setDone]               = useState(false)
  const [ratingCounts, setRatingCounts] = useState({ again: 0, hard: 0, good: 0, easy: 0 })
  const [error, setError]             = useState<string | null>(null)

  const loadTopics = useCallback(async () => {
    if (!user) return
    try {
      setLoadingTopics(true)
      const data = await topicsApi.getAll(user.id)
      setTopics(data)
      setCardCounts(await flashcardsApi.getCountsByTopics(data.map((t) => t.id)))
    } catch (err) { setError(err instanceof Error ? err.message : t(lang, 'common.failedLoad')) }
    finally { setLoadingTopics(false) }
  }, [user, lang])

  useEffect(() => { loadTopics() }, [loadTopics])

  const toggleTopic = (id: string) =>
    setSelected((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n })
  const toggleAll = () => {
    const w = topics.filter((t) => (cardCounts[t.id] ?? 0) > 0).map((t) => t.id)
    setSelected(selected.size === w.length ? new Set() : new Set(w))
  }

  const handleStart = async () => {
    if (!selected.size) return
    try {
      setStarting(true); setError(null)
      const data = await flashcardsApi.getByTopics([...selected])
      setCards(shuffle(data)); setIndex(0); setShowingBack(false); setRevealed(false)
      setFlipState('idle'); setDone(false); setPhase('study')
    } catch (err) { setError(err instanceof Error ? err.message : t(lang, 'common.failedLoad')) }
    finally { setStarting(false) }
  }

  const handleFlip = () => { if (flipState !== 'idle') return; setFlipState('squishing') }
  const handleTransitionEnd = () => {
    if (flipState === 'squishing') {
      const toBack = !showingBack; setShowingBack(toBack)
      if (toBack && !revealed) setRevealed(true); setFlipState('expanding')
    } else if (flipState === 'expanding') setFlipState('idle')
  }
  const handleRate = async (rating: ReviewRating) => {
    if (flipState !== 'idle') return
    try { await flashcardsApi.review(cards[index], rating) } catch { toast.error(t(lang, 'study.failedSave')) }
    const next = index + 1
    setRatingCounts(prev => ({ ...prev, [rating]: prev[rating] + 1 }))
    if (next >= cards.length) { setDone(true); toast.success(t(lang, 'study.sessionComplete', { count: cards.length }), { description: t(lang, 'study.cardsReviewed', { count: cards.length }) }) }
    else { setIndex(next); setShowingBack(false); setRevealed(false); setFlipState('idle') }
  }

  const handleSkip = () => {
    if (cards.length <= 1 || flipState !== 'idle') return
    const updated = [...cards]
    const [skipped] = updated.splice(index, 1)
    const nextIdx = index >= updated.length ? 0 : index
    updated.push(skipped)
    setCards(updated); setIndex(nextIdx); setShowingBack(false); setRevealed(false); setFlipState('idle')
  }

  // Keyboard
  useEffect(() => {
    if (phase !== 'study') return
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !showingBack && flipState === 'idle') { e.preventDefault(); handleFlip() }
      if (revealed && flipState === 'idle' && ['1','2','3','4'].includes(e.key)) {
        const m: Record<string, ReviewRating> = { '1':'again','2':'hard','3':'good','4':'easy' }; handleRate(m[e.key])
      }
      if (e.code === 'Space' && showingBack && flipState === 'idle') { e.preventDefault(); handleFlip() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, showingBack, revealed, flipState, index, cards])

  if (!user) return null

  // ── Selection — pills/cards thay vì checkbox form ──────────────────
  if (phase === 'select') {
    const withCards = topics.filter((t) => (cardCounts[t.id] ?? 0) > 0)
    const allSel    = withCards.length > 0 && selected.size === withCards.length
    const total     = [...selected].reduce((s, id) => s + (cardCounts[id] ?? 0), 0)

    return (
      <div className="w-full max-w-5xl xl:max-w-6xl mx-auto px-8 py-8 space-y-6">
        {/* ── Page header ── */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'study.mixedTitle')}</h1>
            <p className="text-sm mt-1" style={{ color: 'rgb(var(--fl-t2))' }}>{t(lang, 'study.mixedDesc')}</p>
          </div>
          {!loadingTopics && withCards.length > 0 && (
            <button onClick={toggleAll} className="shrink-0 text-sm font-medium px-4 py-2 rounded-xl border transition-colors" style={{ color: 'rgb(var(--fl-accent))', borderColor: 'rgb(var(--fl-border) / 0.10)', background: 'rgb(var(--fl-surface))' }}>
              {allSel ? t(lang, 'study.deselectAll') : t(lang, 'study.selectAll')}
            </button>
          )}
        </div>

        {error && <div className="px-4 py-3 rounded-xl text-sm border" style={{ background: 'rgba(239,68,68,0.07)', borderColor: 'rgba(239,68,68,0.15)', color: '#F87171' }}>{error}</div>}

        {loadingTopics ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{[1,2,3,4,5,6].map((i) => <div key={i} className="h-24 rounded-2xl animate-pulse" style={{ background: 'rgb(var(--fl-surface))' }} />)}</div>
        ) : topics.length === 0 ? (
          <div className="flex flex-col items-center text-center py-16 px-8 rounded-2xl border border-dashed" style={{ borderColor: 'rgb(var(--fl-border) / 0.12)', background: 'rgb(var(--fl-surface))', borderRadius: '16px' }}>
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ background: 'rgba(99,102,241,0.10)', border: '1px solid rgba(99,102,241,0.16)' }}>
              <Layers className="w-8 h-8" style={{ color: 'rgb(var(--fl-accent))' }} />
            </div>
            <h3 className="text-base font-semibold mb-1" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'topics.noTopics')}</h3>
            <p className="text-sm mb-1 max-w-sm leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
              {t(lang, 'topics.noTopicsDesc')}
            </p>
            <p className="text-xs mb-6" style={{ color: 'rgb(var(--fl-t3))' }}>{lang==='vi'?'Tạo chủ đề đầu tiên để có thể ôn tổng hợp.':'Create your first topic to use Mixed Review.'}</p>
            <div className="flex gap-2">
              <button onClick={() => navigate('/topics')} className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-semibold text-white hover:brightness-110 transition-all" style={{ background: 'rgb(var(--fl-accent))', boxShadow: '0 2px 10px rgba(99,102,241,0.30)' }}>
                {t(lang, 'dashboard.createFirst')}
              </button>
              <button onClick={() => navigate('/topics')} className="px-5 py-2.5 rounded-xl text-sm font-medium border" style={{ background: 'rgb(var(--fl-elev))', borderColor: 'rgb(var(--fl-border) / 0.10)', color: 'rgb(var(--fl-t2))' }}>
                {t(lang, 'nav.topics')}
              </button>
            </div>
          </div>
        ) : withCards.length === 0 ? (
          <div className="flex flex-col items-center text-center py-16 px-8 rounded-2xl border border-dashed" style={{ borderColor: 'rgb(var(--fl-border) / 0.12)', background: 'rgb(var(--fl-surface))', borderRadius: '16px' }}>
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ background: 'rgba(245,158,11,0.10)', border: '1px solid rgba(245,158,11,0.16)' }}>
              <Layers className="w-8 h-8" style={{ color: '#F59E0B' }} />
            </div>
            <h3 className="text-base font-semibold mb-1" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'topicDetail.noCards')}</h3>
            <p className="text-sm mb-1 max-w-sm leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
              {lang==='vi'?'Các chủ đề của bạn chưa có thẻ nào. Thêm thẻ để bắt đầu ôn tổng hợp.':'Your topics have no cards yet. Add cards to start Mixed Review.'}
            </p>
            <p className="text-xs mb-6" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'topicDetail.noCardsDesc')}</p>
            <div className="flex gap-2">
              <button onClick={() => navigate('/topics')} className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-semibold text-white hover:brightness-110 transition-all" style={{ background: 'rgb(var(--fl-accent))' }}>
                {t(lang, 'topics.aiImport')}
              </button>
              <button onClick={() => navigate('/topics')} className="px-5 py-2.5 rounded-xl text-sm font-medium border" style={{ background: 'rgb(var(--fl-elev))', borderColor: 'rgb(var(--fl-border) / 0.10)', color: 'rgb(var(--fl-t2))' }}>
                {t(lang, 'common.back')}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 lg:grid-cols-4 gap-4 min-h-[38vh] content-start py-2">
              {topics.map((topic) => {
                const count = cardCounts[topic.id] ?? 0
                const isSel = selected.has(topic.id)
                const dis   = count === 0
                return (
                  <button
                    key={topic.id}
                    onClick={() => !dis && toggleTopic(topic.id)}
                    disabled={dis}
                    className={`group relative flex flex-col items-center gap-3 p-6 rounded-2xl border text-center transition-all duration-100 disabled:opacity-30 ${isSel ? 'scale-[1.02]' : 'hover:scale-[1.01]'}`}
                    style={{
                      background: isSel ? 'rgb(var(--fl-accent) / 0.10)' : 'rgb(var(--fl-surface))',
                      borderColor: isSel ? 'rgb(var(--fl-accent) / 0.22)' : 'rgb(var(--fl-border) / 0.08)',
                      borderRadius: '16px',
                      boxShadow: isSel ? '0 4px 16px rgba(99,102,241,0.12)' : '0 1px 3px rgba(0,0,0,0.06)',
                    }}
                  >
                    {isSel && <span className="absolute top-2 right-2 w-5 h-5 rounded-full flex items-center justify-center" style={{ background: 'rgb(var(--fl-accent))', color: '#fff' }}><svg viewBox="0 0 10 10" width={10} height={10} fill="none" stroke="white" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="M1.5 5l2.5 2.5 5-5"/></svg></span>}
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: isSel ? 'rgb(var(--fl-accent) / 0.14)' : 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.06)', color: isSel ? 'rgb(var(--fl-accent))' : 'rgb(var(--fl-t2))' }}>
                      <TopicPillIcon name={topic.name} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold leading-tight" style={{ color: 'rgb(var(--fl-t1))' }}>{topic.name}</p>
                      <p className="text-xs mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'topics.cardCount', { count })}</p>
                    </div>
                  </button>
                )
              })}
            </div>

            <div className="rounded-xl border p-4 flex items-center justify-between" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', borderRadius: '16px' }}>
              <p className="text-sm" style={{ color: 'rgb(var(--fl-t2))' }}>
                {selected.size === 0 ? t(lang, 'study.selectToStart') : t(lang, 'study.selectedSummary' as any, { count: selected.size, total } as any) || `${selected.size} topics · ${total} ${total === 1 ? t(lang, 'common.card') : t(lang, 'common.cards')}`}
              </p>
              <span className="text-xs px-2 py-1 rounded-full" style={{ background: 'rgb(var(--fl-elev))', color: 'rgb(var(--fl-t3))' }}>{t(lang, 'topics.cardCount', { count: total })}</span>
            </div>

            <button
              onClick={handleStart}
              disabled={!selected.size || starting}
              className="w-full py-3.5 rounded-xl text-sm font-medium text-white transition-all duration-100 disabled:opacity-40 hover:brightness-110"
              style={{ background: 'rgb(var(--fl-accent))' }}
            >
              {starting ? t(lang, 'study.building') : selected.size === 0 ? t(lang, 'study.selectToStart') : t(lang, 'study.startReview', { count: total })}
            </button>
          </>
        )}
      </div>
    )
  }

  // ── Done ────────────────────────────────────────────────────
  if (done) {
    const total = cards.length
    const bars = [
      { label: t(lang, 'common.good'), count: ratingCounts.good + ratingCounts.easy, color: '#34D399', bg: 'rgba(52,211,153,0.10)' },
      { label: t(lang, 'study.hard'),        count: ratingCounts.hard,                     color: '#F59E0B', bg: 'rgba(245,158,11,0.10)' },
      { label: t(lang, 'study.again'),       count: ratingCounts.again,                    color: '#F87171', bg: 'rgba(248,113,113,0.10)' },
    ]
    return (
      <div className="flex flex-col items-center justify-center h-full p-8 text-center">
        <div className="w-20 h-20 rounded-full flex items-center justify-center mb-6" style={{ background: 'rgba(52,211,153,0.12)', border: '2px solid rgba(52,211,153,0.24)' }}>
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#34D399" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <h2 className="text-2xl font-bold tracking-tight mb-1.5" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'study.allCaughtUp')}</h2>
        <p className="text-sm mb-8 max-w-xs leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
          {t(lang, 'study.sessionCompleteMixed', { count: total })}
        </p>
        <div className="w-full max-w-sm space-y-3 mb-8">
          {bars.map(({ label, count, color, bg }) => (
            <div key={label}>
              <div className="flex justify-between mb-1.5">
                <span className="text-xs font-medium" style={{ color: 'rgb(var(--fl-t2))' }}>{label}</span>
                <span className="text-xs font-semibold tabular-nums" style={{ color }}>{count} / {total}</span>
              </div>
              <div className="h-2 rounded-full overflow-hidden" style={{ background: bg }}>
                <div className="h-2 rounded-full transition-all duration-500" style={{ width: total > 0 ? `${(count / total) * 100}%` : '0%', background: color }} />
              </div>
            </div>
          ))}
        </div>
        <div className="flex gap-3">
          <button onClick={() => navigate('/')} className="px-5 py-2.5 rounded-xl text-sm font-medium transition-colors" style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.10)', color: 'rgb(var(--fl-t2))' }}>
            {t(lang, 'study.takeBreak')}
          </button>
          <button onClick={() => { setPhase('select'); setDone(false); setRatingCounts({ again: 0, hard: 0, good: 0, easy: 0 }) }} className="px-5 py-2.5 rounded-xl text-sm font-medium text-white transition-colors hover:brightness-110" style={{ background: 'rgb(var(--fl-accent))', boxShadow: '0 4px 16px rgba(99,102,241,0.30)' }}>
            {t(lang, 'study.newSession')}
          </button>
        </div>
      </div>
    )
  }

  // ── Study ───────────────────────────────────────────────────
  const card = cards[index]
  const progress = ((index + 1) / cards.length) * 100

  return (
    <div className="flex flex-col p-8 max-w-2xl mx-auto" style={{ minHeight: '100vh' }}>
      <div className="flex justify-between items-center mb-2 shrink-0">
        <button onClick={() => setPhase('select')} className="text-xs" style={{ color: 'rgb(var(--fl-t3))' }}>← {t(lang, 'study.mixedTitle')}</button>
        <span className="text-xs tabular-nums" style={{ color: 'rgb(var(--fl-t3))' }}>{index + 1} / {cards.length}</span>
      </div>
      <div className="h-px mt-4 mb-8 shrink-0 rounded-full overflow-hidden" style={{ background: 'rgb(var(--fl-border) / 0.12)' }}>
        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${progress}%`, background: 'rgb(var(--fl-accent))' }} />
      </div>
      <div className="flex-1 mb-4 flex items-center justify-center" style={{ perspective: '1000px' }}>
        <div
          onClick={handleFlip}
          onTransitionEnd={handleTransitionEnd}
          role="button" tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleFlip() } }}
          className="relative w-full max-w-[650px] h-[420px] max-h-[45vh] cursor-pointer select-none"
          style={{ transformStyle: 'preserve-3d', transform: `rotateY(${flipState === 'squishing' ? 90 : showingBack ? 180 : 0}deg)`, transition: `transform ${flipState === 'squishing' ? '0.15s ease-in' : '0.15s ease-out'}` }}
        >
          <div className="absolute inset-0 flex flex-col items-center justify-center px-10 py-12 border" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.10)', borderRadius: '16px', boxShadow: '0 0 0 1px rgba(99,102,241,0.08), 0 8px 32px rgba(0,0,0,0.28), 0 0 48px rgba(99,102,241,0.10)', backfaceVisibility: 'hidden' }}>
            <p className="text-xl font-semibold leading-relaxed text-center whitespace-pre-wrap" style={{ color: 'rgb(var(--fl-t1))' }}>{card.question}</p>
            <p className="absolute bottom-5 text-[10px] font-medium uppercase tracking-wide" style={{ color: '#8B919E' }}>{revealed ? t(lang, 'study.spaceToFlip') : t(lang, 'study.spaceToReveal')}</p>
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center px-10 py-12 border" style={{ background: 'rgb(var(--fl-elev))', borderColor: 'rgb(var(--fl-border) / 0.10)', borderRadius: '16px', boxShadow: '0 0 0 1px rgba(99,102,241,0.08), 0 8px 32px rgba(0,0,0,0.28), 0 0 48px rgba(99,102,241,0.10)', backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
            <p className="absolute top-5 text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: 'rgb(var(--fl-accent))' }}>{t(lang, 'common.answer')}</p>
            <p className="text-base font-normal leading-relaxed text-center whitespace-pre-wrap" style={{ color: 'rgb(var(--fl-t2))' }}>{card.answer}</p>
            <p className="absolute bottom-5 text-[10px] font-medium uppercase tracking-wide" style={{ color: '#8B919E' }}>{t(lang, 'study.spaceToFlip')}</p>
          </div>
        </div>
      </div>
      {cards.length > 1 && (
        <div className="flex justify-center mb-2 shrink-0">
          <button onClick={handleSkip} className="px-5 py-2 rounded-full text-sm font-medium transition-all duration-100" style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.10)', color: 'rgb(var(--fl-t2))' }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.20)'; (e.currentTarget as HTMLElement).style.color = 'rgb(var(--fl-t1))' }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.10)'; (e.currentTarget as HTMLElement).style.color = 'rgb(var(--fl-t2))' }}>
            {t(lang, 'study.skip')}
          </button>
        </div>
      )}
      <div className="grid grid-cols-4 gap-3 shrink-0">
        {RATINGS.map(({ label, value, bg, hover, text, k, border, hint }) => (
          <button key={value} onClick={() => revealed && handleRate(value)} disabled={!revealed} className="py-3 text-sm font-medium transition-all duration-100 flex flex-col items-center justify-center gap-0.5 disabled:opacity-40 disabled:cursor-not-allowed" style={{ background: bg, color: text, borderRadius: '12px', border: `1px solid ${border}`, opacity: revealed ? 1 : 0.55 }}
            onMouseEnter={(e) => { if(revealed) (e.currentTarget as HTMLElement).style.background = hover }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = bg }}>
            <span className="text-[11px] font-bold opacity-50">{k}</span>
            <span>{label}</span>
            <span className="text-[10px] opacity-50 font-normal">{hint}</span>
          </button>
        ))}
      </div>
      {!revealed && <p className="text-xs text-center mt-2" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'study.spaceToReveal')} · 1-4</p>}
    </div>
  )
}
