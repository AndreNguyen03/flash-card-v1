import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAppStore } from '../store'
import { flashcardsApi } from '../api/flashcards'
import { topicsApi } from '../api/topics'
import { Progress } from '../components/ui/progress'
import type { Flashcard, ReviewRating } from '@flashlearn/shared-types'

const RATINGS: { label: string; value: ReviewRating; bg: string; hover: string; text: string; k: string; border: string }[] = [
  { label: 'Again', value: 'again', bg: 'rgb(var(--fl-elev))', hover: 'rgb(var(--fl-surface))', text: 'rgb(var(--fl-t2))', k: '1', border: 'rgb(var(--fl-border) / 0.10)' },
  { label: 'Hard',  value: 'hard',  bg: 'rgb(var(--fl-elev))', hover: 'rgb(var(--fl-surface))', text: 'rgb(var(--fl-t2))', k: '2', border: 'rgb(var(--fl-border) / 0.10)' },
  { label: 'Good',  value: 'good',  bg: 'rgb(var(--fl-accent))', hover: 'rgb(var(--fl-accent) / 0.9)', text: '#fff', k: '3', border: 'transparent' },
  { label: 'Easy',  value: 'easy',  bg: 'rgba(99,102,241,0.12)', hover: 'rgba(99,102,241,0.18)', text: '#818CF8', k: '4', border: 'rgba(99,102,241,0.18)' },
]

type FlipState = 'idle' | 'squishing' | 'expanding'

