import { NavLink, Outlet } from 'react-router-dom'
import { useAppStore } from './store'

const navItems = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/topics', label: 'Topics' },
  { to: '/settings', label: 'Settings' },
]

export default function App() {
  const theme = useAppStore((s) => s.theme)

  return (
    <div className={theme}>
      <div className="min-h-screen flex bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
        <aside className="w-52 shrink-0 border-r border-gray-200 dark:border-gray-700 flex flex-col py-6 px-3 gap-1">
          <span className="px-3 mb-4 text-lg font-bold tracking-tight">FlashLearn</span>
          {navItems.map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </aside>
        <main className="flex-1 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
