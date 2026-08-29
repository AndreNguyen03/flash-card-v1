import { useState } from 'react'
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native'
import { useRouter } from 'expo-router'
import { authApi } from '../../src/features/auth/authApi'

export default function Settings() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleSignOut() {
    setLoading(true)
    try {
      await authApi.signOut()
      router.replace('/login')
    } finally {
      setLoading(false)
    }
  }

  return (
    <View className="flex-1 p-6 bg-white dark:bg-gray-900">
      <Text className="text-3xl font-bold text-gray-900 dark:text-white mb-8">Settings</Text>

      <View className="border-t border-gray-200 dark:border-gray-700 pt-8">
        <Text className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Account</Text>
        <TouchableOpacity
          onPress={handleSignOut}
          disabled={loading}
          className="px-4 py-3 bg-red-600 rounded-lg items-center"
          style={{ opacity: loading ? 0.5 : 1 }}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text className="text-white font-medium">Sign Out</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  )
}