export default function Study() {
  const { topicId } = useParams<{ topicId: string }>()
  const navigate    = useNavigate()
  const user        = useAppStore((s) => s.user)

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

  const load = useCallback(async () => {
    if (!user || !topicId) return
    try {
      setLoading(true); setError(null)
      const [topic, data] = await Promise.all([topicsApi.getById(topicId), flashcardsApi.getByTopic(topicId)])
      setTopicName(topic?.name ?? '')
      setCards(data); setIndex(0); setShowingBack(false); setRevealed(false); setFlipState('idle'); setDone(false)
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load') }
    finally { setLoading(false) }
  }, [user, topicId])

  useEffect(() => { load() }, [load])

  // Keyboard: Space to reveal, 1-4 to rate (Linear-style efficiency)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !showingBack && flipState === 'idle') { e.preventDefault(); handleFlip() }
      if (revealed && flipState === 'idle' && ['1','2','3','4'].includes(e.key)) {
        const map: Record<string, ReviewRating> = { '1':'again','2':'hard','3':'good','4':'easy' }
        handleRate(map[e.key])
      }
      if (e.key === ' ' && showingBack) { e.preventDefault(); handleFlip() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showingBack, revealed, flipState, index, cards])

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
    if (flipState !== 'idle') return
    try { await flashcardsApi.review(cards[index], rating) } catch { /* non-fatal */ }
    setRatingCounts(prev => ({ ...prev, [rating]: prev[rating] + 1 }))
    const next = index + 1
    if (next >= cards.length) {
      setDone(true)
      toast.success(`Session complete`, { description: `${cards.length} ${cards.length === 1 ? 'card' : 'cards'} reviewed`, duration: 1800 })
    } else {
      setIndex(next); setShowingBack(false); setRevealed(false); setFlipState('idle')
      if (next % 5 === 0) toast(`Progress: ${next} / ${cards.length}`, { duration: 1200 })
    }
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
  if (loading) return <div className="flex items-center justify-center h-full p-8" style={{ color: 'rgb(var(--fl-t3))' }}>Loading…</div>
  if (error)   return <div className="p-8 max-w-xl mx-auto"><p style={{ color: '#F87171' }} className="mb-4">{error}</p><button onClick={() => navigate(-1)} style={{ color: 'rgb(var(--fl-accent))' }} className="text-sm">← Back</button></div>

  if (cards.length === 0) return (
    <div className="flex flex-col items-center justify-center h-full p-8 text-center">
      <p className="text-sm mb-4" style={{ color: 'rgb(var(--fl-t2))' }}>No cards in this topic yet.</p>
      <button onClick={() => navigate(`/topics/${topicId}`)} className="text-sm px-4 py-2 rounded-lg font-medium text-white" style={{ background: 'rgb(var(--fl-accent))' }}>Go to Topic</button>
    </div>
  )

  if (done) return (
    <div className="flex flex-col items-center justify-center h-full p-8 text-center">
      <h2 className="text-2xl font-semibold mb-2" style={{ color: 'rgb(var(--fl-t1))' }}>Session complete</h2>
      <p className="text-sm mb-6" style={{ color: 'rgb(var(--fl-t2))' }}>{cards.length} {cards.length === 1 ? 'card' : 'cards'} reviewed</p>
      <div className="flex gap-6 mb-10">
        <div className="text-center"><p className="text-xl font-bold" style={{ color: '#34D399' }}>{ratingCounts.good + ratingCounts.easy}</p><p className="text-xs mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>Good + Easy</p></div>
        <div className="text-center"><p className="text-xl font-bold" style={{ color: '#FCD34D' }}>{ratingCounts.hard}</p><p className="text-xs mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>Hard</p></div>
        <div className="text-center"><p className="text-xl font-bold" style={{ color: '#F87171' }}>{ratingCounts.again}</p><p className="text-xs mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>Again</p></div>
      </div>
      <div className="flex gap-3">
        <button onClick={() => { setIndex(0); setShowingBack(false); setRevealed(false); setFlipState('idle'); setDone(false); setRatingCounts({ again: 0, hard: 0, good: 0, easy: 0 }) }} className="px-5 py-2.5 rounded-xl text-sm font-medium text-white" style={{ background: 'rgb(var(--fl-accent))' }}>Study Again</button>
        <button onClick={() => navigate(`/topics/${topicId}`)} className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all duration-100" style={{ background: 'rgb(var(--fl-elev))', color: 'rgb(var(--fl-t2))' }}>Back to Topic</button>
      </div>
    </div>
  )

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
        <span className="text-xs tabular-nums" style={{ color: 'rgb(var(--fl-t3))' }}>
          {index + 1} / {cards.length}
        </span>
      </div>

      <div className="mb-2 flex justify-between items-center">
        <span className="text-[11px] font-medium" style={{ color: 'rgb(var(--fl-t3))' }}>{index + 1} / {cards.length} · {cards.length - index - 1} remaining</span>
        <span className="text-[11px]" style={{ color: 'rgb(var(--fl-t3))' }}>{Math.round(progress)}%</span>
      </div>
      <Progress value={progress} className="mb-8" />

      {/* Card — 70-80% width, Keynote focal, large whitespace */}
      <div className="flex-1 mb-8 flex items-center justify-center" style={{ perspective: '1200px' }}>
        <div
          onClick={handleFlip}
          onTransitionEnd={handleTransitionEnd}
          role="button"
          tabIndex={0}
          aria-label={showingBack ? 'Show question' : 'Reveal answer'}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleFlip() } }}
          className="relative w-[78%] max-w-[720px] h-[440px] max-h-[48vh] cursor-pointer select-none focus-visible:outline-none"
          style={{
            transformStyle: 'preserve-3d',
            transform: `rotateY(${flipState === 'squishing' ? 90 : showingBack ? 180 : 0}deg)`,
            transition: `transform ${flipState === 'squishing' ? '0.15s ease-in' : '0.15s ease-out'}`,
          }}
        >
          {/* Front — Question: large typography, calm whitespace */}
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
              {revealed ? 'to flip' : 'to reveal'}
            </p>
          </div>
          {/* Back — Question + Answer */}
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
            <p className="text-sm font-medium leading-relaxed text-center whitespace-pre-wrap mb-4 line-clamp-3" style={{ color: 'rgb(var(--fl-t3))' }}>
              {card.question}
            </p>
            <div className="w-10 h-px mb-4" style={{ background: 'rgb(var(--fl-border) / 0.10)' }} />
            <p className="text-lg md:text-xl font-normal leading-relaxed text-center whitespace-pre-wrap" style={{ color: 'rgb(var(--fl-t1))' }}>
              {card.answer}
            </p>
            <p className="absolute bottom-6 text-xs font-medium tracking-wide flex items-center gap-2" style={{ color: 'rgb(var(--fl-t3))' }}>
              <span className="px-2 py-1 rounded-md text-[11px] font-semibold" style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.08)' }}>Space</span>
              to flip back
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
            Skip this card →
          </button>
        </div>
      )}

      {/* Review buttons with visible shortcuts */}
      {revealed ? (
        <div className="grid grid-cols-4 gap-3 shrink-0 max-w-[720px] w-[78%] mx-auto">
          {RATINGS.map(({ label, value, bg, hover, text, k, border }) => (
            <button
              key={value}
              onClick={() => handleRate(value)}
              className="py-3.5 text-sm font-medium transition-all duration-100 flex flex-col items-center justify-center gap-0.5"
              style={{ background: bg, color: text, borderRadius: '12px', border: `1px solid ${border}` }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = hover }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = bg }}
              aria-label={`${label} (${k})`}
            >
              <span className="text-[11px] font-bold opacity-60">{k}</span>
              <span>{label}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="shrink-0 h-[64px] max-w-[720px] w-[78%] mx-auto" />
      )}

    </div>
  )
}
