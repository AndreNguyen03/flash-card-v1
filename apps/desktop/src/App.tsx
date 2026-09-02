import React, { useEffect, useRef } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { listen } from '@tauri-apps/api/event'
import { Toaster } from 'sonner'
import { LayoutDashboard, Library, CalendarDays, Clock3, Shuffle, AlertTriangle, Settings } from 'lucide-react'
import { useAppStore } from './store'
import { t } from '@flashlearn/shared-utils'
import { useReminder } from './hooks/useReminder'
import { initLocalDb } from './lib/localDb'

function NavItem({ to, end, icon: Icon, title, children }: { to: string; end?: boolean; icon: React.ElementType; title?: string; children: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      end={end}
      title={title}
      className={({ isActive }) =>
        `flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] transition-all duration-100 ${isActive ? 'font-semibold' : ''}`
      }
      style={({ isActive }) => isActive
        ? { background: 'rgb(var(--fl-accent) / 0.12)', color: 'rgb(var(--fl-accent))' }
        : { color: 'rgb(var(--fl-t2))' }
      }
      onMouseEnter={(e) => {
        const el = e.currentTarget
        if (!el.getAttribute('aria-current')) { el.style.background = 'rgb(var(--fl-elev))'; el.style.color = 'rgb(var(--fl-t1))' }
      }}
      onMouseLeave={(e) => {
        const el = e.currentTarget
        if (!el.getAttribute('aria-current')) { el.style.background = ''; el.style.color = 'rgb(var(--fl-t2))' }
      }}
    >
      <Icon className="w-[18px] h-[18px] shrink-0 stroke-[1.6]" />
      {children}
    </NavLink>
  )
}

const OVERLAY_W = 480
const OVERLAY_H = 320
const NORMAL_W  = 1200
const NORMAL_H  = 800

const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

async function getWin() {
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  return getCurrentWindow()
}
async function logSize(w: number, h: number) {
  const { LogicalSize } = await import('@tauri-apps/api/dpi')
  return new LogicalSize(w, h)
}

