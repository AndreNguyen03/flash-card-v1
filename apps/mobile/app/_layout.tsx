import '../global.css'
import { useEffect } from 'react'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useIsDark } from '../src/lib/colors'
import { supabase } from '../src/lib/supabase'
import { useAppStore } from '../src/store'
import { mapSupabaseUser } from '../src/features/auth/authApi'
import { ErrorBoundary } from '../src/components/ErrorBoundary'

export default function RootLayout() {
  const isDark = useIsDark()
  const setUser = useAppStore((s) => s.setUser)
  const setSessionLoading = useAppStore((s) => s.setSessionLoading)

  useEffect(() => {
    let cancelled = false

    async function init() {
      try {
        const { data } = await supabase.auth.getSession()
        if (cancelled) return
        if (data.session?.user) {
          setUser(mapSupabaseUser(data.session.user))
        } else {
          try {
            const { data: anonData } = await supabase.auth.signInAnonymously()
            if (!cancelled) setUser(anonData.session?.user ? mapSupabaseUser(anonData.session.user) : null)
          } catch {
            if (!cancelled) setUser(null)
          }
        }
      } catch {
        if (!cancelled) setUser(null)
      } finally {
        if (!cancelled) setSessionLoading(false)
      }
    }

    init()

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ? mapSupabaseUser(session.user) : null)
    })

    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [])

  return (
    <ErrorBoundary>
    <SafeAreaProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          animationDuration: 200,
          presentation: 'card',
          gestureEnabled: true,
          fullScreenGestureEnabled: true,
          detachInactiveScreens: false,
          contentStyle: {
            backgroundColor: '#0F1115',
          },
          cardStyle: { backgroundColor: '#0F1115' } as any,
          cardOverlayEnabled: true,
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="login" />
        <Stack.Screen name="topics/[topicId]" />
        <Stack.Screen name="study/[topicId]" />
        <Stack.Screen name="study/due" />
        <Stack.Screen name="study/mixed" />
        <Stack.Screen name="study/weak" />
        <Stack.Screen name="search" />
        <Stack.Screen
          name="qr-scan"
          options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom', gestureEnabled: false }}
        />
      </Stack>
      <StatusBar style={isDark ? 'light' : 'dark'} />
    </SafeAreaProvider>
    </ErrorBoundary>
  )
}
