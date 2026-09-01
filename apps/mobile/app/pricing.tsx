import { useEffect, useState } from 'react'
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, Linking, Alert } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import { CREDIT_PACKS } from '@flashlearn/shared-types'
import { t } from '@flashlearn/shared-utils'
import { getBalance, createCheckout } from '../src/api/billing'
import { useColors } from '../src/lib/colors'
import { useAppStore } from '../src/store'
import type { User } from '@flashlearn/shared-types'

export default function Pricing() {
  const lang = useAppStore((s:any)=>s.language) as 'vi'|'en'
  const user = useAppStore((s: { user: User | null }) => s.user)
  const c = useColors()
  const [balance, setBalance] = useState<number | null>(null)
  const [loadingPack, setLoadingPack] = useState<string | null>(null)

  useEffect(() => {
    getBalance().then(setBalance).catch(() => setBalance(0))
  }, [])

  const handleBuy = async (packId: string) => {
    if (!user || user.isAnonymous) {
      Alert.alert(t(lang, 'pricing.needLogin'), t(lang, 'pricing.needLoginDesc'), [
        { text: t(lang, 'pricing.login'), onPress: () => router.push('/login' as never) },
        { text: t(lang, 'pricing.cancel'), style: 'cancel' },
      ])
      return
    }
    setLoadingPack(packId)
    try {
      const { url } = await createCheckout(packId)
      await Linking.openURL(url)
    } catch (e) {
      Alert.alert(t(lang, 'common.error'), e instanceof Error ? e.message : t(lang, 'pricing.checkoutFailed'))
    } finally {
      setLoadingPack(null)
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderBottomWidth: 1, borderBottomColor: c.border }}>
        <TouchableOpacity onPress={() => router.back()} style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chevron-back" size={20} color={c.t1} />
        </TouchableOpacity>
        <Text style={{ fontSize: 17, fontWeight: '700', color: c.t1 }}>{t(lang, 'pricing.title')}</Text>
        <View style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 }}>
          <Ionicons name="wallet-outline" size={14} color={c.accent} />
          <Text style={{ fontSize: 12, fontWeight: '700', color: c.t1 }}>{balance === null ? '...' : t(lang, 'pricing.balance', { balance: String(balance) })}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <Text style={{ fontSize: 13, color: c.t2, lineHeight: 18 }}>{t(lang, 'pricing.subtitle')}</Text>

        {CREDIT_PACKS.map((pack) => {
          const perCard = Math.round(pack.priceCents / pack.credits)
          const isPopular = pack.id === 'pack_300'
          return (
            <View
              key={pack.id}
              style={{
                backgroundColor: isPopular ? c.accent + '0F' : c.surface,
                borderWidth: 1,
                borderColor: isPopular ? c.accent + '40' : c.border,
                borderRadius: 16,
                padding: 16,
              }}
            >
              {isPopular && (
                <View style={{ alignSelf: 'flex-start', backgroundColor: c.accent, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, marginBottom: 8 }}>
                  <Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>{t(lang, 'pricing.popular')}</Text>
                </View>
              )}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <Ionicons name="sparkles" size={18} color={c.accent} />
                <Text style={{ fontSize: 15, fontWeight: '700', color: c.t1 }}>{pack.label}</Text>
              </View>
              <Text style={{ fontSize: 22, fontWeight: '800', color: c.t1 }}>
                {(pack.priceCents / 1000).toFixed(0)}k <Text style={{ fontSize: 12, fontWeight: '400', color: c.t3 }}>VND</Text>
              </Text>
              <Text style={{ fontSize: 11, color: c.t3, marginTop: 2 }}>{t(lang, 'pricing.perCard', { price: String(perCard) })} • {t(lang, 'pricing.noExpiry')}</Text>
              <TouchableOpacity
                onPress={() => handleBuy(pack.id)}
                disabled={!!loadingPack}
                style={{
                  marginTop: 12,
                  backgroundColor: c.accent,
                  paddingVertical: 12,
                  borderRadius: 12,
                  alignItems: 'center',
                  opacity: loadingPack ? 0.6 : 1,
                }}
              >
                {loadingPack === pack.id ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{isPopular ? t(lang, 'pricing.buyNow') : t(lang, 'pricing.choose')}</Text>
                )}
              </TouchableOpacity>
            </View>
          )
        })}

        <View style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 12, padding: 12 }}>
          <Text style={{ fontSize: 11, color: c.t3, lineHeight: 16 }}>
            • {t(lang, 'pricing.unlimitedUse')}{'\n'}• {t(lang, 'pricing.stripeNote')}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}
