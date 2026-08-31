import '../global.css'
import { useEffect } from 'react'
import { Stack, useRouter, useSegments } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useIsDark } from '../src/lib/colors'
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
  const isDark = useIsDark()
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
    <SafeAreaProvider>
      <AuthGuard />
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
  )
}
