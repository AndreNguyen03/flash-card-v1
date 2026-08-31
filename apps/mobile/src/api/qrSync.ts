import { supabase } from '../lib/supabase'
import type { QRSyncSession, QRSyncStatus } from '@flashlearn/shared-types'

export type { QRSyncSession, QRSyncStatus }

function mapRow(row: Record<string, unknown>): QRSyncSession {
  return {
    id:        row.id as string,
    userId:    row.user_id as string,
    pin:       row.pin as string,
    status:    row.status as QRSyncStatus,
    errorCode: (row.error_code as string) ?? null,
    expiresAt: row.expires_at as string,
    createdAt: row.created_at as string,
  }
}

export const qrSyncMobileApi = {
  /** Fetch the session row by ID immediately after QR decode. Returns null if not found. */
  async fetchSession(sessionId: string): Promise<QRSyncSession | null> {
    const { data, error } = await supabase
      .from('qr_sync_sessions')
      .select('*')
      .eq('id', sessionId)
      .single()

    if (error || !data) return null
    return mapRow(data as Record<string, unknown>)
  },

  /** Mobile notifies desktop that QR was scanned. */
  async markScanned(sessionId: string): Promise<void> {
    const { error } = await supabase
      .from('qr_sync_sessions')
      .update({ status: 'scanned' })
      .eq('id', sessionId)
    if (error) throw error
  },

  /**
   * Submit PIN. Returns true if accepted, false if wrong.
   * Wrong PIN transitions status to 'error' with error_code='WRONG_PIN'.
   */
  async submitPin(sessionId: string, entered: string, correct: string): Promise<boolean> {
    if (entered !== correct) {
      await supabase
        .from('qr_sync_sessions')
        .update({ status: 'error', error_code: 'WRONG_PIN' })
        .eq('id', sessionId)
      return false
    }
    const { error } = await supabase
      .from('qr_sync_sessions')
      .update({ status: 'pin_verified' })
      .eq('id', sessionId)
    if (error) throw error
    return true
  },

  /**
   * Subscribe to realtime updates on this session.
   * Channel: qr-sync-mobile:{sessionId}
   * Returns unsubscribe function.
   */
  subscribeToSession(
    sessionId: string,
    onUpdate: (session: QRSyncSession) => void,
  ): () => void {
    const channel = supabase
      .channel(`qr-sync-mobile:${sessionId}`)
      .on(
        'postgres_changes',
        {
          event:  'UPDATE',
          schema: 'public',
          table:  'qr_sync_sessions',
          filter: `id=eq.${sessionId}`,
        },
        (payload) => onUpdate(mapRow(payload.new as Record<string, unknown>)),
      )
      .subscribe((status, err) => {
        if (err) console.error('[QRSync mobile] realtime error', status, err)
      })

    return () => { supabase.removeChannel(channel) }
  },
}
