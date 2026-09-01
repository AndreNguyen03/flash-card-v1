import { useCallback, useEffect, useState } from 'react'
import { useAppStore } from '../store'
import { flashcardsApi } from '../api/flashcards'
import { t } from '@flashlearn/shared-utils'
import type { Flashcard, ReviewRating } from '@flashlearn/shared-types'

// Calm — 1 accent only: Again/Hard neutral, Good solid accent, Easy tinted
const RATINGS: { value: ReviewRating; bg: string; hover: string; text: string; border: string }[] = [
  { value: 'again', bg: 'rgba(255,255,255,0.08)', hover: 'rgba(255,255,255,0.12)', text: 'rgba(255,255,255,0.70)', border: 'rgba(255,255,255,0.10)' },
  { value: 'hard',  bg: 'rgba(255,255,255,0.08)', hover: 'rgba(255,255,255,0.12)', text: 'rgba(255,255,255,0.70)', border: 'rgba(255,255,255,0.10)' },
  { value: 'good',  bg: 'rgba(99,102,241,0.95)', hover: 'rgba(99,102,241,1)', text: '#fff', border: 'transparent' },
  { value: 'easy',  bg: 'rgba(99,102,241,0.16)', hover: 'rgba(99,102,241,0.24)', text: '#A5B4FC', border: 'rgba(99,102,241,0.18)' },
]

function ratingLabel(lang: 'vi'|'en', v: ReviewRating): string {
  switch (v) {
    case 'again': return t(lang, 'study.again')
    case 'hard': return t(lang, 'study.hard')
    case 'good': return t(lang, 'study.good')
    case 'easy': return t(lang, 'study.easy')
  }
}
type FlipState = 'idle' | 'squishing' | 'expanding'

