import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Pencil } from 'lucide-react'
import { useAppStore } from '../store'
import { t } from '@flashlearn/shared-utils'
import { flashcardsApi } from '../api/flashcards'
import { topicsApi } from '../api/topics'
import { Progress } from '../components/ui/progress'
import type { Flashcard, ReviewRating } from '@flashlearn/shared-types'

type FlipState = 'idle' | 'squishing' | 'expanding'

export default function Study() {
  const lang = useAppStore((s) => s.language) as 'vi'|'en'
  const { topicId } = useParams<{ topicId: string }>()
  const navigate    = useNavigate()
  const user        = useAppStore((s) => s.user)

  const RATINGS: { label: string; value: ReviewRating; bg: string; hover: string; text: string; k: string; border: string; hint: string }[] = [
    { label: t(lang, 'study.again'), value: 'again', bg: 'rgb(var(--fl-elev))', hover: 'rgb(var(--fl-surface))', text: 'rgb(var(--fl-t2))', k: '1', border: 'rgb(var(--fl-border) / 0.10)', hint: lang === 'vi' ? '~10 phút' : '~10 min' },
    { label: t(lang, 'study.hard'),  value: 'hard',  bg: 'rgb(var(--fl-elev))', hover: 'rgb(var(--fl-surface))', text: 'rgb(var(--fl-t2))', k: '2', border: 'rgb(var(--fl-border) / 0.10)', hint: lang === 'vi' ? '~1 ngày' : '~1 day' },
    { label: t(lang, 'study.good'),  value: 'good',  bg: 'rgb(var(--fl-accent))', hover: 'rgb(var(--fl-accent) / 0.9)', text: '#fff', k: '3', border: 'transparent', hint: lang === 'vi' ? '~3 ngày' : '~3 days' },
    { label: t(lang, 'study.easy'),  value: 'easy',  bg: 'rgba(99,102,241,0.12)', hover: 'rgba(99,102,241,0.18)', text: '#818CF8', k: '4', border: 'rgba(99,102,241,0.18)', hint: lang === 'vi' ? '~1 tuần' : '~1 week' },
  ]

  const [topicName, setTopicName]   = useState('')
  const [cards, setCards]           = useState<Flashcard[]>([])
  const [index, setIndex]           = useState(0)
  const [showingBack, setShowingBack] = useState(false)
  const [revealed, setRevealed]     = useState(false)
  const [flipState, setFlipState]   = useState<FlipState>('idle')
  const [done, setDone]             = useState(false)
  const [loading, setLoading]       = useState(true)
  const [error, setError]           = useState<string | null>(null)
  const [ratingCounts, setRatingCounts] = useState({ again: 0, hard: 0, good: 0, easy: 0 })
  const [submitting, setSubmitting]  = useState(false)
  const [editing, setEditing]       = useState(false)
  const [formQ, setFormQ]           = useState('')
  const [formA, setFormA]           = useState('')

  const load = useCallback(async () => {
    if (!user || !topicId) return
    try {
      setLoading(true); setError(null)
      const [topic, data] = await Promise.all([topicsApi.getById(topicId), flashcardsApi.getByTopic(topicId)])
      setTopicName(topic?.name ?? '')
      setCards(data); setIndex(0); setShowingBack(false); setRevealed(false); setFlipState('idle'); setDone(false)
    } catch (err) { setError(err instanceof Error ? err.message : t(lang, 'common.failedLoad')) }
    finally { setLoading(false) }
  }, [user, topicId, lang])

  useEffect(() => { load() }, [load])

  // Keyboard: Space to reveal, 1-4 to rate
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (editing) return
      if (e.code === 'Space' && !showingBack && flipState === 'idle') { e.preventDefault(); handleFlip() }
      if (revealed && flipState === 'idle' && !submitting && ['1','2','3','4'].includes(e.key)) {
        const map: Record<string, ReviewRating> = { '1':'again','2':'hard','3':'good','4':'easy' }
        handleRate(map[e.key])
      }
      if (e.key === ' ' && showingBack) { e.preventDefault(); handleFlip() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showingBack, revealed, flipState, submitting, index, cards, editing])

  const handleFlip = () => {
    if (flipState !== 'idle') return
    setFlipState('squishing')
  }
  const handleTransitionEnd = () => {
    if (flipState === 'squishing') {
      const toBack = !showingBack
      setShowingBack(toBack)
      if (toBack && !revealed) setRevealed(true)
      setFlipState('expanding')
    } else if (flipState === 'expanding') setFlipState('idle')
  }
  const handleRate = async (rating: ReviewRating) => {
    if (flipState !== 'idle' || submitting) return
    setSubmitting(true)
    try {
      await flashcardsApi.review(cards[index], rating)
    } catch {
      toast.error(t(lang, 'study.failedSave'), { duration: 3000 })
      setSubmitting(false)
      return
    }
    setRatingCounts(prev => ({ ...prev, [rating]: prev[rating] + 1 }))
    const next = index + 1
    if (next >= cards.length) {
      setDone(true)
      toast.success(t(lang, 'study.sessionComplete', { count: cards.length }), { description: t(lang, 'study.cardsReviewed', { count: cards.length }), duration: 1800 })
    } else {
      setIndex(next); setShowingBack(false); setRevealed(false); setFlipState('idle')
      if (next % 5 === 0) toast(t(lang, 'study.progress', { current: next, total: cards.length }), { duration: 1200 })
    }
    setSubmitting(false)
  }

  const handleSkip = () => {
    if (cards.length <= 1 || flipState !== 'idle') return
    const updated = [...cards]
    const [skipped] = updated.splice(index, 1)
    const nextIdx = index >= updated.length ? 0 : index
    updated.push(skipped)
    setCards(updated); setIndex(nextIdx); setShowingBack(false); setRevealed(false); setFlipState('idle')
  }

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault()
    const c = cards[index]
    if (!c || !formQ.trim() || !formA.trim()) return
    try {
      const updated = await flashcardsApi.update(c.id, formQ.trim(), formA.trim())
      setCards(prev => prev.map((x, i) => i === index ? updated : x))
      setEditing(false)
      toast.success(t(lang, 'study.cardUpdated'))
    } catch { toast.error(t(lang, 'common.failedUpdate')) }
  }

  if (!user) return null
  if (loading) return <div className="flex items-center justify-center h-full p-8" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'common.loading')}</div>
  if (error)   return <div className="p-8 max-w-xl mx-auto"><p style={{ color: '#F87171' }} className="mb-4">{error}</p><button onClick={() => navigate(-1)} style={{ color: 'rgb(var(--fl-accent))' }} className="text-sm">← {t(lang, 'common.back')}</button></div>

  if (cards.length === 0) return (
    <div className="flex flex-col items-center justify-center h-full p-8 text-center">
      <p className="text-sm mb-4" style={{ color: 'rgb(var(--fl-t2))' }}>{t(lang, 'study.noCards')}</p>
      <button onClick={() => navigate(`/topics/${topicId}`)} className="text-sm px-4 py-2 rounded-lg font-medium text-white" style={{ background: 'rgb(var(--fl-accent))' }}>{t(lang, 'study.goTopic')}</button>
    </div>
  )

  if (done) {
    const total = cards.length
    const goodEasy = ratingCounts.good + ratingCounts.easy
    const bars = [
      { label: t(lang, 'common.good'), count: goodEasy, total, color: '#34D399', bg: 'rgba(52,211,153,0.10)' },
      { label: t(lang, 'study.hard'), count: ratingCounts.hard, total, color: '#F59E0B', bg: 'rgba(245,158,11,0.10)' },
      { label: t(lang, 'study.again'), count: ratingCounts.again, total, color: '#F87171', bg: 'rgba(248,113,113,0.10)' },
    ]
    return (
      <div className="flex flex-col items-center justify-center h-full p-8 text-center">
        {/* Icon */}
        <div className="w-20 h-20 rounded-full flex items-center justify-center mb-6" style={{ background: 'rgba(52,211,153,0.12)', border: '2px solid rgba(52,211,153,0.24)' }}>
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#34D399" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>

        <h2 className="text-2xl font-bold tracking-tight mb-1.5" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'study.allCaughtUp')}</h2>
        <p className="text-sm mb-8 max-w-xs leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
          {t(lang, 'study.sessionComplete', { count: total })}
        </p>

        {/* Progress bars */}
        <div className="w-full max-w-sm space-y-3 mb-8">
          {bars.map(({ label, count, color, bg }) => (
            <div key={label}>
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-xs font-medium" style={{ color: 'rgb(var(--fl-t2))' }}>{label}</span>
                <span className="text-xs font-semibold tabular-nums" style={{ color }}>{count} / {total}</span>
              </div>
              <div className="h-2 rounded-full overflow-hidden" style={{ background: bg }}>
                <div
                  className="h-2 rounded-full transition-all duration-500"
                  style={{ width: total > 0 ? `${(count / total) * 100}%` : '0%', background: color }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* CTAs */}
        <div className="flex gap-3">
          <button
            onClick={() => navigate('/')}
            className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all duration-100"
            style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.10)', color: 'rgb(var(--fl-t2))' }}
          >
            {lang === 'vi' ? 'Dashboard' : 'Dashboard'}
          </button>
          <button
            onClick={() => navigate(`/topics/${topicId}`)}
            className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all duration-100"
            style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.10)', color: 'rgb(var(--fl-t2))' }}
          >
            {t(lang, 'study.takeBreak')}
          </button>
          <button
            onClick={() => {
              const shuffled = [...cards].sort(() => Math.random() - 0.5)
              setCards(shuffled); setIndex(0); setShowingBack(false); setRevealed(false); setFlipState('idle'); setDone(false); setRatingCounts({ again: 0, hard: 0, good: 0, easy: 0 })
            }}
            className="px-5 py-2.5 rounded-xl text-sm font-medium text-white transition-all duration-100 hover:brightness-110"
            style={{ background: 'rgb(var(--fl-accent))', boxShadow: '0 4px 16px rgba(99,102,241,0.30)' }}
          >
            {t(lang, 'study.studyAgain')}
          </button>
        </div>
      </div>
    )
  }

  const card = cards[index]
  const progress = ((index + 1) / cards.length) * 100

  return (
    <div className="flex flex-col p-8 h-full max-w-2xl mx-auto" style={{ minHeight: '100vh' }}>
      {/* Header */}
      <div className="flex justify-between items-center mb-6 shrink-0">
        <button onClick={() => navigate(`/topics/${topicId}`)} className="text-xs transition-colors" style={{ color: 'rgb(var(--fl-t3))' }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = 'rgb(var(--fl-t2))' }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = 'rgb(var(--fl-t3))' }}>
          ← {topicName}
        </button>
        <button
          onClick={() => { setFormQ(card.question); setFormA(card.answer); setEditing(true) }}
          className="px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5"
          style={{ background: 'rgb(var(--fl-surface))', border: '1px solid rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t2))' }}
          title={t(lang, 'common.edit')}
        >
          <Pencil className="w-3 h-3" /> {t(lang, 'common.edit')}
        </button>
      </div>

      <div className="mb-2 flex justify-between items-center">
        <span className="text-[11px] font-medium" style={{ color: 'rgb(var(--fl-t3))' }}>{index + 1} / {cards.length} · {cards.length - index - 1} {t(lang, 'common.cards')}</span>
        <span className="text-[11px]" style={{ color: 'rgb(var(--fl-t3))' }}>{Math.round(progress)}%</span>
      </div>
      <Progress value={progress} className="mb-8" />

      {/* Card — 650x420, controls ngay dưới chân */}
      <div className="flex-1 mb-4 flex items-center justify-center" style={{ perspective: '1200px' }}>
        <div
          onClick={handleFlip}
          onTransitionEnd={handleTransitionEnd}
          role="button"
          tabIndex={0}
          aria-label={showingBack ? t(lang, 'common.question') : t(lang, 'common.answer')}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleFlip() } }}
          className="relative w-full max-w-[650px] h-[420px] max-h-[45vh] cursor-pointer select-none focus-visible:outline-none"
          style={{
            transformStyle: 'preserve-3d',
            transform: `rotateY(${flipState === 'squishing' ? 90 : showingBack ? 180 : 0}deg)`,
            transition: `transform ${flipState === 'squishing' ? '0.15s ease-in' : '0.15s ease-out'}`,
          }}
        >
          {/* Front — Question */}
          <div
            className="absolute inset-0 flex flex-col items-center justify-center px-12 py-16 border"
            style={{
              background: 'rgb(var(--fl-surface))',
              borderColor: 'rgb(var(--fl-border) / 0.08)',
              borderRadius: '16px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.08), 0 8px 32px rgba(0,0,0,0.16)',
              backfaceVisibility: 'hidden',
            }}
          >
            <p className="text-[26px] md:text-[28px] font-semibold leading-[1.35] text-center whitespace-pre-wrap tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>
              {card.question}
            </p>
            <p className="absolute bottom-6 text-xs font-medium tracking-wide flex items-center gap-2" style={{ color: 'rgb(var(--fl-t3))' }}>
              <span className="px-2 py-1 rounded-md text-[11px] font-semibold" style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.08)' }}>Space</span>
              {revealed ? t(lang, 'study.spaceToFlip') : t(lang, 'study.spaceToReveal')}
            </p>
          </div>
          {/* Back — Question + Answer + Edit */}
          <div
            className="absolute inset-0 flex flex-col items-center justify-center px-12 py-16 border"
            style={{
              background: 'rgb(var(--fl-surface))',
              borderColor: 'rgb(var(--fl-border) / 0.08)',
              borderRadius: '16px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.08), 0 8px 32px rgba(0,0,0,0.16)',
              backfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
            }}
          >
            <button
              onClick={(e) => { e.stopPropagation(); setFormQ(card.question); setFormA(card.answer); setEditing(true) }}
              className="absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t2))' }}
              title={t(lang, 'common.edit')}
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <p className="text-sm font-medium leading-relaxed text-center whitespace-pre-wrap mb-4 line-clamp-3" style={{ color: 'rgb(var(--fl-t3))' }}>
              {card.question}
            </p>
            <div className="w-10 h-px mb-4" style={{ background: 'rgb(var(--fl-border) / 0.10)' }} />
            <p className="text-lg md:text-xl font-normal leading-relaxed text-center whitespace-pre-wrap" style={{ color: 'rgb(var(--fl-t1))' }}>
              {card.answer}
            </p>
            <p className="absolute bottom-6 text-xs font-medium tracking-wide flex items-center gap-2" style={{ color: 'rgb(var(--fl-t3))' }}>
              <span className="px-2 py-1 rounded-md text-[11px] font-semibold" style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.08)' }}>Space</span>
              {t(lang, 'study.spaceToFlip')}
            </p>
          </div>
        </div>
      </div>

      {/* Skip */}
      {cards.length > 1 && (
        <div className="flex justify-center mb-3 shrink-0">
          <button onClick={handleSkip} className="px-5 py-2 rounded-full text-sm font-medium transition-all duration-100" style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.10)', color: 'rgb(var(--fl-t2))' }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.20)'; (e.currentTarget as HTMLElement).style.color = 'rgb(var(--fl-t1))' }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.10)'; (e.currentTarget as HTMLElement).style.color = 'rgb(var(--fl-t2))' }}>
            {t(lang, 'study.skip')}
          </button>
        </div>
      )}

      {/* Review buttons — luôn hiện ngay dưới chân Card, disabled khi chưa lật */}
      <div className="grid grid-cols-4 gap-3 shrink-0 max-w-[650px] w-full mx-auto">
        {RATINGS.map(({ label, value, bg, hover, text, k, border, hint }) => (
          <button
            key={value}
            onClick={() => revealed && handleRate(value)}
            disabled={!revealed || submitting}
            className="py-3 text-sm font-medium transition-all duration-100 flex flex-col items-center justify-center gap-0.5 disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ background: bg, color: text, borderRadius: '12px', border: `1px solid ${border}`, opacity: revealed ? 1 : 0.55 }}
            onMouseEnter={(e) => { if (revealed && !submitting) (e.currentTarget as HTMLElement).style.background = hover }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = bg }}
            aria-label={`${label} (${k})`}
          >
            <span className="text-[11px] font-bold opacity-50">{k}</span>
            <span>{label}</span>
            <span className="text-[10px] opacity-50 font-normal">{hint}</span>
          </button>
        ))}
      </div>
      {!revealed && <p className="text-xs text-center mt-2" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'study.spaceToReveal')} · 1-4</p>}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.5)' }} onClick={(e) => e.target === e.currentTarget && setEditing(false)}>
          <div className="w-full max-w-lg rounded-2xl border p-7" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.1)', boxShadow: '0 24px 64px rgba(0,0,0,0.4)' }}>
            <h2 className="text-base font-semibold mb-5" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'topicDetail.editCard')}</h2>
            <form onSubmit={handleEditSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgb(var(--fl-t2))' }}>{t(lang, 'topicDetail.question')}</label>
                <textarea value={formQ} onChange={(e) => setFormQ(e.target.value)} rows={3} autoFocus className="w-full px-3 py-2.5 text-sm rounded-xl border resize-none" style={{ background: 'rgb(var(--fl-elev))', borderColor: 'rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' }} />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgb(var(--fl-t2))' }}>{t(lang, 'topicDetail.answer')}</label>
                <textarea value={formA} onChange={(e) => setFormA(e.target.value)} rows={3} className="w-full px-3 py-2.5 text-sm rounded-xl border resize-none" style={{ background: 'rgb(var(--fl-elev))', borderColor: 'rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' }} />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditing(false)} className="px-4 py-2 text-sm rounded-lg" style={{ color: 'rgb(var(--fl-t2))' }}>{t(lang, 'common.cancel')}</button>
                <button type="submit" disabled={!formQ.trim() || !formA.trim()} className="px-4 py-2 text-sm rounded-lg font-medium text-white disabled:opacity-40" style={{ background: 'rgb(var(--fl-accent))' }}>{t(lang, 'common.save')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  )
}
