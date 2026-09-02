import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAppStore } from '../store'
import { authApi } from '../features/auth/authApi'
import { backupApi } from '../api/backup'
import { t } from '@flashlearn/shared-utils'
import type { BackupData } from '../api/backup'

export default function Settings() {
  const navigate    = useNavigate()
  const user        = useAppStore((s) => s.user)
  const fileRef     = useRef<HTMLInputElement>(null)

  const [signOutLoading, setSignOutLoading] = useState(false)
  const [exporting, setExporting]           = useState(false)
  const [importing, setImporting]           = useState(false)

  async function handleSignOut() {
    setSignOutLoading(true)
    try {
      await authApi.signOut()
      // Sign in anonymously again so app keeps working after sign-out
      await authApi.signInAnonymously()
    } finally { setSignOutLoading(false) }
  }

  async function handleExport() {
    if (!user) return
    setExporting(true)
    try {
      const data = await backupApi.exportData(user.id)
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url  = URL.createObjectURL(blob)
      const a    = Object.assign(document.createElement('a'), {
        href: url,
        download: `flashlearn-backup-${new Date().toISOString().slice(0, 10)}.json`,
      })
      a.click(); URL.revokeObjectURL(url)
      toast.success(t(lang, 'settings.exported', { topics: String(data.topics.length), cards: String(data.flashcards.length) }))
    } catch (err) { toast.error(t(lang, 'settings.exportFailed'), { description: err instanceof Error ? err.message : undefined }) }
    finally { setExporting(false) }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !user) return
    e.target.value = ''
    setImporting(true)
    try {
      const data: BackupData = JSON.parse(await file.text())
      await backupApi.importData(user.id, data)
      toast.success(t(lang, 'settings.restored', { topics: String(data.topics.length), cards: String(data.flashcards.length) }))
    } catch (err) { toast.error(t(lang, 'settings.importFailed'), { description: err instanceof Error ? err.message : undefined }) }
    finally { setImporting(false) }
  }

  const busy = signOutLoading || exporting || importing

  const theme = useAppStore((s) => s.theme)
  const setTheme = useAppStore((s) => s.setTheme)
  const language = useAppStore((s) => s.language)
  const setLanguage = useAppStore((s) => s.setLanguage)
  const lang = language
  const dailyGoal       = useAppStore((s) => s.dailyGoal)
  const setDailyGoalStore = useAppStore((s) => s.setDailyGoal)
  const reminderEnabled = useAppStore((s) => s.reminderEnabled)
  const setReminderEnabled = useAppStore((s) => s.setReminderEnabled)
  const reminderTime    = useAppStore((s) => s.reminderTime)
  const setReminderTime = useAppStore((s) => s.setReminderTime)
  const groqApiKey      = useAppStore((s) => s.groqApiKey)
  const setGroqApiKey   = useAppStore((s) => s.setGroqApiKey)
  const [groqKeyInput, setGroqKeyInput] = useState(groqApiKey)
  const [groqKeySaved, setGroqKeySaved] = useState(false)

  return (
    <div className="w-full max-w-5xl xl:max-w-6xl mx-auto px-8 py-8 space-y-8">
      {/* ── Page header ── */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'settings.title')}</h1>
        <p className="text-sm mt-1" style={{ color: 'rgb(var(--fl-t2))' }}>
          {user?.isAnonymous ? t(lang, 'settings.subtitleGuest') : (user?.email ?? t(lang, 'settings.subtitleUser'))}
        </p>
      </div>

      {/* ── Appearance ── */}
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-4" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.appearance')}</p>
        <div className="rounded-xl border divide-y" style={{ borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'settings.appearance')}</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.appearanceDesc')}</p>
            </div>
            <div className="flex gap-2">
              {(['dark', 'light'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setTheme(mode)}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors border"
                  style={theme === mode
                    ? { background: 'rgb(var(--fl-accent))', color: '#fff', borderColor: 'rgb(var(--fl-accent))' }
                    : { background: 'rgb(var(--fl-surface))', color: 'rgb(var(--fl-t2))', borderColor: 'rgb(var(--fl-border) / 0.10)' }
                  }
                >
                  {mode === 'dark' ? t(lang, 'settings.dark') : t(lang, 'settings.light')}
                  {theme === mode && <span className="ml-1 opacity-70">&#10003;</span>}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Language ── */}
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-4" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.language')}</p>
        <div className="rounded-xl border divide-y" style={{ borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'settings.language')}</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.languageDesc')}</p>
            </div>
            <div className="flex gap-2">
              {(['vi', 'en'] as const).map((l) => (
                <button
                  key={l}
                  onClick={() => setLanguage(l)}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors border"
                  style={language === l
                    ? { background: 'rgb(var(--fl-accent))', color: '#fff', borderColor: 'rgb(var(--fl-accent))' }
                    : { background: 'rgb(var(--fl-surface))', color: 'rgb(var(--fl-t2))', borderColor: 'rgb(var(--fl-border) / 0.10)' }
                  }
                >
                  {l === 'vi' ? 'Tiếng Việt' : 'English'}
                  {language === l && <span className="ml-1 opacity-70">✓</span>}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Study ── */}
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-4" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.study')}</p>
        <div className="rounded-xl border divide-y" style={{ borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'settings.dailyGoal')}</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.dailyGoalDesc')}</p>
            </div>
            <div className="flex items-center gap-2">
              <input type="number" min={1} max={200} value={dailyGoal} onChange={(e)=>{ const v=Math.max(1, Math.min(200, parseInt(e.target.value)||20)); setDailyGoalStore(v)}} className="w-16 px-2 py-1 text-xs rounded-lg border text-center" style={{background:'rgb(var(--fl-elev))', borderColor:'rgb(var(--fl-border) / 0.08)', color:'rgb(var(--fl-t1))'}}/>
              <span className="text-xs" style={{color:'rgb(var(--fl-t3))'}}>cards</span>
            </div>
          </div>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'settings.focusMode')}</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.focusModeDesc')}</p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ background: 'rgba(52,211,153,0.12)', color: '#34D399' }}>
              {t(lang, 'settings.enabled')}
            </span>
          </div>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>{lang==='vi'?'Nhắc học':'Study reminder'}</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>
                {lang==='vi'
                  ? 'Nhắc vào giờ bạn chọn — đóng cửa sổ app vẫn chạy ngầm dưới khay hệ thống'
                  : 'Remind at your chosen time — closing the window keeps the app running in the system tray'}
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" checked={reminderEnabled} onChange={(e)=>setReminderEnabled(e.target.checked)} className="sr-only peer"/>
              <div className="w-9 h-5 rounded-full peer" style={{ background: reminderEnabled ? 'rgb(var(--fl-accent))' : 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.08)' }}></div>
            </label>
          </div>
          {reminderEnabled && (
            <div className="flex items-center justify-between px-5 py-4">
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>{lang==='vi'?'Giờ nhắc':'Reminder time'}</p>
              <div className="flex items-center gap-2">
                <input type="time" value={reminderTime} onChange={(e)=>setReminderTime(e.target.value)} className="px-2 py-1 text-xs rounded-lg border" style={{ background: 'rgb(var(--fl-elev))', borderColor: 'rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' }}/>
                <button
                  onClick={async () => {
                    try {
                      const { isPermissionGranted, requestPermission, sendNotification } =
                        await import('@tauri-apps/plugin-notification')
                      let granted = await isPermissionGranted()
                      if (!granted) {
                        const perm = await requestPermission()
                        granted = perm === 'granted'
                      }
                      if (!granted) { toast.error(lang==='vi'?'Không được cấp quyền thông báo':'Notification permission denied'); return }
                      sendNotification({
                        title: 'FlashLearn',
                        body: lang==='vi'?'Đây là thông báo nhắc học thử nghiệm!':'This is a test study reminder!',
                      })
                      toast.success(lang==='vi'?'Đã gửi thông báo thử':'Test notification sent')
                    } catch (e) { toast.error(String(e)) }
                  }}
                  className="px-2.5 py-1 text-xs rounded-lg border transition-colors hover:opacity-80"
                  style={{ background: 'rgb(var(--fl-elev))', borderColor: 'rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-accent))' }}
                >
                  {lang==='vi'?'Thử ngay':'Test'}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── Backup ── */}
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-4" style={{ color: 'rgb(var(--fl-t3))' }}>{lang==='vi'?'AI Import':'AI Import'}</p>
        <div className="rounded-xl border divide-y" style={{ borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
          <div className="px-5 py-4">
            <p className="text-sm font-medium mb-0.5" style={{ color: 'rgb(var(--fl-t1))' }}>OpenRouter API Key</p>
            <p className="text-xs mb-3" style={{ color: 'rgb(var(--fl-t3))' }}>
              {lang==='vi'
                ? <>Miễn phí tại <span style={{color:'rgb(var(--fl-accent))'}}>openrouter.ai</span> · Tự động chọn model free tốt nhất</>
                : <>Free at <span style={{color:'rgb(var(--fl-accent))'}}>openrouter.ai</span> · Auto-selects best available free model</>}
            </p>
            <div className="flex gap-2">
              <input
                type="password"
                value={groqKeyInput}
                onChange={(e) => { setGroqKeyInput(e.target.value); setGroqKeySaved(false) }}
                placeholder="sk-or-..."
                className="flex-1 px-3 py-2 text-sm rounded-xl border font-mono"
                style={{ background: 'rgb(var(--fl-elev))', borderColor: 'rgb(var(--fl-border) / 0.10)', color: 'rgb(var(--fl-t1))' }}
              />
              <button
                onClick={() => { setGroqApiKey(groqKeyInput.trim()); setGroqKeySaved(true); toast.success(lang==='vi'?'Đã lưu API key':'API key saved') }}
                disabled={groqKeyInput.trim() === groqApiKey}
                className="px-4 py-2 rounded-xl text-sm font-medium text-white disabled:opacity-40 transition-all hover:brightness-110"
                style={{ background: 'rgb(var(--fl-accent))' }}
              >
                {groqKeySaved ? (lang==='vi'?'Đã lưu ✓':'Saved ✓') : (lang==='vi'?'Lưu':'Save')}
              </button>
            </div>
            {groqApiKey && (
              <p className="text-xs mt-2" style={{ color: '#34D399' }}>
                ✓ {lang==='vi'?'API key đã được cài':'API key configured'} · {groqApiKey.slice(0,8)}…
              </p>
            )}
          </div>
        </div>
      </section>

      {/* ── Backup ── */}
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-4" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.backup')}</p>
        <div className="rounded-xl border divide-y" style={{ borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'settings.export')}</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.exportDesc')}</p>
            </div>
            <button
              onClick={handleExport}
              disabled={busy}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white transition-colors disabled:opacity-40 hover:brightness-110"
              style={{ background: 'rgb(var(--fl-accent))' }}
            >
              {exporting ? t(lang, 'settings.exporting') : t(lang, 'settings.export')}
            </button>
          </div>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'settings.import')}</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.importDesc')}</p>
            </div>
            <button
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40"
              style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.10)', color: 'rgb(var(--fl-t1))' }}
            >
              {importing ? t(lang, 'settings.importing') : t(lang, 'settings.import')}
            </button>
            <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleFileChange} className="hidden" />
          </div>
        </div>
      </section>

      {/* ── Sync ── */}
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-4" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.sync')}</p>
        <div className="rounded-xl border divide-y" style={{ borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'settings.syncMobile')}</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.syncMobileDesc')}</p>
            </div>
            <button
              onClick={() => navigate('/qr-sync')}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white transition-colors hover:brightness-110 shrink-0 ml-4"
              style={{ background: 'rgb(var(--fl-accent))' }}
            >
              {t(lang, 'settings.syncMobile')}
            </button>
          </div>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'settings.realtime')}</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.realtimeDesc')}</p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ background: 'rgba(52,211,153,0.12)', color: '#34D399' }}>
              {t(lang, 'settings.active')}
            </span>
          </div>
        </div>
      </section>

      {/* ── Account ── */}
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-4" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.account')}</p>
        <div className="rounded-xl border divide-y" style={{ borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
          {user?.isAnonymous ? (
            /* Guest account */
            <div className="flex items-center justify-between px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'settings.guest')}</p>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: 'rgb(var(--fl-elev))', color: 'rgb(var(--fl-t3))' }}>LOCAL</span>
                </div>
                <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.guestDesc')}</p>
              </div>
              <button
                onClick={() => navigate('/login')}
                disabled={busy}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white transition-colors disabled:opacity-40 hover:brightness-110 shrink-0 ml-4"
                style={{ background: 'rgb(var(--fl-accent))' }}
              >
                {t(lang, 'settings.createAccount')}
              </button>
            </div>
          ) : (
            /* Real account */
            <div className="flex items-center justify-between px-5 py-4">
              <div>
                <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>{user?.email}</p>
                <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'settings.subtitleUser')}</p>
              </div>
              <button
                onClick={handleSignOut}
                disabled={busy}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40 shrink-0 ml-4"
                style={{ background: 'rgba(239,68,68,0.10)', color: '#F87171', border: '1px solid rgba(239,68,68,0.14)' }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.16)' }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.10)' }}
              >
                {signOutLoading ? t(lang, 'settings.signingOut') : t(lang, 'settings.signOut')}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
