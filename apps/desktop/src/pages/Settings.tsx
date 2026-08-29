import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authApi } from '../features/auth/authApi'

export default function Settings() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)

  async function handleSignOut() {
    setLoading(true)
    try {
      await authApi.signOut()
      navigate('/login', { replace: true })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-8 space-y-8">
      <h1 className="text-3xl font-bold">Settings</h1>

      <div className="border-t border-gray-200 dark:border-gray-700 pt-8">
        <h2 className="text-lg font-semibold mb-4">Account</h2>
        <button
          onClick={handleSignOut}
          disabled={loading}
          className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg font-medium transition-colors"
        >
          {loading ? 'Signing out…' : 'Sign Out'}
        </button>
      </div>
    </div>
  )
}
