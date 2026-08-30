import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppStore } from '../store'
import { authApi } from '../features/auth/authApi'
import { backupApi } from '../api/backup'
import type { BackupData } from '../api/backup'

function Section({ title, description, children }: {
  title: string; description?: string; children: React.ReactNode
}) {
  return (
    <div
      className="rounded-2xl border p-6"
      style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}
    >
      <h2 className="text-sm font-semibold mb-0.5" style={{ color: 'rgb(var(--fl-t1))' }}>{title}</h2>
      {description && (
        <p className="text-xs mb-5 leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>{description}</p>
      )}
      {!description && <div className="mb-5" />}
      {children}
    </div>
  )
}

export default function Settings() {
  const navigate    = useNavigate()
  const user        = useAppStore((s) => s.user)
  const fileRef     = useRef<HTMLInputElement>(null)

  const [signOutLoading, setSignOutLoading] = useState(false)
  const [exporting, setExporting]           = useState(false)
  const [importing, setImporting]           = useState(false)
  const [msg, setMsg]                       = useState<{ ok: boolean; text: string } | null>(null)

  async function handleSignOut() {
    setSignOutLoading(true)
    try { await authApi.signOut(); navigate('/login', { replace: true }) }
    finally { setSignOutLoading(false) }
  }

  async function handleExport() {
    if (!user) return
    setExporting(true); setMsg(null)
    try {
      const data = await backupApi.exportData(user.id)
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url  = URL.createObjectURL(blob)
      const a    = Object.assign(document.createElement('a'), {
        href: url,
        download: `flashlearn-backup-${new Date().toISOString().slice(0, 10)}.json`,
      })
      a.click(); URL.revokeObjectURL(url)
      setMsg({ ok: true, text: `Exported ${data.topics.length} topics and ${data.flashcards.length} cards.` })
    } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : 'Export failed' }) }
    finally { setExporting(false) }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !user) return
    e.target.value = ''
    setImporting(true); setMsg(null)
    try {
      const data: BackupData = JSON.parse(await file.text())
      await backupApi.importData(user.id, data)
      setMsg({ ok: true, text: `Restored ${data.topics.length} topics, ${data.flashcards.length} cards, and ${data.reviewLogs?.length ?? 0} review logs.` })
    } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : 'Import failed' }) }
    finally { setImporting(false) }
  }

  const busy = signOutLoading || exporting || importing

  const theme = useAppStore((s) => s.theme)
  const setTheme = useAppStore((s) => s.setTheme)

  return (
    <div className="w-full max-w-2xl mx-auto p-6 md:p-8 lg:p-10 space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>Settings</h1>

      <div className="space-y-6">
        <Section title="Appearance" description="Dark-first, Indigo #6366F1. Light hỗ trợ ban ngày.">
          <div className="flex gap-3">
            {(['dark','light'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTheme(t)}
                className="flex-1 py-3 rounded-xl text-sm font-medium capitalize transition-all duration-100 border"
                style={{
                  background: theme === t ? 'rgb(var(--fl-accent))' : 'rgb(var(--fl-elev))',
                  color: theme === t ? '#fff' : 'rgb(var(--fl-t1))',
                  borderColor: theme === t ? 'rgb(var(--fl-accent))' : 'rgb(var(--fl-border) / 0.08)',
                }}
              >
                {t === 'dark' ? '🌙 Dark' : '☀️ Light'} {theme===t ? '· đang dùng' : ''}
              </button>
            ))}
          </div>
        </Section>

        <Section title="Study Preferences" description="Tùy chỉnh nhịp học — ít nhưng đều đặn thắng nhiều nhưng nản.">
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-xl border" style={{ background: 'rgb(var(--fl-elev))', borderColor: 'rgb(var(--fl-border) / 0.06)' }}>
              <div>
                <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>Daily goal</p>
                <p className="text-xs" style={{ color: 'rgb(var(--fl-t3))' }}>Số thẻ mục tiêu mỗi ngày</p>
              </div>
              <span className="text-sm font-semibold px-3 py-1.5 rounded-lg" style={{ background: 'rgb(var(--fl-surface))', border: '1px solid rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' }}>20 cards</span>
            </div>
            <div className="flex items-center justify-between p-4 rounded-xl border" style={{ background: 'rgb(var(--fl-elev))', borderColor: 'rgb(var(--fl-border) / 0.06)' }}>
              <div>
                <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>Focus Mode</p>
                <p className="text-xs" style={{ color: 'rgb(var(--fl-t3))' }}>Floating flashcard — Alt+Q</p>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-full font-medium" style={{ background: 'rgba(52,211,153,0.12)', color: '#34D399' }}>Enabled</span>
            </div>
          </div>
        </Section>

        <Section title="Backup & Restore" description="Export JSON · Import để khôi phục. Đồng bộ qua Supabase Realtime.">
          {msg && (
            <div
              className="mb-4 px-4 py-2.5 rounded-xl text-xs border"
              style={{
                background: msg.ok ? 'rgba(52,211,153,0.08)'   : 'rgba(239,68,68,0.07)',
                borderColor: msg.ok ? 'rgba(52,211,153,0.2)'   : 'rgba(239,68,68,0.15)',
                color:       msg.ok ? '#34D399'                 : '#F87171',
              }}
            >
              {msg.text}
            </div>
          )}
          <div className="flex gap-3">
            <button
              onClick={handleExport}
              disabled={busy}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-white transition-all duration-100 disabled:opacity-40"
              style={{ background: 'rgb(var(--fl-accent))' }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.filter = 'brightness(1.08)' }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.filter = '' }}
            >
              {exporting ? 'Exporting…' : 'Export'}
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-100 disabled:opacity-40"
              style={{ background: 'rgb(var(--fl-elev))', color: 'rgb(var(--fl-t1))' }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.filter = 'brightness(1.06)' }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.filter = '' }}
            >
              {importing ? 'Importing…' : 'Import'}
            </button>
            <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleFileChange} className="hidden" />
          </div>
        </Section>

        <Section title="Sync" description="Realtime sync qua Supabase — thay đổi trên mobile hiện ngay trên desktop.">
          <p className="text-xs leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>Realtime đã bật cho topics, flashcards, review_logs. Không cần cấu hình.</p>
        </Section>

        <Section title="Account" description="Đăng xuất sẽ xóa session local.">
          <button
            onClick={handleSignOut}
            disabled={busy}
            className="px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-100 disabled:opacity-40"
            style={{ background: 'rgba(239,68,68,0.10)', color: '#F87171' }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.16)' }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.10)' }}
          >
            {signOutLoading ? 'Signing out…' : 'Sign out'}
          </button>
        </Section>
      </div>
    </div>
  )
}
