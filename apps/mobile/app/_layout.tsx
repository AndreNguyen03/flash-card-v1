import '../global.css'
import { useEffect } from 'react'
import { Stack, useRouter, useSegments } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useColorScheme } from 'react-native'
import { supabase } from '../src/lib/supabase'
import { useAppStore } from '../src/store'
import { mapSupabaseUser } from '../src/features/auth/authApi'

function AuthGuard() {
  const user = useAppStore((s) => s.user)
  const sessionLoading = useAppStore((s) => s.sessionLoading)
  const segments = useSegments()
  const router = useRouter()

  useEffect(() => {
    if (sessionLoading) return

    const inAuthRoute = segments[0] === 'login'

    if (!user && !inAuthRoute) {
      router.replace('/login')
    } else if (user && inAuthRoute) {
      router.replace('/(tabs)')
    }
  }, [user, sessionLoading, segments])

  return null
}

export default function RootLayout() {
  const colorScheme = useColorScheme()
  const setUser = useAppStore((s) => s.setUser)
  const setSessionLoading = useAppStore((s) => s.setSessionLoading)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ? mapSupabaseUser(data.session.user) : null)
      setSessionLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ? mapSupabaseUser(session.user) : null)
    })

    return () => subscription.unsubscribe()
  }, [])

  return (
    <>
      <AuthGuard />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: colorScheme === 'dark' ? '#111827' : '#ffffff',
          },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="login" />
        <Stack.Screen name="topics/[topicId]" />
        <Stack.Screen name="study/[topicId]" />
      </Stack>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
    </>
  )
}
