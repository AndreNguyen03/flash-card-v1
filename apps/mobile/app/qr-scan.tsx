import { useCallback, useEffect, useRef, useState } from 'react'
import {
  View, Text, TouchableOpacity, Modal, TextInput,
  ActivityIndicator, StyleSheet,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useAppStore } from '@/store'
import { backupApi } from '@/api/backup'
import { qrSyncMobileApi, type QRSyncSession } from '@/api/qrSync'
import { useColors } from '@/lib/colors'
import { useToast } from '@/hooks/useToast'
import { Toast } from '@/components/Toast'
import { t } from '@flashlearn/shared-utils'
import type { QRPayload, User } from '@flashlearn/shared-types'

type Phase = 'camera' | 'fetching' | 'pin_entry' | 'syncing' | 'complete' | 'error'

export default function QRScanScreen() {
  const lang = useAppStore((s:any)=>s.language) as 'vi'|'en'
  const user    = useAppStore((s: { user: User | null }) => s.user)
  const c       = useColors()
  const insets  = useSafeAreaInsets()
  const { toast: toastMsg } = useToast()

  const [permission, requestPermission] = useCameraPermissions()
  const [phase,        setPhase]       = useState<Phase>('camera')
  const [session,      setSession]     = useState<QRSyncSession | null>(null)
  const [pinInput,     setPinInput]    = useState('')
  const [pinError,     setPinError]    = useState<string | null>(null)
  const [pinLoading,   setPinLoading]  = useState(false)
  const [syncProgress, setSyncProgress] = useState(0)
  const [errorMsg,     setErrorMsg]    = useState<string | null>(null)

  const scannedRef = useRef(false)
  const unsubRef   = useRef<(() => void) | null>(null)
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!permission?.granted) requestPermission()
    return () => {
      if (unsubRef.current) unsubRef.current()
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
    }
  }, [])

  // ── Realtime update handler ───────────────────────────────
  const handleSessionUpdate = useCallback(async (updated: QRSyncSession) => {
    setSession(updated)

    if (updated.status === 'syncing') {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
      setPhase('syncing')
      setSyncProgress(20)
      try {
        if (!user) throw new Error('Not authenticated')
        const data = await backupApi.exportData(user.id)
        setSyncProgress(65)
        await backupApi.importData(user.id, data)
        setSyncProgress(100)
        // Wait for desktop's 'complete' to advance phase
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : t(lang, 'qrsync.unknownError'))
        setPhase('error')
      }
    }

    if (updated.status === 'complete') {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
      setPhase('complete')
    }

    if (updated.status === 'error') {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
      setErrorMsg(
        updated.errorCode === 'WRONG_PIN'
          ? t(lang, 'qrsync.incorrectPin')
          : updated.errorCode ?? t(lang, 'qrsync.syncFailedFallback'),
      )
      setPhase('error')
    }
  }, [user, lang])

  // ── QR scan handler ───────────────────────────────────────
  const handleBarCodeScanned = useCallback(async ({ data }: { data: string }) => {
    if (scannedRef.current || phase !== 'camera') return
    scannedRef.current = true
    setPhase('fetching')

    try {
      let payload: QRPayload
      try {
        payload = JSON.parse(data) as QRPayload
        if (payload.v !== 1 || !payload.sid || !payload.uid || !payload.exp) throw new Error()
      } catch {
        throw new Error(t(lang, 'qrsync.invalidQr'))
      }

      if (Date.now() / 1000 > payload.exp) {
        throw new Error(t(lang, 'qrsync.qrExpired'))
      }

      if (!user || payload.uid !== user.id) {
        throw new Error(t(lang, 'qrsync.qrWrongAccount'))
      }

      const fetchedSession = await qrSyncMobileApi.fetchSession(payload.sid)
      if (!fetchedSession) {
        throw new Error(t(lang, 'qrsync.sessionNotFound'))
      }
      if (Date.now() > new Date(fetchedSession.expiresAt).getTime()) {
        throw new Error(t(lang, 'qrsync.sessionExpired'))
      }
      if (fetchedSession.status !== 'pending') {
        throw new Error(t(lang, 'qrsync.qrUsed'))
      }

      await qrSyncMobileApi.markScanned(fetchedSession.id)
      setSession(fetchedSession)
      setPhase('pin_entry')

      unsubRef.current = qrSyncMobileApi.subscribeToSession(fetchedSession.id, handleSessionUpdate)

      // Fallback: if 'complete' is never received after 45s in syncing, show soft error
      syncTimerRef.current = setTimeout(() => {
        setPhase((prev) => {
          if (prev === 'syncing') {
            setErrorMsg(t(lang, 'qrsync.unknownError'))
            return 'error'
          }
          return prev
        })
      }, 45_000)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t(lang, 'qrsync.unknownError'))
      setPhase('error')
    }
  }, [phase, user, handleSessionUpdate, lang])

  // ── PIN submission ────────────────────────────────────────
  const handlePinSubmit = useCallback(async () => {
    if (!session || pinInput.length !== 6 || pinLoading) return
    setPinLoading(true)
    setPinError(null)
    try {
      const accepted = await qrSyncMobileApi.submitPin(session.id, pinInput, session.pin)
      if (!accepted) {
        setPinError(t(lang, 'qrsync.incorrectPin'))
        setPinInput('')
        setPinLoading(false)
      }
      // Accepted: realtime update drives the next phase
    } catch (err) {
      setPinError(err instanceof Error ? err.message : t(lang, 'qrsync.unknownError'))
      setPinLoading(false)
    }
  }, [session, pinInput, pinLoading, lang])

  // ── Retry ─────────────────────────────────────────────────
  const handleRetry = useCallback(() => {
    if (unsubRef.current) { unsubRef.current(); unsubRef.current = null }
    if (syncTimerRef.current) { clearTimeout(syncTimerRef.current); syncTimerRef.current = null }
    scannedRef.current = false
    setPinInput(''); setPinError(null); setSession(null)
    setSyncProgress(0); setErrorMsg(null)
    setPhase('camera')
  }, [])

  // ── Sync Later — discard local state & go back ──────────────
  const handleSyncLater = useCallback(() => {
    if (unsubRef.current) { unsubRef.current(); unsubRef.current = null }
    if (syncTimerRef.current) { clearTimeout(syncTimerRef.current); syncTimerRef.current = null }
    // No need to delete the Supabase row — desktop owns the session and
    // will clean it up on unmount/timeout. We just unsubscribe and navigate back.
    router.back()
  }, [])

  // ── Permission not granted ────────────────────────────────
  if (!permission?.granted) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Ionicons name="camera-outline" size={48} color={c.t3} />
        <Text style={{ color: c.t1, fontSize: 17, fontWeight: '700', marginTop: 16, marginBottom: 8, textAlign: 'center' }}>
          {t(lang, 'qrsync.cameraRequired')}
        </Text>
        <Text style={{ color: c.t2, fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 24 }}>
          {t(lang, 'qrsync.cameraDesc')}
        </Text>
        <TouchableOpacity
          onPress={requestPermission}
          style={{ backgroundColor: c.accent, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 }}
        >
          <Text style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>{t(lang, 'qrsync.grantCamera')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={{ color: c.t3, fontSize: 13 }}>{t(lang, 'common.back')}</Text>
        </TouchableOpacity>
      </SafeAreaView>
    )
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {/* Camera — only active when scanning */}
      {phase === 'camera' && (
        <CameraView
          style={StyleSheet.absoluteFillObject}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={handleBarCodeScanned}
        />
      )}

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TouchableOpacity onPress={() => router.back()} style={{ padding: 8, marginRight: 8 }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="arrow-back" size={22} color="#fff" />
            </TouchableOpacity>
            <Text style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>{t(lang, 'qrsync.scanQr')}</Text>
          </View>
          <TouchableOpacity onPress={handleSyncLater} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)' }}>
            <Text style={{ color: '#fff', fontSize: 13, fontWeight: '600' }}>{t(lang, 'qrsync.syncLater')}</Text>
          </TouchableOpacity>
        </View>

        {/* Camera / scanning state */}
        {phase === 'camera' && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <View style={s.scanFrame} />
            <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 14, marginTop: 24, textAlign: 'center', paddingHorizontal: 40 }}>
              {t(lang, 'qrsync.pointCamera')}
            </Text>
            <TouchableOpacity onPress={handleSyncLater} style={{ marginTop: 24, paddingVertical: 10, paddingHorizontal: 24, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }}>
              <Text style={{ color: '#fff', fontSize: 13, fontWeight: '600' }}>{t(lang, 'qrsync.syncLater')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Fetching */}
        {phase === 'fetching' && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
            <ActivityIndicator size="large" color={c.accent} />
            <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>{t(lang, 'qrsync.connecting')}</Text>
            <TouchableOpacity onPress={handleSyncLater} style={{ marginTop: 8, paddingVertical: 8, paddingHorizontal: 20 }}>
              <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '500' }}>{t(lang, 'qrsync.syncLater')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Syncing */}
        {phase === 'syncing' && (
          <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 20 }}>
            <ActivityIndicator size="large" color={c.accent} />
            <Text style={{ color: c.t1, fontSize: 17, fontWeight: '700' }}>{t(lang, 'qrsync.syncing')}</Text>
            <View style={{ width: '100%', height: 6, backgroundColor: c.elevated, borderRadius: 3, overflow: 'hidden' }}>
              <View style={{ width: `${syncProgress}%` as `${number}%`, height: '100%', backgroundColor: c.accent, borderRadius: 3 }} />
            </View>
            <Text style={{ color: c.t3, fontSize: 13 }}>{syncProgress}%</Text>
          </View>
        )}

        {/* Complete */}
        {phase === 'complete' && (
          <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 20 }}>
            <Ionicons name="checkmark-circle" size={72} color="#34D399" />
            <Text style={{ color: c.t1, fontSize: 22, fontWeight: '800', textAlign: 'center' }}>{t(lang, 'qrsync.syncCompleteTitle')}</Text>
            <Text style={{ color: c.t2, fontSize: 14, textAlign: 'center', lineHeight: 20 }}>
              {t(lang, 'qrsync.syncCompleteDesc')}
            </Text>
            <TouchableOpacity
              onPress={() => router.replace('/(tabs)')}
              style={{ backgroundColor: c.accent, paddingHorizontal: 36, paddingVertical: 14, borderRadius: 14, marginTop: 8 }}
            >
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>{t(lang, 'qrsync.done')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Error */}
        {phase === 'error' && (
          <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 20 }}>
            <Ionicons name="alert-circle" size={72} color={c.error} />
            <Text style={{ color: c.t1, fontSize: 22, fontWeight: '800', textAlign: 'center' }}>{t(lang, 'qrsync.syncFailedTitle')}</Text>
            <Text style={{ color: c.t2, fontSize: 14, textAlign: 'center', lineHeight: 20 }}>
              {errorMsg ?? t(lang, 'qrsync.syncFailedFallback')}
            </Text>
            <TouchableOpacity
              onPress={handleRetry}
              style={{ backgroundColor: c.accent, paddingHorizontal: 36, paddingVertical: 14, borderRadius: 14 }}
            >
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>{t(lang, 'qrsync.scanAgain')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleSyncLater}>
              <Text style={{ color: c.t3, fontSize: 13 }}>{t(lang, 'qrsync.syncLater')}</Text>
            </TouchableOpacity>
          </View>
        )}
      </SafeAreaView>

      {/* PIN Entry Modal */}
      <Modal
        visible={phase === 'pin_entry'}
        transparent
        animationType="slide"
        onRequestClose={() => {}}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' }}>
          <View style={{
            backgroundColor: c.surface,
            borderTopLeftRadius: 24, borderTopRightRadius: 24,
            padding: 28, paddingBottom: 28 + insets.bottom,
          }}>
            <Text style={{ color: c.t1, fontSize: 18, fontWeight: '700', marginBottom: 6 }}>{t(lang, 'qrsync.enterPinTitle')}</Text>
            <Text style={{ color: c.t2, fontSize: 14, lineHeight: 20, marginBottom: 24 }}>
              {t(lang, 'qrsync.enterPinDesc')}
            </Text>

            <TextInput
              value={pinInput}
              onChangeText={(tx) => { setPinInput(tx.replace(/[^0-9]/g, '').slice(0, 6)); setPinError(null) }}
              placeholder="000000"
              placeholderTextColor={c.t3}
              keyboardType="number-pad"
              maxLength={6}
              style={{
                backgroundColor: c.elevated,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: pinError ? c.error : c.border,
                color: c.t1,
                fontSize: 30,
                fontWeight: '700',
                letterSpacing: 14,
                textAlign: 'center',
                paddingVertical: 16,
                marginBottom: pinError ? 8 : 20,
              }}
              autoFocus
            />

            {pinError && (
              <Text style={{ color: c.error, fontSize: 13, marginBottom: 16 }}>{pinError}</Text>
            )}

            <TouchableOpacity
              onPress={handlePinSubmit}
              disabled={pinInput.length !== 6 || pinLoading}
              style={{
                backgroundColor: pinInput.length === 6 ? c.accent : c.elevated,
                paddingVertical: 14, borderRadius: 12, alignItems: 'center',
                opacity: (pinInput.length !== 6 || pinLoading) ? 0.5 : 1,
              }}
            >
              {pinLoading
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>{t(lang, 'qrsync.verifyPin')}</Text>
              }
            </TouchableOpacity>

            <TouchableOpacity onPress={handleSyncLater} style={{ marginTop: 14, alignItems: 'center' }}>
              <Text style={{ color: c.t3, fontSize: 13 }}>{t(lang, 'qrsync.syncLater')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {toastMsg && <Toast text={toastMsg.text} type={toastMsg.type} />}
    </View>
  )
}

const s = StyleSheet.create({
  scanFrame: {
    width: 240,
    height: 240,
    borderRadius: 16,
    borderWidth: 2.5,
    borderColor: 'rgba(255,255,255,0.7)',
    backgroundColor: 'transparent',
  },
})
