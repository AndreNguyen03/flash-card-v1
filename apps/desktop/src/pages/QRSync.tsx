import { useCallback, useEffect, useRef, useState } from 'react'
import QRCode from 'react-qr-code'
import { Smartphone, RefreshCw, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAppStore } from '../store'
import { backupApi } from '../api/backup'
import { qrSyncApi, encodeQRPayload, type QRSyncSession, type QRSyncStatus } from '../api/qrSync'
import { Progress } from '../components/ui/progress'
import { Button } from '../components/ui/button'
import { t } from '@flashlearn/shared-utils'

type PageStatus = 'loading' | QRSyncStatus

function statusLabel(lang: 'vi'|'en', status: QRSyncStatus): string {
  switch (status) {
    case 'pending': return t(lang, 'qrsync.status.pending')
    case 'scanned': return t(lang, 'qrsync.status.scanned')
    case 'pin_verified': return t(lang, 'qrsync.status.pinVerified')
    case 'syncing': return t(lang, 'qrsync.status.syncing')
    case 'complete': return t(lang, 'qrsync.status.complete')
    case 'error': return t(lang, 'qrsync.status.error')
    default: return status
  }
}

export default function QRSync() {
  const user     = useAppStore((s) => s.user)
  const lang     = useAppStore((s: any) => s.language) as 'vi'|'en'
  const navigate = useNavigate()

  const [session,      setSession]      = useState<QRSyncSession | null>(null)
  const [pageStatus,   setPageStatus]   = useState<PageStatus>('loading')
  const [countdown,    setCountdown]    = useState(60)
  const [syncProgress, setSyncProgress] = useState(0)
  const [errorMsg,     setErrorMsg]     = useState<string | null>(null)

  const sessionRef   = useRef<QRSyncSession | null>(null)
  const unsubRef     = useRef<(() => void) | null>(null)
  const timerRef     = useRef<ReturnType<typeof setInterval> | null>(null)

  // ── Discard session & go back ───────────────────────────────
  const handleSyncLater = useCallback(async () => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null }
    if (unsubRef.current) { unsubRef.current(); unsubRef.current = null }
    const id = sessionRef.current?.id
    sessionRef.current = null
    if (id) await qrSyncApi.deleteSession(id).catch(() => {})
    // Prefer going back to Settings; fallback to dashboard if no history
    navigate('/settings', { replace: true })
  }, [navigate])

  // ── Desktop sync execution ────────────────────────────────
  const runDesktopSync = useCallback(async (sessionId: string) => {
    if (!user) return
    try {
      await qrSyncApi.markSyncing(sessionId)
      setSyncProgress(20)
      const data = await backupApi.exportData(user.id)
      setSyncProgress(55)
      await backupApi.importData(user.id, data)
      setSyncProgress(90)
      await qrSyncApi.markComplete(sessionId)
      setSyncProgress(100)
      setPageStatus('complete')
    } catch (err) {
      const code = err instanceof Error ? err.message : 'SYNC_FAILED'
      await qrSyncApi.markError(sessionId, code).catch(() => {})
      setErrorMsg(code)
      setPageStatus('error')
    }
  }, [user])

  // ── Realtime update handler ────────────────────────────────
  const handleSessionUpdate = useCallback((updated: QRSyncSession) => {
    sessionRef.current = updated
    setSession(updated)
    setPageStatus(updated.status)

    if (updated.status === 'pin_verified') {
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null }
      runDesktopSync(updated.id)
    }
    if (updated.status === 'error') {
      setErrorMsg(updated.errorCode ?? t(lang, 'qrsync.unknownError'))
    }
  }, [runDesktopSync, lang])

  // ── Session lifecycle ──────────────────────────────────────
  const startSession = useCallback(async () => {
    if (!user) return
    setPageStatus('loading')
    setErrorMsg(null)
    setSyncProgress(0)

    // Cleanup previous
    if (sessionRef.current) {
      qrSyncApi.deleteSession(sessionRef.current.id).catch(() => {})
      sessionRef.current = null
    }
    if (unsubRef.current) { unsubRef.current(); unsubRef.current = null }
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null }

    try {
      const s = await qrSyncApi.createSession(user.id)
      sessionRef.current = s
      setSession(s)
      setPageStatus('pending')

      // Countdown
      const expiresAt = new Date(s.expiresAt).getTime()
      setCountdown(60)
      timerRef.current = setInterval(() => {
        const rem = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000))
        setCountdown(rem)
        if (rem === 0) {
          clearInterval(timerRef.current!)
          timerRef.current = null
          if (sessionRef.current?.status === 'pending') startSession()
        }
      }, 1000)

      unsubRef.current = qrSyncApi.subscribeToSession(s.id, handleSessionUpdate)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t(lang, 'qrsync.failedCreate'))
      setPageStatus('error')
    }
  }, [user, handleSessionUpdate, lang])

  useEffect(() => {
    startSession()
    return () => {
      if (sessionRef.current) qrSyncApi.deleteSession(sessionRef.current.id).catch(() => {})
      if (unsubRef.current) unsubRef.current()
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  if (!user) return null

  const qrValue = session ? encodeQRPayload(session) : ''
  const isHandshaking = pageStatus === 'pin_verified' || pageStatus === 'syncing'
  const showQR = pageStatus === 'pending' || pageStatus === 'scanned'

  return (
    <div className="w-full max-w-5xl xl:max-w-6xl mx-auto px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>
            {t(lang, 'qrsync.title')}
          </h1>
          <p className="text-sm mt-1" style={{ color: 'rgb(var(--fl-t2))' }}>
            {t(lang, 'qrsync.subtitle')}
          </p>
        </div>
        <Button variant="ghost" onClick={handleSyncLater} className="shrink-0">
          {t(lang, 'qrsync.syncLater')}
        </Button>
      </div>

      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* ── QR Panel ── */}
        <div
          className="rounded-2xl border p-8 flex flex-col items-center gap-6 w-full lg:w-auto lg:min-w-[320px]"
          style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}
        >
          {/* Loading */}
          {pageStatus === 'loading' && (
            <div className="w-[200px] h-[200px] flex items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin" style={{ color: 'rgb(var(--fl-accent))' }} />
            </div>
          )}

          {/* QR code */}
          {showQR && session && (
            <>
              <div className="p-4 rounded-xl" style={{ background: '#fff', boxShadow: '0 0 0 1px rgba(0,0,0,0.06)' }}>
                <QRCode value={qrValue} size={200} level="M" bgColor="#ffffff" fgColor="#000000" />
              </div>

              {/* Countdown */}
              <div className="flex flex-col items-center gap-2 w-full">
                <Progress value={(countdown / 60) * 100} className="w-full" />
                <p className="text-xs tabular-nums" style={{ color: 'rgb(var(--fl-t3))' }}>
                  {pageStatus === 'pending' ? t(lang, 'qrsync.refreshIn', { countdown: String(countdown) }) : t(lang, 'qrsync.mobileConnected')}
                </p>
              </div>

              {/* Status badge */}
              <div
                className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold"
                style={pageStatus === 'scanned'
                  ? { background: 'rgb(var(--fl-accent) / 0.12)', color: 'rgb(var(--fl-accent))' }
                  : { background: 'rgb(var(--fl-elev))', color: 'rgb(var(--fl-t3))' }
                }
              >
                <Smartphone className="w-3.5 h-3.5" />
                {statusLabel(lang, pageStatus as QRSyncStatus)}
              </div>

              {/* PIN panel — shown when mobile has scanned */}
              {pageStatus === 'scanned' && (
                <div
                  className="w-full rounded-xl p-5 text-center"
                  style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.10)' }}
                >
                  <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: 'rgb(var(--fl-t3))' }}>
                    {t(lang, 'qrsync.enterPin')}
                  </p>
                  <p
                    className="text-4xl font-bold tracking-[0.25em] tabular-nums select-all"
                    style={{ color: 'rgb(var(--fl-accent))' }}
                  >
                    {session.pin}
                  </p>
                </div>
              )}

              {/* Discard — visible while waiting so user can bail */}
              <button
                onClick={handleSyncLater}
                className="text-xs font-medium underline-offset-4 hover:underline"
                style={{ color: 'rgb(var(--fl-t3))' }}
              >
                {t(lang, 'qrsync.syncLater')}
              </button>
            </>
          )}

          {/* Syncing */}
          {isHandshaking && (
            <div className="flex flex-col items-center gap-5 w-full py-4">
              <Loader2 className="w-10 h-10 animate-spin" style={{ color: 'rgb(var(--fl-accent))' }} />
              <p className="text-sm font-semibold" style={{ color: 'rgb(var(--fl-t1))' }}>
                {statusLabel(lang, pageStatus as QRSyncStatus)}
              </p>
              <div className="w-full space-y-2">
                <Progress value={syncProgress} className="w-full" />
                <p className="text-xs text-center tabular-nums" style={{ color: 'rgb(var(--fl-t3))' }}>
                  {syncProgress}%
                </p>
              </div>
            </div>
          )}

          {/* Complete */}
          {pageStatus === 'complete' && (
            <div className="flex flex-col items-center gap-5 py-4 text-center">
              <CheckCircle2 className="w-14 h-14" style={{ color: '#34D399' }} />
              <div>
                <p className="text-base font-bold" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'qrsync.syncCompleteTitle')}</p>
                <p className="text-sm mt-1" style={{ color: 'rgb(var(--fl-t2))' }}>
                  {t(lang, 'qrsync.syncCompleteDesc')}
                </p>
              </div>
              <div className="flex gap-3">
                <Button onClick={() => navigate('/')}>{t(lang, 'qrsync.goDashboard')}</Button>
                <Button variant="ghost" onClick={startSession}>{t(lang, 'qrsync.syncAgain')}</Button>
              </div>
            </div>
          )}

          {/* Error */}
          {pageStatus === 'error' && (
            <div className="flex flex-col items-center gap-5 py-4 text-center">
              <AlertCircle className="w-14 h-14" style={{ color: '#F87171' }} />
              <div>
                <p className="text-base font-bold" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'qrsync.syncFailedTitle')}</p>
                <p className="text-sm mt-1" style={{ color: '#F87171' }}>
                  {errorMsg ?? t(lang, 'qrsync.syncFailedFallback')}
                </p>
              </div>
              <Button onClick={startSession}>
                <RefreshCw className="w-4 h-4 mr-2" /> {t(lang, 'qrsync.tryAgain')}
              </Button>
            </div>
          )}
        </div>

        {/* ── Instructions Panel ── */}
        <div className="flex-1 space-y-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.10em]" style={{ color: 'rgb(var(--fl-t3))' }}>
            {t(lang, 'qrsync.howTo')}
          </p>
          {[
            { n: 1, text: t(lang, 'qrsync.step1') },
            { n: 2, text: t(lang, 'qrsync.step2') },
            { n: 3, text: t(lang, 'qrsync.step3') },
            { n: 4, text: t(lang, 'qrsync.step4') },
            { n: 5, text: t(lang, 'qrsync.step5') },
          ].map(({ n, text }) => (
            <div key={n} className="flex items-start gap-3">
              <span
                className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5"
                style={{ background: 'rgb(var(--fl-accent) / 0.12)', color: 'rgb(var(--fl-accent))' }}
              >
                {n}
              </span>
              <p className="text-sm leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>{text}</p>
            </div>
          ))}

          <div
            className="mt-6 rounded-xl p-4 text-xs leading-relaxed"
            style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t3))' }}
          >
            <span className="font-semibold" style={{ color: 'rgb(var(--fl-t2))' }}>{t(lang, 'qrsync.securityTitle')}</span>
            {t(lang, 'qrsync.securityDesc')}
          </div>
        </div>
      </div>
    </div>
  )
}
