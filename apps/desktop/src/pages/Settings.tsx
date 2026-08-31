import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAppStore } from '../store'
import { authApi } from '../features/auth/authApi'
import { backupApi } from '../api/backup'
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
    try { await authApi.signOut(); navigate('/login', { replace: true }) }
    finally { setSignOutLoading(false) }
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
      toast.success('Backup exported', { description: `${data.topics.length} topics · ${data.flashcards.length} cards` })
    } catch (err) { toast.error('Export failed', { description: err instanceof Error ? err.message : undefined }) }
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
      toast.success('Backup restored', { description: `${data.topics.length} topics · ${data.flashcards.length} cards · ${data.reviewLogs?.length ?? 0} logs` })
    } catch (err) { toast.error('Import failed', { description: err instanceof Error ? err.message : undefined }) }
    finally { setImporting(false) }
  }

  const busy = signOutLoading || exporting || importing

  const theme = useAppStore((s) => s.theme)
  const setTheme = useAppStore((s) => s.setTheme)

  return (
    <div className="w-full max-w-5xl xl:max-w-6xl mx-auto px-8 py-8 space-y-8">
      {/* ── Page header ── */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>Settings</h1>
        <p className="text-sm mt-1" style={{ color: 'rgb(var(--fl-t2))' }}>
          {user?.email ?? 'Account preferences'}
        </p>
      </div>

      {/* ── Appearance ── */}
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-4" style={{ color: 'rgb(var(--fl-t3))' }}>Appearance</p>
        <div className="rounded-xl border divide-y" style={{ borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>Color scheme</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>Choose light or dark interface</p>
            </div>
            <div className="flex gap-2">
              {(['dark', 'light'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTheme(t)}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors border"
                  style={theme === t
                    ? { background: 'rgb(var(--fl-accent))', color: '#fff', borderColor: 'rgb(var(--fl-accent))' }
                    : { background: 'rgb(var(--fl-surface))', color: 'rgb(var(--fl-t2))', borderColor: 'rgb(var(--fl-border) / 0.10)' }
                  }
                >
                  {t === 'dark' ? 'Dark' : 'Light'}
                  {theme === t && <span className="ml-1 opacity-70">&#10003;</span>}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Study ── */}
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-4" style={{ color: 'rgb(var(--fl-t3))' }}>Study</p>
        <div className="rounded-xl border divide-y" style={{ borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>Daily goal</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>Target cards to review each day</p>
            </div>
            <span className="text-sm font-semibold px-3 py-1.5 rounded-lg" style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' }}>
              20 cards
            </span>
          </div>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>Focus Mode</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>Floating flashcard always on top — press Alt+Q</p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ background: 'rgba(52,211,153,0.12)', color: '#34D399' }}>
              Enabled
            </span>
          </div>
        </div>
      </section>

      {/* ── Backup ── */}
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-4" style={{ color: 'rgb(var(--fl-t3))' }}>Backup &amp; Restore</p>
        <div className="rounded-xl border divide-y" style={{ borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>Export data</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>Download all topics and cards as a JSON file</p>
            </div>
            <button
              onClick={handleExport}
              disabled={busy}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white transition-colors disabled:opacity-40 hover:brightness-110"
              style={{ background: 'rgb(var(--fl-accent))' }}
            >
              {exporting ? 'Exporting...' : 'Export'}
            </button>
          </div>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>Restore from backup</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>Import a previously exported JSON file</p>
            </div>
            <button
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40"
              style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.10)', color: 'rgb(var(--fl-t1))' }}
            >
              {importing ? 'Importing...' : 'Import'}
            </button>
            <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleFileChange} className="hidden" />
          </div>
        </div>
      </section>

      {/* ── Sync ── */}
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-4" style={{ color: 'rgb(var(--fl-t3))' }}>Sync</p>
        <div className="rounded-xl border divide-y" style={{ borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>Sync with Mobile</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>Generate a QR code to sync your data with the FlashLearn mobile app</p>
            </div>
            <button
              onClick={() => navigate('/qr-sync')}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white transition-colors hover:brightness-110 shrink-0 ml-4"
              style={{ background: 'rgb(var(--fl-accent))' }}
            >
              Sync with Mobile
            </button>
          </div>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>Realtime sync</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>Topics, cards, and review logs sync across all devices</p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ background: 'rgba(52,211,153,0.12)', color: '#34D399' }}>
              Active
            </span>
          </div>
        </div>
      </section>

      {/* ── Account ── */}
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-4" style={{ color: 'rgb(var(--fl-t3))' }}>Account</p>
        <div className="rounded-xl border" style={{ borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>{user?.email}</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fl-t3))' }}>Signing out clears your local session</p>
            </div>
            <button
              onClick={handleSignOut}
              disabled={busy}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40"
              style={{ background: 'rgba(239,68,68,0.10)', color: '#F87171', border: '1px solid rgba(239,68,68,0.14)' }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.16)' }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.10)' }}
            >
              {signOutLoading ? 'Signing out...' : 'Sign out'}
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
