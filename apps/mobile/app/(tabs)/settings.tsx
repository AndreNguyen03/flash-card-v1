import { useState } from 'react'
import { View, Text, TouchableOpacity, ActivityIndicator, ScrollView } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import * as FileSystem from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import * as DocumentPicker from 'expo-document-picker'
import { authApi } from '../../src/features/auth/authApi'
import { backupApi } from '../../src/api/backup'
import { useAppStore } from '../../src/store'
import { useColors } from '../../src/lib/colors'
import { useToast } from '../../src/hooks/useToast'
import { Toast } from '../../src/components/Toast'
import type { BackupData } from '../../src/api/backup'
import type { User } from '@flashlearn/shared-types'

export default function Settings() {
  const router = useRouter()
  const user   = useAppStore((s: { user: User | null }) => s.user)
  const c      = useColors()
  const theme  = useAppStore((s) => s.theme)

  const [signOutLoading, setSignOutLoading] = useState(false)
  const [exporting, setExporting]           = useState(false)
  const [importing, setImporting]           = useState(false)
  const { toast: toastMsg, show: showToast } = useToast()

  async function handleSignOut() {
    setSignOutLoading(true)
    try { await authApi.signOut(); router.replace('/login') }
    finally { setSignOutLoading(false) }
  }

  async function handleExport() {
    if (!user) return
    setExporting(true)
    try {
      const data = await backupApi.exportData(user.id)
      const name = `flashlearn-backup-${new Date().toISOString().slice(0, 10)}.json`
      const uri  = (FileSystem.documentDirectory ?? '') + name
      await FileSystem.writeAsStringAsync(uri, JSON.stringify(data, null, 2), { encoding: FileSystem.EncodingType.UTF8 })
      await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Save Backup' })
      showToast(`Exported ${data.topics.length} topics · ${data.flashcards.length} cards`)
    } catch (err) { showToast(err instanceof Error ? err.message : 'Export failed', 'error') }
    finally { setExporting(false) }
  }

  async function handleImport() {
    if (!user) return
    setImporting(true)
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true })
      if (res.canceled) return
      const text = await FileSystem.readAsStringAsync(res.assets[0].uri, { encoding: FileSystem.EncodingType.UTF8 })
      const data: BackupData = JSON.parse(text)
      await backupApi.importData(user.id, data)
      showToast(`Restored ${data.topics.length} topics · ${data.flashcards.length} cards`)
    } catch (err) {
      if (err instanceof Error && err.message.includes('cancel')) return
      showToast(err instanceof Error ? err.message : 'Import failed', 'error')
    } finally { setImporting(false) }
  }

  const busy = signOutLoading || exporting || importing

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 24 + 16 }}>
        <Text style={{ fontSize: 22, fontWeight: '700', color: c.t1, letterSpacing: -0.5, marginBottom: 24 }}>Settings</Text>

      <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 20, marginBottom: 12 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.t1, marginBottom: 4 }}>Appearance</Text>
        <Text style={{ fontSize: 12, color: c.t2, lineHeight: 18, marginBottom: 12 }}>Choose your preferred color scheme.</Text>
        <View style={{ flexDirection:'row', gap:8 }}>
          {(['dark','light','system'] as const).map((t) => {
            const active = theme === t
            const label = t==='dark' ? '🌙 Dark' : t==='light' ? '☀️ Light' : '📱 System'
            return (
              <TouchableOpacity
                key={t}
                onPress={() => useAppStore.getState().setTheme(t)}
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

      {/* Backup */}
      <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 20, marginBottom: 12 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.t1, marginBottom: 4 }}>Backup & Restore</Text>
        <Text style={{ fontSize: 12, color: c.t2, lineHeight: 18, marginBottom: 16 }}>
          Export all topics, flashcards, and review history as JSON.
        </Text>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity
            onPress={handleExport}
            disabled={busy}
            style={{ flex: 1, backgroundColor: c.accent, paddingVertical: 12, borderRadius: 10, alignItems: 'center', opacity: busy ? 0.5 : 1 }}
          >
            {exporting ? <ActivityIndicator color="#fff" size="small" /> : <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>Export</Text>}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleImport}
            disabled={busy}
            style={{ flex: 1, backgroundColor: c.elevated, paddingVertical: 12, borderRadius: 10, alignItems: 'center', borderWidth: 1, borderColor: c.border, opacity: busy ? 0.5 : 1 }}
          >
            {importing ? <ActivityIndicator color={c.t2} size="small" /> : <Text style={{ color: c.t1, fontWeight: '600', fontSize: 13 }}>Import</Text>}
          </TouchableOpacity>
        </View>
      </View>

      {/* Sync with Desktop */}
      <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 20, marginBottom: 12 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.t1, marginBottom: 4 }}>Sync with Desktop</Text>
        <Text style={{ fontSize: 12, color: c.t2, lineHeight: 18, marginBottom: 16 }}>
          Scan the QR code from FlashLearn Desktop to sync your flashcards instantly.
        </Text>
        <TouchableOpacity
          onPress={() => router.push('/qr-scan' as never)}
          disabled={busy}
          style={{ backgroundColor: c.accent, paddingVertical: 12, borderRadius: 10, alignItems: 'center', opacity: busy ? 0.5 : 1 }}
        >
          <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>Scan Desktop QR</Text>
        </TouchableOpacity>
      </View>

      {/* Account */}
      <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 20 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.t1, marginBottom: 16 }}>Account</Text>
        <TouchableOpacity
          onPress={handleSignOut}
          disabled={busy}
          style={{ backgroundColor: 'rgba(239,68,68,0.10)', paddingVertical: 12, borderRadius: 10, alignItems: 'center', opacity: busy ? 0.5 : 1 }}
        >
          {signOutLoading ? <ActivityIndicator color={c.error} size="small" /> : <Text style={{ color: c.error, fontWeight: '600', fontSize: 13 }}>Sign out</Text>}
        </TouchableOpacity>
      </View>
      </ScrollView>
      {toastMsg && <Toast text={toastMsg.text} type={toastMsg.type} />}
    </SafeAreaView>
  )
}
