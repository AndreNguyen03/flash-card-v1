import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Sparkles, Check, Coins } from 'lucide-react'
import { CREDIT_PACKS } from '@flashlearn/shared-types'
import { t } from '@flashlearn/shared-utils'
import { getBalance, createCheckout } from '../features/billing/billingApi'
import { useAppStore } from '../store'

export default function Pricing() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const user = useAppStore((s) => s.user)
  const lang = useAppStore((s) => s.language)
  const [balance, setBalance] = useState<number | null>(null)
  const [loadingPack, setLoadingPack] = useState<string | null>(null)

  const success = searchParams.get('success') === '1' || !!searchParams.get('session_id')
  const fmt = (n: number) => new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(n)

  useEffect(() => {
    getBalance().then(setBalance).catch(() => setBalance(0))
  }, [])

  const handleBuy = async (packId: string) => {
    if (!user) {
      navigate('/login')
      return
    }
    setLoadingPack(packId)
    try {
      const { url } = await createCheckout(packId)
      window.location.href = url
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(lang, 'pricing.checkoutFailed'))
      setLoadingPack(null)
    }
  }

  return (
    <div className="w-full max-w-5xl mx-auto px-8 py-8 space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>
            {t(lang, 'pricing.title')}
          </h1>
          <p className="text-sm mt-1" style={{ color: 'rgb(var(--fl-t2))' }}>
            {t(lang, 'pricing.subtitle')}
          </p>
        </div>
        <div
          className="flex items-center gap-2 px-4 py-2 rounded-xl border"
          style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}
        >
          <Coins className="w-4 h-4" style={{ color: 'rgb(var(--fl-accent))' }} />
          <span className="text-sm font-semibold" style={{ color: 'rgb(var(--fl-t1))' }}>
            {balance === null ? '...' : t(lang, 'pricing.balance', { balance: String(balance) })}
          </span>
        </div>
      </div>

      {success && (
        <div
          className="px-4 py-3 rounded-xl border flex items-center gap-2"
          style={{ background: 'rgba(52,211,153,0.08)', borderColor: 'rgba(52,211,153,0.15)', color: '#10B981' }}
        >
          <Check className="w-4 h-4" />
          <span className="text-sm font-medium">{t(lang, 'pricing.success')}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {CREDIT_PACKS.map((pack) => {
          const perCard = Math.round(pack.priceCents / pack.credits)
          const isPopular = pack.id === 'pack_300'
          return (
              <div
                key={pack.id}
                className="rounded-2xl border p-6 flex flex-col relative"
                style={{
                  background: isPopular ? 'rgb(var(--fl-accent) / 0.06)' : 'rgb(var(--fl-surface))',
                  borderColor: isPopular ? 'rgb(var(--fl-accent) / 0.25)' : 'rgb(var(--fl-border) / 0.08)',
                  boxShadow: isPopular ? '0 8px 24px rgba(99,102,241,0.12)' : 'none',
                  paddingTop: isPopular ? '32px' : undefined,
                }}
              >
              {isPopular && (
                <span
                  className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-xs font-bold border shadow-sm"
                  style={{ background: 'rgb(var(--fl-accent))', color: '#fff', borderColor: 'rgba(255,255,255,0.18)', boxShadow: '0 2px 8px rgba(99,102,241,0.25)' }}
                >
                  {t(lang, 'pricing.popular')}
                </span>
              )}
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-5 h-5" style={{ color: 'rgb(var(--fl-accent))' }} />
                <h3 className="text-base font-semibold" style={{ color: 'rgb(var(--fl-t1))' }}>
                  {pack.label}
                </h3>
              </div>
              <p className="text-2xl font-bold tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>
                {fmt(pack.priceCents)}
              </p>
              <p className="text-xs mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>
                {t(lang, 'pricing.perCard', { price: String(perCard) })}
              </p>
              <ul className="mt-4 space-y-2 flex-1">
                <li className="flex items-center gap-2 text-xs" style={{ color: 'rgb(var(--fl-t2))' }}>
                  <Check className="w-3.5 h-3.5" style={{ color: '#34D399' }} /> {pack.credits} {t(lang, 'common.credits')}
                </li>
                <li className="flex items-center gap-2 text-xs" style={{ color: 'rgb(var(--fl-t2))' }}>
                  <Check className="w-3.5 h-3.5" style={{ color: '#34D399' }} /> {t(lang, 'pricing.noExpiry')}
                </li>
              </ul>
              <button
                onClick={() => handleBuy(pack.id)}
                disabled={!!loadingPack}
                className="mt-6 w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-all disabled:opacity-50 hover:brightness-110"
                style={{ background: 'rgb(var(--fl-accent))' }}
              >
                {loadingPack === pack.id ? t(lang, 'pricing.creating') : isPopular ? t(lang, 'pricing.buyNow') : t(lang, 'pricing.choose')}
              </button>
            </div>
          )
        })}
      </div>

      <div
        className="rounded-xl border p-4 text-xs leading-relaxed"
        style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t3))' }}
      >
        <p>• {t(lang, 'pricing.freeNote')}</p>
        <p>• {t(lang, 'pricing.unlimitedUse')}</p>
        <p>• {t(lang, 'pricing.stripeNote')}</p>
      </div>
    </div>
  )
}
