import { t } from '@flashlearn/shared-utils'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAppStore } from '../store'
import { flashcardsApi } from '../api/flashcards'
import type { Flashcard, ReviewRating } from '@flashlearn/shared-types'

type FlipState = 'idle' | 'squishing' | 'expanding'

function errorRate(c: Flashcard) {
  const t = c.correctCount + c.wrongCount
  return t === 0 ? 0 : c.wrongCount / t
}

export default function WeakCards() {
  const navigate = useNavigate()
  const lang = useAppStore((s: any) => s.language) as 'vi'|'en'
  const user     = useAppStore((s) => s.user)

  const RATINGS: { label: string; value: ReviewRating; bg: string; hover: string; text: string; k: string; border: string; hint: string }[] = [
    { label: t(lang, 'study.again'), value: 'again', bg: 'rgb(var(--fl-elev))', hover: 'rgb(var(--fl-surface))', text: 'rgb(var(--fl-t2))', k: '1', border: 'rgb(var(--fl-border) / 0.10)', hint: lang === 'vi' ? '~10 phút' : '~10 min' },
    { label: t(lang, 'study.hard'),  value: 'hard',  bg: 'rgb(var(--fl-elev))', hover: 'rgb(var(--fl-surface))', text: 'rgb(var(--fl-t2))', k: '2', border: 'rgb(var(--fl-border) / 0.10)', hint: lang === 'vi' ? '~1 ngày' : '~1 day' },
    { label: t(lang, 'study.good'),  value: 'good',  bg: 'rgb(var(--fl-accent))', hover: 'rgb(var(--fl-accent) / 0.9)', text: '#fff', k: '3', border: 'transparent', hint: lang === 'vi' ? '~3 ngày' : '~3 days' },
    { label: t(lang, 'study.easy'),  value: 'easy',  bg: 'rgba(99,102,241,0.12)', hover: 'rgba(99,102,241,0.18)', text: '#818CF8', k: '4', border: 'rgba(99,102,241,0.18)', hint: lang === 'vi' ? '~1 tuần' : '~1 week' },
  ]

  const [cards, setCards]             = useState<Flashcard[]>([])
  const [index, setIndex]             = useState(0)
  const [showingBack, setShowingBack] = useState(false)
  const [revealed, setRevealed]       = useState(false)
  const [flipState, setFlipState]     = useState<FlipState>('idle')
  const [done, setDone]               = useState(false)
  const [loading, setLoading]         = useState(true)
  const [error, setError]             = useState<string | null>(null)
  const [ratingCounts, setRatingCounts] = useState({ again: 0, hard: 0, good: 0, easy: 0 })

  const load = useCallback(async () => {
    if (!user) return
    try {
      setLoading(true); setError(null)
      const data = await flashcardsApi.getWeak(user.id)
      setCards(data); setIndex(0); setShowingBack(false); setRevealed(false); setFlipState('idle'); setDone(false)
    } catch (err) { setError(err instanceof Error ? err.message : t(lang, 'common.failedLoad')) }
    finally { setLoading(false) }
  }, [user, lang])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !showingBack && flipState === 'idle') { e.preventDefault(); handleFlip() }
      if (revealed && flipState === 'idle' && ['1','2','3','4'].includes(e.key)) {
        const m: Record<string, ReviewRating> = { '1':'again','2':'hard','3':'good','4':'easy' }; handleRate(m[e.key])
      }
      if (e.code === 'Space' && showingBack && flipState === 'idle') { e.preventDefault(); handleFlip() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showingBack, revealed, flipState, index, cards])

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

  if (!user) return null
  if (loading) return <div className="flex items-center justify-center h-full p-8" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'common.loading')}</div>
  if (error)   return <div className="p-8"><p style={{ color: '#F87171' }} className="mb-4 text-sm">{error}</p><button onClick={() => navigate('/')} style={{ color: 'rgb(var(--fl-accent))' }} className="text-sm">← {t(lang, 'common.home')}</button></div>

  if (cards.length === 0) return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] p-8 text-center max-w-md mx-auto">
      <div className="w-20 h-20 rounded-2xl flex items-center justify-center mb-6" style={{ background: 'rgba(251,191,36,0.10)', border: '1px solid rgba(251,191,36,0.18)' }}>
        <span style={{ fontSize: 32 }}>✨</span>
      </div>
      <h2 className="text-xl font-semibold mb-2" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'study.noWeak')}</h2>
      <p className="text-sm leading-relaxed mb-2" style={{ color: 'rgb(var(--fl-t2))' }}>{t(lang, 'study.noWeakDesc')}</p>
      <p className="text-xs mb-8" style={{ color: 'rgb(var(--fl-t3))' }}>{lang==='vi'?'Tuyệt vời — không có thẻ nào cần củng cố! Giữ nhịp bằng ôn đến hạn hoặc tổng hợp.':'Great — no cards need strengthening! Keep momentum with Due or Mixed Review.'}</p>
      <div className="grid grid-cols-2 gap-3 w-full mb-8">
        <div className="rounded-xl border p-4 text-left" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', borderRadius: '16px' }}>
          <p className="text-[11px] font-semibold uppercase tracking-widest mb-1" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'dashboard.dueToday')}</p>
          <p className="text-xl font-semibold" style={{ color: 'rgb(var(--fl-accent))' }}>—</p>
          <p className="text-xs mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'study.dueTitle')}</p>
        </div>
        <div className="rounded-xl border p-4 text-left" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', borderRadius: '16px' }}>
          <p className="text-[11px] font-semibold uppercase tracking-widest mb-1" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'study.weakTitle')}</p>
          <p className="text-xl font-semibold" style={{ color: '#34D399' }}>0</p>
          <p className="text-xs mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>{lang==='vi'?'Đã vững':'Solid'}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3 justify-center">
        <button onClick={() => navigate('/study/due')} className="px-5 py-2.5 rounded-xl text-sm font-medium border" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' }}>{t(lang, 'study.dueTitle')}</button>
        <button onClick={() => navigate('/study/mixed')} className="px-5 py-2.5 rounded-xl text-sm font-medium text-white" style={{ background: 'rgb(var(--fl-accent))' }}>{t(lang, 'study.mixedTitle')}</button>
        <button onClick={() => navigate('/')} className="px-5 py-2.5 rounded-xl text-sm font-medium" style={{ background: 'rgb(var(--fl-elev))', color: 'rgb(var(--fl-t2))' }}>{t(lang, 'common.home')}</button>
      </div>
    </div>
  )

  if (done) return (
    <div className="flex flex-col items-center justify-center h-full p-8 text-center">
      <h2 className="text-2xl font-semibold mb-2" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'study.allCaughtUp')}</h2>
      <p className="text-sm mb-6" style={{ color: 'rgb(var(--fl-t2))' }}>{t(lang, 'study.cardsReviewed', { count: cards.length })}</p>
      <div className="flex gap-6 mb-10">
        <div className="text-center"><p className="text-xl font-bold" style={{ color: '#34D399' }}>{ratingCounts.good + ratingCounts.easy}</p><p className="text-xs mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'common.good')}</p></div>
        <div className="text-center"><p className="text-xl font-bold" style={{ color: '#FCD34D' }}>{ratingCounts.hard}</p><p className="text-xs mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'study.hard')}</p></div>
        <div className="text-center"><p className="text-xl font-bold" style={{ color: '#F87171' }}>{ratingCounts.again}</p><p className="text-xs mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'study.again')}</p></div>
      </div>
      <div className="flex gap-3">
        <button onClick={() => { load(); setRatingCounts({ again: 0, hard: 0, good: 0, easy: 0 }) }} className="px-5 py-2.5 rounded-xl text-sm font-medium text-white" style={{ background: 'rgb(var(--fl-accent))' }}>{t(lang, 'study.reviewAgain')}</button>
        <button onClick={() => navigate('/')} className="px-5 py-2.5 rounded-xl text-sm font-medium" style={{ background: 'rgb(var(--fl-elev))', color: 'rgb(var(--fl-t2))' }}>{t(lang, 'common.home')}</button>
      </div>
    </div>
  )

  const card = cards[index]
  const rate = Math.round(errorRate(card) * 100)
  const progress = ((index + 1) / cards.length) * 100

  return (
    <div className="flex flex-col p-8 max-w-2xl mx-auto" style={{ minHeight: '100vh' }}>
      <div className="flex justify-between items-center mb-2 shrink-0">
        <button onClick={() => navigate('/')} className="text-xs" style={{ color: 'rgb(var(--fl-t3))' }}>← {t(lang, 'common.home')}</button>
        <span className="text-xs tabular-nums" style={{ color: 'rgb(var(--fl-t3))' }}>{index + 1} / {cards.length}</span>
      </div>
      <div className="mb-1 flex items-baseline gap-3">
        <h1 className="text-lg font-semibold" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'study.weakTitle')}</h1>
        <span className="text-xs font-medium" style={{ color: '#F87171' }}>{t(lang, 'study.errorRate', { rate })}</span>
      </div>
      <p className="text-xs mb-1" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'study.sortedByError', { count: cards.length })}</p>
      <p className="text-xs mb-4" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'study.weakHint')}</p>
      <div className="h-px mb-8 shrink-0 rounded-full overflow-hidden" style={{ background: 'rgb(var(--fl-border) / 0.12)' }}>
        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${progress}%`, background: '#F87171' }} />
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
