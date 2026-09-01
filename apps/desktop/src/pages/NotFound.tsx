import { Link, useRouteError } from 'react-router-dom'
import { useAppStore } from '../store'
import { t } from '@flashlearn/shared-utils'

export default function NotFound() {
  const lang = (useAppStore((s:any)=>s.language) ?? 'vi') as 'vi'|'en'
  const err = useRouteError() as any
  const msg = err?.statusText || err?.message || '404 Not Found'
  const is404 = err?.status === 404 || String(msg).includes('404')
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-8 text-center">
      <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ background: 'rgba(248,113,113,0.12)', border: '1px solid rgba(248,113,113,0.18)' }}>
        <span style={{ fontSize: 28 }}>{is404 ? '?' : '!'}</span>
      </div>
      <h1 className="text-xl font-bold" style={{ color: 'rgb(var(--fl-t1))' }}>{is404 ? (lang==='vi'?'Không tìm thấy trang':'Page not found') : t(lang,'error.somethingWrong')}</h1>
      <p className="text-sm mt-2 max-w-md" style={{ color: 'rgb(var(--fl-t2))' }}>{is404 ? (lang==='vi'?'Đường dẫn không tồn tại hoặc đã được di chuyển.':'The page you are looking for does not exist.') : String(msg)}</p>
      <div className="flex gap-3 mt-6">
        <Link to="/" className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white" style={{ background: 'rgb(var(--fl-accent))' }}>{lang==='vi'?'Về trang chủ':'Go home'}</Link>
        <Link to="/topics" className="px-5 py-2.5 rounded-xl text-sm font-medium border" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' }}>{lang==='vi'?'Tới Topics':'Go to Topics'}</Link>
      </div>
    </div>
  )
}
