import { useEffect, useState } from 'react'
import { View, Text, TouchableOpacity } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { router, useLocalSearchParams } from 'expo-router'
import { t } from '@flashlearn/shared-utils'
import { getBalance } from '../src/api/billing'
import { useAppStore } from '../src/store'
import { useColors } from '../src/lib/colors'

export default function Success() {
  const lang = useAppStore((s:any)=>s.language) as 'vi'|'en'
  const { session_id, pack } = useLocalSearchParams<{ session_id?: string; pack?: string }>()
  const c = useColors()
  const [balance, setBalance] = useState<number | null>(null)

  useEffect(() => {
    getBalance().then(setBalance).catch(() => {})
    const tmr = setInterval(() => getBalance().then(setBalance).catch(() => {}), 2000)
    return () => clearInterval(tmr)
  }, [])

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#34D39922', borderWidth: 2, borderColor: '#34D39944', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
        <Ionicons name="checkmark" size={32} color="#34D399" />
      </View>
      <Text style={{ fontSize: 20, fontWeight: '800', color: c.t1, textAlign: 'center' }}>{t(lang, 'success.title')}</Text>
      <Text style={{ fontSize: 13, color: c.t2, textAlign: 'center', marginTop: 8 }}>{pack ? t(lang, 'success.pack', { pack: String(pack) }) : t(lang, 'success.generic')}</Text>
      {session_id && <Text style={{ fontSize: 10, color: c.t3, marginTop: 8, textAlign: 'center' }}>{String(session_id).slice(0, 40)}...</Text>}
      <View style={{ marginTop: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="wallet-outline" size={16} color={c.accent} />
        <Text style={{ fontSize: 13, fontWeight: '700', color: c.t1 }}>{balance === null ? t(lang, 'success.updating') : t(lang, 'pricing.balance', { balance: String(balance) })}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 24 }}>
        <TouchableOpacity onPress={() => router.replace('/(tabs)/topics' as never)} style={{ backgroundColor: c.accent, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12 }}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>{t(lang, 'success.toTopics')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.replace('/pricing' as never)} style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12 }}>
          <Text style={{ color: c.t1, fontWeight: '600' }}>{t(lang, 'success.buyMore')}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  )
}
