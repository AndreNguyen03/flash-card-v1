import { useEffect, useState } from 'react'
import { View, Text, TouchableOpacity, ActivityIndicator, ScrollView } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import * as FileSystem from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import * as DocumentPicker from 'expo-document-picker'
import { authApi } from '../../src/features/auth/authApi'
import { backupApi } from '../../src/api/backup'
import { getBalance } from '../../src/api/billing'
import { useAppStore } from '../../src/store'
import { useColors } from '../../src/lib/colors'
import { t } from '@flashlearn/shared-utils'
import { useToast } from '../../src/hooks/useToast'
import { Toast } from '../../src/components/Toast'
import type { BackupData } from '../../src/api/backup'
import type { User } from '@flashlearn/shared-types'

export default function Settings() {
  const router = useRouter()
  const user   = useAppStore((s: { user: User | null }) => s.user)
  const c      = useColors()
  const theme  = useAppStore((s) => s.theme)
  const lang = useAppStore((s: any) => s.language) as 'vi'|'en'

  const [signOutLoading, setSignOutLoading] = useState(false)
  const [exporting, setExporting]           = useState(false)
  const [importing, setImporting]           = useState(false)
  const [balance, setBalance] = useState<number | null>(null)
  const { toast: toastMsg, show: showToast } = useToast()

  useEffect(() => {
    if (user?.id) getBalance().then(setBalance).catch(() => setBalance(0))
  }, [user?.id])

  async function handleSignOut() {
    setSignOutLoading(true)
    try {
      await authApi.signOut()
      await authApi.signInAnonymously()
    }
    finally { setSignOutLoading(false) }
  }

  async function handleExport() {
    if (!user) return
    setExporting(true)
    try {
      const data = await backupApi.exportData(user.id)
      const name = `flashlearn-backup-${new Date().toISOString().slice(0, 10)}.json`
      const uri  = ((FileSystem as any).documentDirectory ?? '') + name
      await FileSystem.writeAsStringAsync(uri, JSON.stringify(data, null, 2), { encoding: (FileSystem as any).EncodingType?.UTF8 ?? 'utf8' })
      await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Save Backup' })
      showToast(t(lang, 'settings.exported', { topics: data.topics.length, cards: data.flashcards.length }))
    } catch (err) { showToast(err instanceof Error ? err.message : t(lang, 'settings.exportFailed'), 'error') }
    finally { setExporting(false) }
  }

  async function handleImport() {
    if (!user) return
    setImporting(true)
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true })
      if (res.canceled) return
      const text = await FileSystem.readAsStringAsync(res.assets[0].uri, { encoding: (FileSystem as any).EncodingType?.UTF8 ?? 'utf8' })
      const data: BackupData = JSON.parse(text)
      await backupApi.importData(user.id, data)
      showToast(t(lang, 'settings.restored', { topics: data.topics.length, cards: data.flashcards.length }))
    } catch (err) {
      if (err instanceof Error && err.message.includes('cancel')) return
      showToast(err instanceof Error ? err.message : t(lang, 'settings.importFailed'), 'error')
    } finally { setImporting(false) }
  }

  const busy = signOutLoading || exporting || importing

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 24 + 16 }}>
        <Text style={{ fontSize: 22, fontWeight: '700', color: c.t1, letterSpacing: -0.5, marginBottom: 24 }}>{t(lang, 'settings.title')}</Text>

      <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 20, marginBottom: 12 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.t1, marginBottom: 4 }}>{t(lang, 'settings.appearance')}</Text>
        <Text style={{ fontSize: 12, color: c.t2, lineHeight: 18, marginBottom: 12 }}>{t(lang, 'settings.appearanceDesc')}</Text>
        <View style={{ flexDirection:'row', gap:8 }}>
          {(['dark','light','system'] as const).map((t_) => {
            const active = theme === t_
            const label = t_==='dark' ? `🌙 ${t(lang, 'app.themeDark')}` : t_==='light' ? `☀️ ${t(lang, 'app.themeLight')}` : `📱 ${t(lang, 'app.themeSystem')}`
            return (
              <TouchableOpacity
                key={t_}
                onPress={() => useAppStore.getState().setTheme(t_)}
                style={{
                  flex:1, paddingVertical:10, borderRadius:10, alignItems:'center',
                  backgroundColor: active ? c.accent : c.elevated,
                  borderWidth:1, borderColor: active ? c.accent : c.border,
                }}
              >
                <Text style={{ fontSize:12, fontWeight:'600', color: active ? '#fff' : c.t1, textTransform:'capitalize' }}>{label}{active?' · ✓':''}</Text>
              </TouchableOpacity>
            )
          })}
        </View>
      </View>

      <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 20, marginBottom: 12 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.t1, marginBottom: 4 }}>{t(lang, 'settings.language')}</Text>
        <Text style={{ fontSize: 12, color: c.t2, lineHeight: 18, marginBottom: 12 }}>{t(lang, 'settings.languageDesc')}</Text>
        <View style={{ flexDirection:'row', gap:8 }}>
          {(['vi','en'] as const).map((l) => {
            const active = lang === l
            return (
              <TouchableOpacity
                key={l}
                onPress={() => useAppStore.getState().setLanguage(l)}
                style={{
                  flex:1, paddingVertical:10, borderRadius:10, alignItems:'center',
                  backgroundColor: active ? c.accent : c.elevated,
                  borderWidth:1, borderColor: active ? c.accent : c.border,
                }}
              >
                <Text style={{ fontSize:12, fontWeight:'600', color: active ? '#fff' : c.t1 }}>{l==='vi'?'Tiếng Việt':'English'}{active?' · ✓':''}</Text>
              </TouchableOpacity>
            )
          })}
        </View>
      </View>

      <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 20, marginBottom: 12 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.t1, marginBottom: 4 }}>{t(lang, 'settings.backup')}</Text>
        <Text style={{ fontSize: 12, color: c.t2, lineHeight: 18, marginBottom: 16 }}>
          {t(lang, 'settings.exportDesc')}
        </Text>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity
            onPress={handleExport}
            disabled={busy}
            style={{ flex: 1, backgroundColor: c.accent, paddingVertical: 12, borderRadius: 10, alignItems: 'center', opacity: busy ? 0.5 : 1 }}
          >
            {exporting ? <ActivityIndicator color="#fff" size="small" /> : <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>{t(lang, 'settings.export')}</Text>}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleImport}
            disabled={busy}
            style={{ flex: 1, backgroundColor: c.elevated, paddingVertical: 12, borderRadius: 10, alignItems: 'center', borderWidth: 1, borderColor: c.border, opacity: busy ? 0.5 : 1 }}
          >
            {importing ? <ActivityIndicator color={c.t2} size="small" /> : <Text style={{ color: c.t1, fontWeight: '600', fontSize: 13 }}>{t(lang, 'settings.import')}</Text>}
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 20, marginBottom: 12 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.t1, marginBottom: 4 }}>{t(lang, 'settings.syncMobile')}</Text>
        <Text style={{ fontSize: 12, color: c.t2, lineHeight: 18, marginBottom: 16 }}>
          {t(lang, 'settings.syncMobileDesc')}
        </Text>
        <TouchableOpacity
          onPress={() => router.push('/qr-scan' as never)}
          disabled={busy}
          style={{ backgroundColor: c.accent, paddingVertical: 12, borderRadius: 10, alignItems: 'center', opacity: busy ? 0.5 : 1 }}
        >
          <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>{t(lang, 'settings.syncMobile')}</Text>
        </TouchableOpacity>
      </View>

      <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 20, marginBottom: 12 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.t1, marginBottom: 4 }}>{t(lang, 'settings.credits')}</Text>
        <Text style={{ fontSize: 12, color: c.t2, lineHeight: 18, marginBottom: 12 }}>
          {balance === null ? t(lang, 'common.loading') : t(lang, 'settings.creditsDesc', { balance: String(balance) })}
        </Text>
        <TouchableOpacity onPress={() => router.push('/pricing' as never)} style={{ backgroundColor: c.accent, paddingVertical: 12, borderRadius: 10, alignItems: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>{t(lang, 'settings.buyMore')}</Text>
        </TouchableOpacity>
      </View>

      <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 20 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.t1, marginBottom: 12 }}>{t(lang, 'settings.account')}</Text>
        {user?.isAnonymous ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <Text style={{ fontSize: 14, color: c.t1, fontWeight: '500' }}>{t(lang, 'settings.guest')}</Text>
              <View style={{ backgroundColor: c.elevated, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: c.t3 }}>LOCAL</Text>
              </View>
            </View>
            <Text style={{ fontSize: 12, color: c.t2, lineHeight: 18, marginBottom: 16 }}>
              {t(lang, 'settings.guestDesc')}
            </Text>
            <TouchableOpacity
              onPress={() => router.push('/login' as never)}
              disabled={busy}
              style={{ backgroundColor: c.accent, paddingVertical: 12, borderRadius: 10, alignItems: 'center', opacity: busy ? 0.5 : 1 }}
            >
              <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>{t(lang, 'settings.createAccount')}</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={{ fontSize: 13, color: c.t2, marginBottom: 16 }}>{user?.email}</Text>
            <TouchableOpacity
              onPress={handleSignOut}
              disabled={busy}
              style={{ backgroundColor: 'rgba(239,68,68,0.10)', paddingVertical: 12, borderRadius: 10, alignItems: 'center', opacity: busy ? 0.5 : 1 }}
            >
              {signOutLoading ? <ActivityIndicator color={c.error} size="small" /> : <Text style={{ color: c.error, fontWeight: '600', fontSize: 13 }}>{t(lang, 'settings.signOut')}</Text>}
            </TouchableOpacity>
          </>
        )}
      </View>
      </ScrollView>
      {toastMsg && <Toast text={toastMsg.text} type={toastMsg.type} />}
    </SafeAreaView>
  )
}
