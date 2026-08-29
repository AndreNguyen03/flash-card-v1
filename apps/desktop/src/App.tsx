import { Outlet } from 'react-router-dom'
import { useAppStore } from './store'

export default function App() {
  const theme = useAppStore((s) => s.theme)

  return (
    <div className={theme}>
      <div className="min-h-screen bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
        <Outlet />
      </div>
    </div>
  )
}
