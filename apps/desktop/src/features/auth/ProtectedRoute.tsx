import { Navigate, Outlet } from 'react-router-dom'
import { useAppStore } from '../../store'

export function ProtectedRoute() {
  const user = useAppStore((s) => s.user)
  const sessionLoading = useAppStore((s) => s.sessionLoading)

  if (sessionLoading) return null

  if (!user) return <Navigate to="/login" replace />

  return <Outlet />
}
