import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Check, Coins, ArrowRight } from 'lucide-react'
import { t } from '@flashlearn/shared-utils'
import { useAppStore } from '../store'
import { getBalance } from '../features/billing/billingApi'

export default function Success() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const sessionId = searchParams.get('session_id')
  const pack = searchParams.get('pack')
  const lang = useAppStore((s) => s.language)
  const [balance, setBalance] = useState<number | null>(null)
  const [showDetails, setShowDetails] = useState(false)
  const initialBalance = useRef<number | null>(null)
  const startTime = useRef<number>(Date.now())

  useEffect(() => {
    getBalance()
      .then((b) => {
        initialBalance.current = b
        setBalance(b)
      })
      .catch(() => {})
    const id = setInterval(() => {
      if (Date.now() - startTime.current > 30_000) {
        clearInterval(id)
        return
      }
      getBalance()
        .then((b) => {
          setBalance((prev) => {
            if (prev !== null && b > prev) clearInterval(id)
            if (initialBalance.current !== null && b > initialBalance.current) clearInterval(id)
            return b
          })
        })
        .catch(() => {})
    }, 2000)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-8">
      <div
        className="w-full max-w-md rounded-2xl border p-8 text-center"
        style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}
      >
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
          style={{ background: 'rgba(52,211,153,0.12)', border: '2px solid rgba(52,211,153,0.24)' }}
        >
          <Check className="w-8 h-8" style={{ color: '#34D399' }} />
        </div>
        <h1 className="text-xl font-bold" style={{ color: 'rgb(var(--fl-t1))' }}>
          {t(lang, 'success.title')}
        </h1>
        <p className="text-sm mt-2" style={{ color: 'rgb(var(--fl-t2))' }}>
          {pack ? t(lang, 'success.pack', { pack }) : t(lang, 'success.generic')}
        </p>
        {sessionId && (
          <button
            onClick={() => setShowDetails((v) => !v)}
            className="text-xs mt-2 underline"
            style={{ color: 'rgb(var(--fl-t3))' }}
          >
            {t(lang, 'success.details')}
          </button>
        )}
        {showDetails && sessionId && (
          <p className="text-xs mt-1 font-mono break-all" style={{ color: 'rgb(var(--fl-t3))' }}>
            {sessionId}
          </p>
        )}
        <div
          className="mt-6 flex items-center justify-center gap-2 px-4 py-3 rounded-xl border"
          style={{ background: 'rgb(var(--fl-elev))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}
        >
          <Coins className="w-4 h-4" style={{ color: 'rgb(var(--fl-accent))' }} />
          <span className="text-sm font-semibold" style={{ color: 'rgb(var(--fl-t1))' }}>
            {balance === null ? t(lang, 'success.updating') : t(lang, 'pricing.balance', { balance: String(balance) })}
          </span>
        </div>
        <div className="mt-6 flex gap-2 justify-center">
          <button
            onClick={() => navigate('/')}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white flex items-center gap-2"
            style={{ background: 'rgb(var(--fl-accent))' }}
          >
            {t(lang, 'success.toDashboard')} <ArrowRight className="w-4 h-4" />
          </button>
          <button onClick={() => navigate('/pricing')} className="px-5 py-2 rounded-xl text-sm" style={{ color: 'rgb(var(--fl-t2))' }}>
            {t(lang, 'success.buyMore')}
          </button>
        </div>
      </div>
    </div>
  )
}
