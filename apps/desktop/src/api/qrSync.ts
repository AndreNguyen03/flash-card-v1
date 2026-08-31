import { supabase } from '../lib/supabase'
import type { QRSyncSession, QRSyncStatus } from '@flashlearn/shared-types'

export type { QRSyncSession, QRSyncStatus }

// ── Helpers ───────────────────────────────────────────────────

function generatePin(): string {
  return String(Math.floor(100000 + Math.random() * 900000))
}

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

// ── QR payload encoder (kept here so it's co-located with session creation) ──

export function encodeQRPayload(session: QRSyncSession): string {
  return JSON.stringify({
    sid: session.id,
    uid: session.userId,
    exp: Math.floor(new Date(session.expiresAt).getTime() / 1000),
    v: 1,
  })
}

// ── API ───────────────────────────────────────────────────────

export const qrSyncApi = {
  /**
   * Create a new 60-second session with a random 6-digit PIN.
   * Called on page mount and on each auto-refresh (every 60s if still pending).
   */
  async createSession(userId: string): Promise<QRSyncSession> {
    const pin       = generatePin()
    const expiresAt = new Date(Date.now() + 60_000).toISOString()

    const { data, error } = await supabase
      .from('qr_sync_sessions')
      .insert({ user_id: userId, pin, expires_at: expiresAt, status: 'pending' })
      .select()
      .single()

    if (error) throw error
    return mapRow(data as Record<string, unknown>)
  },

  /** Delete session on page unmount or manual close. */
  async deleteSession(sessionId: string): Promise<void> {
    await supabase.from('qr_sync_sessions').delete().eq('id', sessionId)
  },

  /**
   * Subscribe to postgres_changes UPDATE on this specific session row.
   * Channel: qr-sync-desktop:{sessionId}
   * Returns an unsubscribe function.
   */
  subscribeToSession(
    sessionId: string,
    onUpdate: (session: QRSyncSession) => void,
  ): () => void {
    const channel = supabase
      .channel(`qr-sync-desktop:${sessionId}`)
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
        if (err) console.error('[QRSync desktop] realtime error', status, err)
      })

    return () => { supabase.removeChannel(channel) }
  },

  async markSyncing(sessionId: string): Promise<void> {
    const { error } = await supabase
      .from('qr_sync_sessions')
      .update({ status: 'syncing' })
      .eq('id', sessionId)
    if (error) throw error
  },

  async markComplete(sessionId: string): Promise<void> {
    const { error } = await supabase
      .from('qr_sync_sessions')
      .update({ status: 'complete' })
      .eq('id', sessionId)
    if (error) throw error
  },

  async markError(sessionId: string, errorCode: string): Promise<void> {
    await supabase
      .from('qr_sync_sessions')
      .update({ status: 'error', error_code: errorCode })
      .eq('id', sessionId)
  },
}