export default function Overlay() {
  const lang = useAppStore((s: any) => s.language) as 'vi'|'en'
  const user           = useAppStore((s) => s.user)
  const setOverlayMode = useAppStore((s) => s.setOverlayMode)

  const [cards, setCards]             = useState<Flashcard[]>([])
  const [index, setIndex]             = useState(0)
  const [showingBack, setShowingBack] = useState(false)
  const [revealed, setRevealed]       = useState(false)
  const [flipState, setFlipState]     = useState<FlipState>('idle')
  const [done, setDone]               = useState(false)
  const [loading, setLoading]         = useState(true)

  const load = useCallback(async () => {
    if (!user) return
    try {
      setLoading(true)
      const data = await flashcardsApi.getDue(user.id)
      setCards(data); setIndex(0); setShowingBack(false); setRevealed(false); setFlipState('idle'); setDone(false)
    } finally { setLoading(false) }
  }, [user])

  useEffect(() => { load() }, [load])

  // Keyboard: Space / Alt+A to reveal, 1-4 to rate, Esc to close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.altKey && e.key.toLowerCase() === 'a' || e.code === 'Space') && !showingBack && flipState === 'idle' && !done && cards.length > 0) {
        e.preventDefault(); handleFlip()
      }
      if (revealed && flipState === 'idle' && ['1','2','3','4'].includes(e.key)) {
        const m: Record<string, ReviewRating> = { '1':'again','2':'hard','3':'good','4':'easy' }
        handleRate(m[e.key])
      }
      if (e.key === 'Escape') setOverlayMode(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const handleFlip = () => { if (flipState !== 'idle') return; setFlipState('squishing') }
  const handleTransitionEnd = () => {
    if (flipState === 'squishing') {
      const toBack = !showingBack; setShowingBack(toBack)
      if (toBack && !revealed) setRevealed(true); setFlipState('expanding')
    } else if (flipState === 'expanding') setFlipState('idle')
  }
  const handleRate = async (rating: ReviewRating) => {
    if (flipState !== 'idle') return
    try { await flashcardsApi.review(cards[index], rating) } catch { /* non-fatal */ }
    const next = index + 1
    if (next >= cards.length) setDone(true)
    else { setIndex(next); setShowingBack(false); setRevealed(false); setFlipState('idle') }
  }

  return (
    <div
      className="flex flex-col h-screen select-none overflow-hidden"
      style={{
        background: 'rgba(10, 12, 18, 0.78)',
        backdropFilter: 'blur(28px) saturate(180%)',
        WebkitBackdropFilter: 'blur(28px) saturate(180%)',
        borderRadius: '16px',
        border: '1px solid rgba(255,255,255,0.07)',
        boxShadow: '0 16px 48px rgba(0,0,0,0.40), 0 0 0 1px rgba(255,255,255,0.06)',
      }}
    >
      {/* Title bar — drag region: cả thanh đều kéo được, nút close không kéo */}
      <div
        data-tauri-drag-region
        className="flex items-center justify-between px-3.5 py-2.5 shrink-0"
        style={{ borderBottom: '1px solid rgba(255,255,255,0.07)', WebkitAppRegion: 'drag' } as React.CSSProperties}
        onMouseDown={async (e) => {
          // Tauri v2: kéo window khi giữ chuột trái trên vùng drag
          if (e.button !== 0) return
          const target = e.target as HTMLElement
          if (target.closest('button')) return
          try {
            const { getCurrentWindow } = await import('@tauri-apps/api/window')
            await getCurrentWindow().startDragging()
          } catch {}
        }}
      >
        <div className="flex items-center gap-2.5" data-tauri-drag-region style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}>
          <div
            className="w-6 h-6 rounded-lg flex items-center justify-center"
            style={{ background: 'rgba(99,102,241,0.16)', border: '1px solid rgba(99,102,241,0.18)' }}
          >
            <span style={{ color: '#A5B4FC', fontSize: 9, fontWeight: 700, letterSpacing: '0.02em' }}>FL</span>
          </div>
          <span style={{ color: 'rgba(255,255,255,0.55)', fontSize: 11, fontWeight: 500, letterSpacing: '0.03em' }}>
            FlashLearn
          </span>
          {!loading && cards.length > 0 && !done && (
            <span style={{ color: 'rgba(255,255,255,0.28)', fontSize: 10, fontWeight: 400 }}>
               · {index + 1} / {cards.length}
            </span>
          )}
          {/* drag hint — three dots subtle */}
          <span style={{ color: 'rgba(255,255,255,0.16)', fontSize: 10, letterSpacing: '2px', marginLeft: 2 }}>⋮⋮</span>
        </div>
        <div className="flex items-center gap-1.5" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <span style={{ color: 'rgba(255,255,255,0.22)', fontSize: 9, letterSpacing: '0.04em' }} className="hidden sm:inline">{t(lang, 'study.altExit')}</span>
          <button
            onClick={() => setOverlayMode(false)}
            className="w-6 h-6 rounded-full flex items-center justify-center transition-all duration-100"
            style={{ background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.55)', fontSize: 13, WebkitAppRegion: 'no-drag' } as React.CSSProperties}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.55)'; (e.currentTarget as HTMLElement).style.color = '#fff' }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.08)'; (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.55)' }}
            title={t(lang, 'study.altExit')}
            aria-label="Exit overlay"
          >
            ×
          </button>
        </div>
      </div>

      {/* Body — compact, never intrusive */}
      <div className="flex flex-col flex-1 p-3 min-h-0">
        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <span style={{ color: 'rgba(255,255,255,0.30)', fontSize: 12, letterSpacing: '0.02em' }}>{t(lang, 'common.loading')}</span>
          </div>
        ) : done || cards.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3">
            <p style={{ color: 'rgba(255,255,255,0.50)', fontSize: 13, fontWeight: 500 }}>
              {t(lang, 'study.allCaughtUp')}
            </p>
            <p style={{ color: 'rgba(255,255,255,0.30)', fontSize: 11 }}>
              {cards.length === 0 ? t(lang, 'study.noDueDesc') : t(lang, 'study.cardsReviewed', { count: String(cards.length) })}
            </p>
            <button
              onClick={load}
              className="mt-1 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-100"
              style={{ background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.60)' }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.13)' }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.08)' }}
            >
              {t(lang, 'common.refresh')}
            </button>
          </div>
        ) : (
          <>
            {/* Progress — 1px hairline, accent muted */}
            <div
              className="h-px mb-3 rounded-full overflow-hidden shrink-0"
              style={{ background: 'rgba(255,255,255,0.08)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${((index + 1) / cards.length) * 100}%`, background: 'rgba(99,102,241,0.85)' }}
              />
            </div>

            {/* Card — 3D flip compact */}
            <div className="flex-1 mb-3" style={{ perspective: '800px' }}>
              <div
                onClick={handleFlip}
                onTransitionEnd={handleTransitionEnd}
                role="button" tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleFlip() } }}
                className="relative w-full h-full cursor-pointer"
                style={{ transformStyle: 'preserve-3d', transform: `rotateY(${flipState === 'squishing' ? 90 : showingBack ? 180 : 0}deg)`, transition: `transform ${flipState === 'squishing' ? '0.12s ease-in' : '0.12s ease-out'}` }}
              >
                <div className="absolute inset-0 flex flex-col items-center justify-center p-5" style={{ background: 'rgba(19,22,28,0.75)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: '12px', backfaceVisibility: 'hidden' as const }}>
                  <p style={{ color: 'rgba(255,255,255,0.92)', fontSize: 14, fontWeight: 600, textAlign: 'center', lineHeight: 1.6 }}>{cards[index].question}</p>
                  <p style={{ color: 'rgba(255,255,255,0.35)', fontSize: 10, position: 'absolute', bottom: 10 }}>{revealed ? t(lang, 'study.spaceToFlip') : t(lang, 'study.spaceToReveal')}</p>
                </div>
                <div className="absolute inset-0 flex flex-col items-center justify-center p-5" style={{ background: 'rgba(23,27,34,0.75)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: '12px', backfaceVisibility: 'hidden' as const, transform: 'rotateY(180deg)' }}>
                  <p style={{ color: '#A5B4FC', fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.12em', position: 'absolute', top: 12 }}>{t(lang, 'common.answer')}</p>
                  <p style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13, textAlign: 'center', lineHeight: 1.6 }}>{cards[index].answer}</p>
                  <p style={{ color: 'rgba(255,255,255,0.30)', fontSize: 10, position: 'absolute', bottom: 10 }}>{t(lang, 'study.spaceToFlip')}</p>
                </div>
              </div>
            </div>

            {/* Ratings — calm, 1-4 hint */}
            {revealed ? (
              <div className="grid grid-cols-4 gap-1.5 shrink-0">
                {RATINGS.map(({ value, bg, hover, text, border }) => (
                  <button
                    key={value}
                    onClick={() => handleRate(value)}
                    className="py-2.5 rounded-lg text-xs font-semibold transition-all duration-100"
                    style={{ background: bg, color: text, borderRadius: '8px', border: `1px solid ${border}` }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = hover }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = bg }}
                    aria-label={ratingLabel(lang, value)}
                  >
                    {ratingLabel(lang, value)}
                  </button>
                ))}
              </div>
            ) : (
              <div className="shrink-0 h-[42px] flex items-center justify-center">
                <span style={{ color: 'rgba(255,255,255,0.22)', fontSize: 10 }}>{t(lang, 'study.keepOverlay')}</span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
