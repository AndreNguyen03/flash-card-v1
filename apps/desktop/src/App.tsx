import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { listen } from '@tauri-apps/api/event'
import { Toaster } from 'sonner'
import { LayoutDashboard, Library, Clock3, Shuffle, AlertTriangle, Settings } from 'lucide-react'
import { useAppStore } from './store'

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

const navItems = [
  { to: '/', label: 'Dashboard', end: true, icon: LayoutDashboard },
  { to: '/topics', label: 'Topics', icon: Library },
  { to: '/study/due', label: 'Due Cards', icon: Clock3 },
  { to: '/study/mixed', label: 'Mixed Review', icon: Shuffle },
  { to: '/study/weak', label: 'Weak Cards', icon: AlertTriangle },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export default function App() {
  const theme         = useAppStore((s) => s.theme)
  const overlayMode   = useAppStore((s) => s.overlayMode)
  const setOverlayMode = useAppStore((s) => s.setOverlayMode)
  const navigate      = useNavigate()
  const overlayRef    = useRef(overlayMode)
  overlayRef.current  = overlayMode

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
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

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
        {/* Sidebar — fixed khi scroll, surface #13161C tách khỏi bg #0F1115 */}
        <aside
          className="w-56 lg:w-60 xl:w-64 shrink-0 flex flex-col border-r h-screen sticky top-0 overflow-hidden"
          style={{
            background: 'rgb(var(--fl-surface))',
            borderColor: 'rgb(var(--fl-border) / 0.08)',
          }}
        >
          {/* Logo + Alt+Q luôn hiện ở trên để biết bấm */}
          <div className="px-4 pt-5 pb-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: 'rgb(var(--fl-accent) / 0.15)' }}
              >
                <span
                  className="text-xs font-bold"
                  style={{ color: 'rgb(var(--fl-accent))' }}
                >FL</span>
              </div>
              <span
                className="text-sm font-semibold tracking-tight"
                style={{ color: 'rgb(var(--fl-t1))' }}
              >FlashLearn</span>
            </div>
            {/* Focus Mode — rename từ Overlay để dễ hiểu */}
            <div
              className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border"
              style={{
                background: 'rgb(var(--fl-accent) / 0.10)',
                borderColor: 'rgb(var(--fl-accent) / 0.18)',
                color: 'rgb(var(--fl-accent))',
              }}
              title="Alt+Q để bật Focus Mode — Floating Flashcard luôn nổi trên mọi cửa sổ"
            >
              <span className="px-1 py-0.5 rounded text-[10px] font-bold" style={{ background: 'rgb(var(--fl-accent))', color: '#fff' }}>Alt</span>
              <span>+</span>
              <span className="px-1 py-0.5 rounded text-[10px] font-bold" style={{ background: 'rgb(var(--fl-accent))', color: '#fff' }}>Q</span>
              <span className="ml-1 opacity-80">Focus Mode</span>
            </div>
          </div>

          {/* Nav — lucide icons thống nhất, hierarchy rõ */}
          <nav className="flex-1 px-2 space-y-0.5 overflow-y-auto min-h-0">
            {navItems.map(({ to, label, end, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-all duration-100 ${
                    isActive
                      ? 'font-medium'
                      : 'hover:opacity-100'
                  }`
                }
                style={({ isActive }) => isActive
                  ? { background: 'rgb(var(--fl-accent) / 0.12)', color: 'rgb(var(--fl-accent))' }
                  : { color: 'rgb(var(--fl-t2))' }
                }
                onMouseEnter={(e) => {
                  const el = e.currentTarget
                  if (!el.getAttribute('aria-current')) {
                    el.style.background = 'rgb(var(--fl-elev))'
                    el.style.color = 'rgb(var(--fl-t1))'
                  }
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget
                  if (!el.getAttribute('aria-current')) {
                    el.style.background = ''
                    el.style.color = 'rgb(var(--fl-t2))'
                  }
                }}
              >
                <Icon className="w-4 h-4 shrink-0 stroke-[1.7]" />
                {label}
              </NavLink>
            ))}
          </nav>

          {/* Footer nhỏ gọn — vẫn giữ nhưng không còn là chỗ duy nhất chứa Alt+Q */}
          <div
            className="px-4 py-2.5 border-t shrink-0 flex items-center justify-between"
            style={{ borderColor: 'rgb(var(--fl-border) / 0.06)' }}
          >
            <p className="text-[10px]" style={{ color: 'rgb(var(--fl-t3))' }}>
              {isTauri() ? 'Tauri •' : 'Web •'} Dark first
            </p>
            <span className="text-[10px] px-1.5 py-0.5 rounded" style={{ background: 'rgb(var(--fl-elev))', color: 'rgb(var(--fl-t3))', border: '1px solid rgb(var(--fl-border) / 0.08)' }}>⌘K soon</span>
          </div>
        </aside>

        {/* Main — scroll riêng, sidebar đứng yên */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden min-w-0" style={{ color: 'rgb(var(--fl-t1))' }}>
          <Outlet />
        </main>
      </div>
      <Toaster position="bottom-right" richColors theme={theme as 'light' | 'dark'} toastOptions={{ style: { background: 'rgb(var(--fl-surface))', border: '1px solid rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' } }} />
    </div>
  )
}