export default function App() {
  const theme         = useAppStore((s) => s.theme)
  const lang          = useAppStore((s) => s.language)
  const overlayMode   = useAppStore((s) => s.overlayMode)
  const setOverlayMode = useAppStore((s) => s.setOverlayMode)
  const navigate      = useNavigate()
  const overlayRef    = useRef(overlayMode)
  useReminder()
  overlayRef.current  = overlayMode

  // Init local SQLite schema on startup
  useEffect(() => {
    if (!isTauri()) return
    initLocalDb().catch((e) => console.error('[localDb init]', e))
  }, [])

  const mainNav = [
    { to: '/', label: t(lang, 'nav.dashboard'), end: true, icon: LayoutDashboard, title: undefined },
    { to: '/topics', label: t(lang, 'nav.topics'), icon: Library, title: undefined },
    { to: '/review', label: lang === 'vi' ? 'Lịch ôn' : 'Review', icon: CalendarDays, title: lang === 'vi' ? 'Kế hoạch ôn tập 7 ngày tới' : '7-day review forecast' },
  ]
  const studyNav = [
    { to: '/study/due', label: t(lang, 'nav.due'), icon: Clock3, title: lang === 'vi' ? 'Thẻ đến hạn hôm nay theo lịch SRS' : 'Cards due today by SRS schedule' },
    { to: '/study/mixed', label: t(lang, 'nav.mixed'), icon: Shuffle, title: lang === 'vi' ? 'Chọn nhiều chủ đề để ôn cùng lúc' : 'Pick multiple topics to study together' },
    { to: '/study/weak', label: t(lang, 'nav.weak'), icon: AlertTriangle, title: lang === 'vi' ? 'Thẻ có tỷ lệ sai cao nhất' : 'Cards with highest error rate' },
  ]
  const bottomNav = [
    { to: '/settings', label: t(lang, 'nav.settings'), icon: Settings, title: undefined },
  ]

  // Click vào notification → mở app lên
  useEffect(() => {
    if (!isTauri()) return
    let unlisten: (() => void) | undefined
    import('@tauri-apps/plugin-notification').then(({ onAction }) => {
      onAction(async () => {
        try {
          const win = await getWin()
          await win.show()
          await win.setFocus()
        } catch (e) { console.error('[notification action]', e) }
      }).then((fn) => { unlisten = fn })
    }).catch(() => {})
    return () => { unlisten?.() }
  }, [])

  useEffect(() => {
    if (!isTauri()) return
    const enterOverlay = async () => {
      try {
        const win = await getWin()
        await win.setDecorations(false)
        await win.setAlwaysOnTop(true)
        await win.setSize(await logSize(OVERLAY_W, OVERLAY_H))
        await win.setFocus()
        setOverlayMode(true)
        navigate('/overlay')
      } catch (e) { console.error('[overlay] enter', e) }
    }
    const exitOverlay = async () => {
      try {
        const win = await getWin()
        await win.setAlwaysOnTop(false)
        await win.setDecorations(true)
        await win.setSize(await logSize(NORMAL_W, NORMAL_H))
        setOverlayMode(false)
        navigate('/')
      } catch (e) { console.error('[overlay] exit', e) }
    }
    const unlisten = listen<void>('toggle-overlay', () => {
      if (overlayRef.current) exitOverlay()
      else enterOverlay()
    })
    return () => { unlisten.then((fn) => fn()).catch(() => {}) }
  }, [])

  useEffect(() => {
    if (!isTauri() || overlayMode) return
    getWin().then(async (win) => {
      await win.setAlwaysOnTop(false)
      await win.setDecorations(true)
      await win.setSize(await logSize(NORMAL_W, NORMAL_H))
    }).catch((e) => console.error('[overlay] restore', e))
  }, [overlayMode])

  if (overlayMode) {
    return (
      <div className={theme} style={{ height: '100vh' }}>
        <Outlet />
        <Toaster position="bottom-right" richColors theme={theme as 'light' | 'dark'} toastOptions={{ style: { background: 'rgb(var(--fl-surface))', border: '1px solid rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' } }} />
      </div>
    )
  }

  return (
    <div className={theme}>
      <div
        className="h-screen flex overflow-hidden"
        style={{ background: 'rgb(var(--fl-bg))' }}
      >
        <aside
          className="w-56 lg:w-60 xl:w-64 shrink-0 flex flex-col border-r h-screen sticky top-0 overflow-hidden"
          style={{
            background: 'rgb(var(--fl-surface))',
            borderColor: 'rgb(var(--fl-border) / 0.08)',
          }}
        >
          <div className="px-4 pt-5 pb-4 shrink-0">
            <img
              src={theme === 'dark' ? '/logo-dark.png' : '/logo-light.png'}
              alt="FlashLearn"
              className="w-full h-auto"
              style={{ objectFit: 'contain', display: 'block' }}
            />
            <p className="mt-2 text-[10px]" style={{ color: 'rgb(var(--fl-t3))' }}
              title="Alt+Q — Floating Flashcard always on top"
            >
              <span className="font-mono font-semibold" style={{ color: 'rgb(var(--fl-t2))' }}>Alt+Q</span>
              {' '}· {t(lang, 'app.focusMode')}
            </p>
          </div>

          <nav className="flex-1 px-2 overflow-y-auto min-h-0 flex flex-col">
            <div className="space-y-0.5">
              {mainNav.map(({ to, label, end, icon: Icon, title }) => (
                <NavItem key={to} to={to} end={end} icon={Icon} title={title}>{label}</NavItem>
              ))}
            </div>

            <div className="mt-4">
              <p className="px-3 mb-1 text-[10px] font-semibold uppercase tracking-[0.12em]" style={{ color: 'rgb(var(--fl-t3))' }}>
                {lang === 'vi' ? 'Ôn tập' : 'Study'}
              </p>
              <div className="space-y-0.5">
                {studyNav.map(({ to, label, icon: Icon, title }) => (
                  <NavItem key={to} to={to} icon={Icon} title={title}>{label}</NavItem>
                ))}
              </div>
            </div>

            <div className="flex-1" />

            <div className="pb-2 space-y-0.5 border-t pt-2 mt-2" style={{ borderColor: 'rgb(var(--fl-border) / 0.07)' }}>
              {bottomNav.map(({ to, label, icon: Icon, title }) => (
                <NavItem key={to} to={to} icon={Icon} title={title}>{label}</NavItem>
              ))}
            </div>
          </nav>

          <div className="px-4 py-3 border-t shrink-0" style={{ borderColor: 'rgb(var(--fl-border) / 0.06)' }}>
            <p className="text-[10px] font-medium tracking-wide text-center" style={{ color: 'rgb(var(--fl-t3))' }}>
              © 2026 FlashLearn
            </p>
          </div>
        </aside>

        <main className="flex-1 overflow-y-auto overflow-x-hidden min-w-0" style={{ color: 'rgb(var(--fl-t1))' }}>
          <Outlet />
        </main>
      </div>
      <Toaster position="bottom-right" richColors theme={theme as 'light' | 'dark'} toastOptions={{ style: { background: 'rgb(var(--fl-surface))', border: '1px solid rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' } }} />
    </div>
  )
}
