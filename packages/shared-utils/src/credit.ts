import type { SupabaseClient } from '@supabase/supabase-js'
import { CREDIT_PACKS, FREE_CREDIT_GRANT } from '@flashlearn/shared-types'
import type { CreditPack } from '@flashlearn/shared-types'

export { CREDIT_PACKS, FREE_CREDIT_GRANT }

// 1 credit = 1 card
export const CREDIT_PER_CARD = 1

export class InsufficientCreditError extends Error {
  constructor(
    public readonly balance: number,
    public readonly cost: number,
  ) {
    super(`INSUFFICIENT_CREDIT: balance ${balance} < cost ${cost}`)
    this.name = 'InsufficientCreditError'
  }
}

// Pure helpers — no IO, fully unit-testable

export function estimateCostFromChunks(chunks: string[]): number {
  // Conservative: 5 cards per chunk max (chunker caps at 6 chunks)
  return chunks.length * 5 * CREDIT_PER_CARD
}

export function estimateCostFromCardCount(cardCount: number): number {
  return cardCount * CREDIT_PER_CARD
}

export function canDeduct(balance: number, cost: number): boolean {
  return Number.isInteger(balance) && Number.isInteger(cost) && cost > 0 && balance >= cost
}

export function applyDeduct(balance: number, cost: number): number {
  if (!Number.isInteger(cost) || cost <= 0) throw new Error('cost must be > 0')
  if (!canDeduct(balance, cost)) throw new InsufficientCreditError(balance, cost)
  return balance - cost
}

export function applyGrant(balance: number, credits: number): number {
  if (!Number.isInteger(credits) || credits <= 0) throw new Error('credits must be > 0')
  return balance + credits
}

export function getPackById(packId: string): CreditPack | undefined {
  return CREDIT_PACKS.find((p) => p.id === packId)
}

// Supabase-backed service — thin wrapper over RPCs, injectable for testability
export interface CreditServiceDeps {
  supabase: SupabaseClient
}

export class CreditService {
  constructor(private deps: CreditServiceDeps) {}

  async getBalance(userId: string): Promise<number> {
    const { data, error } = await this.deps.supabase
      .from('credit_balance')
      .select('balance')
      .eq('user_id', userId)
      .single()
    if (error) throw error
    return data.balance as number
  }

  /**
   * Atomic deduct via RPC `deduct_credits`. Throws InsufficientCreditError on 402-like case.
   * @param refId - idempotency key for ledger (e.g. generation id)
   */
  async deduct(userId: string, cost: number, refId: string): Promise<number> {
    const { data, error } = await this.deps.supabase.rpc('deduct_credits', {
      p_user_id: userId,
      p_cost: cost,
      p_ref_id: refId,
    })
    if (error) {
      if (error.message.includes('INSUFFICIENT_CREDIT')) {
        // Fetch current balance for error details
        const balance = await this.getBalance(userId).catch(() => 0)
        throw new InsufficientCreditError(balance, cost)
      }
      throw error
    }
    // RPC returns table(new_balance)
    const row = Array.isArray(data) ? data[0] : data
    return (row?.new_balance ?? row?.newBalance ?? 0) as number
  }

  /**
   * Idempotent grant via RPC `grant_credits`. Safe to retry on webhook.
   */
  async grant(
    userId: string,
    credits: number,
    reason: string,
    stripePaymentIntentId: string | null,
    refId: string | null,
  ): Promise<number> {
    const { data, error } = await this.deps.supabase.rpc('grant_credits', {
      p_user_id: userId,
      p_credits: credits,
      p_reason: reason,
      p_stripe_pid: stripePaymentIntentId,
      p_ref_id: refId,
    })
    if (error) throw error
    const row = Array.isArray(data) ? data[0] : data
    return (row?.new_balance ?? row?.newBalance ?? 0) as number
  }
}
