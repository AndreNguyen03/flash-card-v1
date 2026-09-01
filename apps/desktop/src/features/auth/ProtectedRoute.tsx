import { Outlet } from 'react-router-dom'
import { useAppStore } from '../../store'

export function ProtectedRoute() {
  const sessionLoading = useAppStore((s) => s.sessionLoading)

  if (sessionLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'rgb(var(--fl-bg))' }}>
        <div className="w-7 h-7 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: 'rgb(var(--fl-accent))', borderTopColor: 'transparent' }} />
      </div>
    )
  }

  return <Outlet />
}
