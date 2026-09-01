import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authApi } from '../features/auth/authApi'
import { useAppStore } from '../store'
import { t } from '@flashlearn/shared-utils'

export default function Login() {
  const lang = useAppStore((s) => s.language) as 'vi'|'en'
  const user    = useAppStore((s) => s.user)
  const theme   = useAppStore((s) => s.theme)
  const navigate = useNavigate()

  const [mode, setMode]       = useState<'signup' | 'signin' | 'forgot'>('signup')
  const [email, setEmail]     = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]     = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [sent, setSent]       = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (mode === 'forgot') {
        await authApi.resetPassword(email)
        setSent(true)
      } else if (mode === 'signup') {
        if (user?.isAnonymous) {
          await authApi.upgradeToEmailAccount(email, password)
          navigate('/settings', { replace: true })
        } else {
          const { session } = await authApi.signUp(email, password)
          if (!session) setSent(true)
          else navigate('/', { replace: true })
        }
      } else {
        await authApi.signIn(email, password)
        navigate('/', { replace: true })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t(lang, 'login.authFailed'))
    } finally {
      setLoading(false)
    }
  }

  const isUpgrade = user?.isAnonymous

  return (
    <div
      className={`${theme} min-h-screen flex items-center justify-center p-6`}
      style={{ background: 'rgb(var(--fl-bg))' }}
    >
      <div className="w-full max-w-sm">
        {/* Back */}
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-sm mb-8 transition-colors"
          style={{ color: 'rgb(var(--fl-t3))' }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = 'rgb(var(--fl-t2))' }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = 'rgb(var(--fl-t3))' }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 5l-7 7 7 7" />
          </svg>
          {t(lang, 'login.back')}
        </button>

        {/* Header */}
        <div className="flex flex-col items-center mb-8">
          <img src="/logo-dark.png" alt="FlashLearn" className="h-8 w-auto mb-6" style={{ objectFit: 'contain' }} />
          <h1 className="text-xl font-bold tracking-tight text-center" style={{ color: 'rgb(var(--fl-t1))' }}>
            {mode === 'forgot'
              ? t(lang, 'login.resetPassword')
              : isUpgrade
                ? t(lang, 'login.createYourAccount')
                : mode === 'signin' ? t(lang, 'login.welcomeBack') : t(lang, 'login.createAccount')}
          </h1>
          <p className="text-sm mt-1 text-center" style={{ color: 'rgb(var(--fl-t2))' }}>
            {mode === 'forgot'
              ? t(lang, 'login.resetDesc')
              : isUpgrade
                ? t(lang, 'login.keepData')
                : mode === 'signin' ? t(lang, 'login.signInContinue') : t(lang, 'login.freeNote')}
          </p>
        </div>

        {sent ? (
          <div
            className="rounded-2xl border p-8 text-center"
            style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}
          >
            <p className="text-4xl mb-4">&#128231;</p>
            <h2 className="font-semibold mb-2" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'login.checkEmail')}</h2>
            <p className="text-sm mb-5 leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
              {mode === 'forgot'
                ? t(lang, 'login.resetSent', { email })
                : t(lang, 'login.confirmSent', { email })}
            </p>
            <button
              onClick={() => { setSent(false); setMode('signin') }}
              className="text-sm transition-colors"
              style={{ color: 'rgb(var(--fl-accent))' }}
            >
              {t(lang, 'login.backToSignIn')}
            </button>
          </div>
        ) : (
          <div
            className="rounded-2xl border p-7 space-y-5"
            style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}
          >
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1.5 capitalize" style={{ color: 'rgb(var(--fl-t2))' }}>
                  {t(lang, 'login.email')}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder={t(lang, 'login.emailPlaceholder')}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border transition-all duration-100"
                  style={{ background: 'rgb(var(--fl-elev))', borderColor: 'rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' }}
                  onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.45)'; e.target.style.outline = 'none' }}
                  onBlur={(e) => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.08)' }}
                />
              </div>

              {mode !== 'forgot' && (
                <div>
                  <label className="block text-xs font-medium mb-1.5 capitalize" style={{ color: 'rgb(var(--fl-t2))' }}>
                    {t(lang, 'login.password')}
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder={t(lang, 'login.passwordPlaceholder')}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border transition-all duration-100"
                    style={{ background: 'rgb(var(--fl-elev))', borderColor: 'rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' }}
                    onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.45)'; e.target.style.outline = 'none' }}
                    onBlur={(e) => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.08)' }}
                  />
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => { setMode('forgot'); setError(null) }}
                      className="mt-1.5 text-xs transition-colors"
                      style={{ color: 'rgb(var(--fl-accent))' }}
                    >
                      {t(lang, 'login.forgot')}
                    </button>
                  )}
                </div>
              )}

              {error && (
                <p className="text-xs px-3 py-2 rounded-lg" style={{ color: '#F87171', background: 'rgba(239,68,68,0.08)' }}>
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg text-sm font-semibold text-white transition-all duration-100 disabled:opacity-50 hover:brightness-110"
                style={{ background: 'rgb(var(--fl-accent))' }}
              >
                {loading ? t(lang, 'login.pleaseWait') : mode === 'forgot' ? t(lang, 'login.sendReset') : mode === 'signin' ? t(lang, 'login.signIn') : isUpgrade ? t(lang, 'login.createAccount') : t(lang, 'login.signUp')}
              </button>
            </form>

            {mode === 'forgot' ? (
              <p className="text-center text-xs" style={{ color: 'rgb(var(--fl-t3))' }}>
                {t(lang, 'login.remembered')}{' '}
                <button
                  onClick={() => { setMode('signin'); setError(null) }}
                  className="transition-colors"
                  style={{ color: 'rgb(var(--fl-accent))' }}
                >
                  {t(lang, 'login.backToSignIn')}
                </button>
              </p>
            ) : !isUpgrade && (
              <p className="text-center text-xs" style={{ color: 'rgb(var(--fl-t3))' }}>
                {mode === 'signin' ? t(lang, 'login.noAccount') : t(lang, 'login.hasAccount')}
                <button
                  onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null) }}
                  className="transition-colors"
                  style={{ color: 'rgb(var(--fl-accent))' }}
                >
                  {mode === 'signin' ? t(lang, 'login.signUp') : t(lang, 'login.signIn')}
                </button>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
