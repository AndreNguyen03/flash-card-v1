import { useState } from 'react'
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, ScrollView } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { authApi } from '../src/features/auth/authApi'
import { useAppStore } from '../src/store'
import { useColors } from '../src/lib/colors'
import { t } from '@flashlearn/shared-utils'
import type { User } from '@flashlearn/shared-types'

export default function CreateAccount() {
  const lang = useAppStore((s:any)=>s.language) as 'vi'|'en'
  const user = useAppStore((s: { user: User | null }) => s.user)
  const c    = useColors()

  const [mode, setMode]         = useState<'signup' | 'signin' | 'forgot'>('signup')
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState<string | null>(null)
  const [loading, setLoading]   = useState(false)
  const [sent, setSent]         = useState(false)

  const isUpgrade = user?.isAnonymous

  async function handleSubmit() {
    setError(null)
    setLoading(true)
    try {
      if (mode === 'forgot') {
        await authApi.resetPassword(email)
        setSent(true)
      } else if (mode === 'signup') {
        if (isUpgrade) {
          await authApi.upgradeToEmailAccount(email, password)
          router.replace('/(tabs)')
        } else {
          const { session } = await authApi.signUp(email, password)
          if (!session) setSent(true)
          else router.replace('/(tabs)')
        }
      } else {
        await authApi.signIn(email, password)
        router.replace('/(tabs)')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t(lang, 'login.authFailed'))
    } finally {
      setLoading(false)
    }
  }

  const inputStyle = {
    backgroundColor: c.elevated,
    borderColor: c.border,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    color: c.t1,
    fontSize: 14,
    marginBottom: 12,
  }

  if (sent) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
        <Text style={{ fontSize: 48, marginBottom: 16 }}>&#128231;</Text>
        <Text style={{ fontSize: 18, fontWeight: '700', color: c.t1, marginBottom: 8, textAlign: 'center' }}>{t(lang, 'login.checkEmail')}</Text>
        <Text style={{ fontSize: 14, color: c.t2, textAlign: 'center', lineHeight: 20, marginBottom: 24 }}>
          {mode === 'forgot'
            ? t(lang, 'login.resetSent', { email })
            : t(lang, 'login.confirmSent', { email })}
        </Text>
        <TouchableOpacity onPress={() => { setSent(false); setMode('signin') }}>
          <Text style={{ color: c.accent, fontSize: 14, fontWeight: '600' }}>{t(lang, 'login.backToSignIn')}</Text>
        </TouchableOpacity>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }} keyboardShouldPersistTaps="handled">
        {/* Back */}
        <TouchableOpacity onPress={() => router.back()} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 32, alignSelf: 'flex-start' }}>
          <Ionicons name="arrow-back" size={18} color={c.t3} />
          <Text style={{ color: c.t3, fontSize: 14 }}>{t(lang, 'login.back')}</Text>
        </TouchableOpacity>

        {/* Header */}
        <Text style={{ fontSize: 22, fontWeight: '800', color: c.t1, marginBottom: 6 }}>
          {mode === 'forgot' ? t(lang, 'login.resetPassword') : isUpgrade ? t(lang, 'login.createYourAccount') : mode === 'signin' ? t(lang, 'login.welcomeBack') : t(lang, 'login.createAccount')}
        </Text>
        <Text style={{ fontSize: 14, color: c.t2, lineHeight: 20, marginBottom: 28 }}>
          {mode === 'forgot'
            ? t(lang, 'login.resetDesc')
            : isUpgrade
              ? t(lang, 'login.keepData')
              : mode === 'signin' ? t(lang, 'login.signInContinue') : t(lang, 'login.freeNote')}
        </Text>

        {/* Form */}
        <Text style={{ fontSize: 12, fontWeight: '600', color: c.t2, marginBottom: 6 }}>{t(lang, 'login.email')}</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder={t(lang, 'login.emailPlaceholder')}
          placeholderTextColor={c.t3}
          autoCapitalize="none"
          keyboardType="email-address"
          autoCorrect={false}
          style={inputStyle}
        />

        {mode !== 'forgot' && (
          <>
            <Text style={{ fontSize: 12, fontWeight: '600', color: c.t2, marginBottom: 6 }}>{t(lang, 'login.password')}</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder={t(lang, 'login.passwordPlaceholder')}
              placeholderTextColor={c.t3}
              secureTextEntry
              style={inputStyle}
            />
            {mode === 'signin' && (
              <TouchableOpacity onPress={() => { setMode('forgot'); setError(null) }} style={{ alignSelf: 'flex-start', marginBottom: 12 }}>
                <Text style={{ color: c.accent, fontSize: 12, fontWeight: '600' }}>{t(lang, 'login.forgot')}</Text>
              </TouchableOpacity>
            )}
          </>
        )}

        {error && (
          <View style={{ backgroundColor: 'rgba(239,68,68,0.10)', borderRadius: 8, padding: 10, marginBottom: 12 }}>
            <Text style={{ color: c.error, fontSize: 13 }}>{error}</Text>
          </View>
        )}

        <TouchableOpacity
          onPress={handleSubmit}
          disabled={loading || !email || (mode !== 'forgot' && !password)}
          style={{
            backgroundColor: c.accent,
            paddingVertical: 14,
            borderRadius: 12,
            alignItems: 'center',
            marginTop: 4,
            opacity: loading || !email || (mode !== 'forgot' && !password) ? 0.5 : 1,
          }}
        >
          {loading
            ? <ActivityIndicator color="#fff" size="small" />
            : <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>
                {mode === 'forgot' ? t(lang, 'login.sendReset') : mode === 'signin' ? t(lang, 'login.signIn') : isUpgrade ? t(lang, 'login.createAccount') : t(lang, 'login.signUp')}
              </Text>
          }
        </TouchableOpacity>

        {mode === 'forgot' ? (
          <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 20 }}>
            <Text style={{ color: c.t3, fontSize: 13 }}>{t(lang, 'login.remembered')} </Text>
            <TouchableOpacity onPress={() => { setMode('signin'); setError(null) }}>
              <Text style={{ color: c.accent, fontSize: 13, fontWeight: '600' }}>{t(lang, 'login.backToSignIn')}</Text>
            </TouchableOpacity>
          </View>
        ) : !isUpgrade && (
          <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 20 }}>
            <Text style={{ color: c.t3, fontSize: 13 }}>
              {mode === 'signin' ? t(lang, 'login.noAccount') : t(lang, 'login.hasAccount')}
            </Text>
            <TouchableOpacity onPress={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null) }}>
              <Text style={{ color: c.accent, fontSize: 13, fontWeight: '600' }}>
                {mode === 'signin' ? t(lang, 'login.signUp') : t(lang, 'login.signIn')}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}
