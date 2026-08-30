import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { authApi } from '../features/auth/authApi'
import { useAppStore } from '../store'

export default function Login() {
  const user = useAppStore((s) => s.user)
  const sessionLoading = useAppStore((s) => s.sessionLoading)
  const theme = useAppStore((s) => s.theme)

  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (mode === 'signup') {
        const { session } = await authApi.signUp(email, password)
        if (!session) setSent(true)
      } else {
        await authApi.signIn(email, password)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  if (sessionLoading) return null
  if (user) return <Navigate to="/" replace />

  return (
    <div
      className={`${theme} min-h-screen flex items-center justify-center p-6`}
      style={{ background: 'rgb(var(--fl-bg))' }}
    >
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center mb-10">
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center mb-4"
            style={{ background: 'rgb(var(--fl-accent) / 0.14)' }}
          >
            <span className="text-base font-bold" style={{ color: 'rgb(var(--fl-accent))' }}>FL</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>
            FlashLearn
          </h1>
          <p className="text-sm mt-1" style={{ color: 'rgb(var(--fl-t2))' }}>
            {mode === 'signin' ? 'Sign in to continue' : 'Create your account'}
          </p>
        </div>

        {sent ? (
          <div
            className="rounded-2xl border p-8 text-center"
            style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}
          >
            <p className="text-4xl mb-4">📧</p>
            <h2 className="font-semibold mb-2" style={{ color: 'rgb(var(--fl-t1))' }}>Check your email</h2>
            <p className="text-sm mb-5 leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
              We sent a confirmation link to <strong>{email}</strong>.
            </p>
            <button
              onClick={() => { setSent(false); setMode('signin') }}
              className="text-sm transition-colors"
              style={{ color: 'rgb(var(--fl-accent))' }}
            >
              Back to sign in
            </button>
          </div>
        ) : (
          <div
            className="rounded-2xl border p-7 space-y-5"
            style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}
          >
            <form onSubmit={handleSubmit} className="space-y-4">
              {(['email', 'password'] as const).map((field) => (
                <div key={field}>
                  <label
                    className="block text-xs font-medium mb-1.5 capitalize"
                    style={{ color: 'rgb(var(--fl-t2))' }}
                  >
                    {field}
                  </label>
                  <input
                    type={field}
                    value={field === 'email' ? email : password}
                    onChange={(e) => field === 'email' ? setEmail(e.target.value) : setPassword(e.target.value)}
                    required
                    minLength={field === 'password' ? 6 : undefined}
                    placeholder={field === 'email' ? 'you@example.com' : '••••••••'}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border transition-all duration-100"
                    style={{
                      background: 'rgb(var(--fl-elev))',
                      borderColor: 'rgb(var(--fl-border) / 0.08)',
                      color: 'rgb(var(--fl-t1))',
                    }}
                    onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.45)'; e.target.style.outline = 'none' }}
                    onBlur={(e) => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.08)' }}
                  />
                </div>
              ))}

              {error && (
                <p
                  className="text-xs px-3 py-2 rounded-lg"
                  style={{ color: '#F87171', background: 'rgba(239,68,68,0.08)' }}
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg text-sm font-medium text-white transition-all duration-100 disabled:opacity-50"
                style={{ background: 'rgb(var(--fl-accent))' }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.filter = 'brightness(1.08)' }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.filter = '' }}
              >
                {loading ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
              </button>
            </form>

            <p className="text-center text-xs" style={{ color: 'rgb(var(--fl-t3))' }}>
              {mode === 'signin' ? 'No account? ' : 'Already have one? '}
              <button
                onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null) }}
                className="transition-colors"
                style={{ color: 'rgb(var(--fl-accent))' }}
              >
                {mode === 'signin' ? 'Sign up' : 'Sign in'}
              </button>
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
