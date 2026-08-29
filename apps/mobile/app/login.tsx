import { useState } from 'react'
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native'
import { authApi } from '../src/features/auth/authApi'

export default function Login() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [confirmationSent, setConfirmationSent] = useState(false)

  async function handleSubmit() {
    setError(null)
    setLoading(true)
    try {
      if (mode === 'signup') {
        const { session } = await authApi.signUp(email, password)
        if (!session) {
          setConfirmationSent(true)
        }
      } else {
        await authApi.signIn(email, password)
        // AuthGuard in _layout.tsx handles redirect after auth state change
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  if (confirmationSent) {
    return (
      <View className="flex-1 items-center justify-center bg-white dark:bg-gray-900 px-6">
        <View className="w-full max-w-sm items-center">
          <Text className="text-4xl mb-4">📧</Text>
          <Text className="text-xl font-bold text-gray-900 dark:text-white mb-3">
            Check your email
          </Text>
          <Text className="text-center text-gray-500 dark:text-gray-400 mb-6">
            We sent a confirmation link to{' '}
            <Text className="font-semibold text-gray-900 dark:text-white">{email}</Text>. Click it
            to activate your account, then come back and sign in.
          </Text>
          <TouchableOpacity
            onPress={() => {
              setConfirmationSent(false)
              setMode('signin')
            }}
          >
            <Text className="text-blue-600 dark:text-blue-400 text-sm">Back to sign in</Text>
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  return (
    <View className="flex-1 items-center justify-center bg-white dark:bg-gray-900 px-6">
      <View className="w-full max-w-sm">
        <Text className="text-2xl font-bold text-center text-gray-900 dark:text-white mb-2">
          FlashLearn
        </Text>
        <Text className="text-center text-gray-500 dark:text-gray-400 mb-8">
          {mode === 'signin' ? 'Sign in to continue' : 'Create your account'}
        </Text>

        <View className="mb-4">
          <Text className="text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoCorrect={false}
            className="w-full px-3 py-3 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
          />
        </View>

        <View className="mb-4">
          <Text className="text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">
            Password
          </Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            className="w-full px-3 py-3 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
          />
        </View>

        {error ? (
          <Text className="text-sm text-red-600 dark:text-red-400 mb-4">{error}</Text>
        ) : null}

        <TouchableOpacity
          onPress={handleSubmit}
          disabled={loading}
          className="w-full py-3 bg-blue-600 rounded-lg items-center mb-6"
          style={{ opacity: loading ? 0.5 : 1 }}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text className="text-white font-medium">
              {mode === 'signin' ? 'Sign In' : 'Sign Up'}
            </Text>
          )}
        </TouchableOpacity>

        <View className="flex-row justify-center">
          <Text className="text-sm text-gray-500 dark:text-gray-400">
            {mode === 'signin' ? "Don't have an account? " : 'Already have an account? '}
          </Text>
          <TouchableOpacity
            onPress={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin')
              setError(null)
            }}
          >
            <Text className="text-sm text-blue-600 dark:text-blue-400">
              {mode === 'signin' ? 'Sign up' : 'Sign in'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  )
}
