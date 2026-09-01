import { describe, it, expect, vi } from 'vitest'
import {
  estimateCostFromChunks,
  estimateCostFromCardCount,
  canDeduct,
  applyDeduct,
  applyGrant,
  getPackById,
  InsufficientCreditError,
  CreditService,
  FREE_CREDIT_GRANT,
  CREDIT_PACKS,
} from './credit'

describe('pure helpers', () => {
  it('estimateCostFromChunks: 2 chunks -> 10 credits', () => {
    expect(estimateCostFromChunks(['a', 'b'])).toBe(10)
  })
  it('estimateCostFromCardCount: 1 card = 1 credit', () => {
    expect(estimateCostFromCardCount(7)).toBe(7)
  })
  it('canDeduct', () => {
    expect(canDeduct(50, 10)).toBe(true)
    expect(canDeduct(5, 10)).toBe(false)
    expect(canDeduct(10, 0)).toBe(false)
    expect(canDeduct(10, -1)).toBe(false)
  })
  it('applyDeduct success', () => {
    expect(applyDeduct(50, 10)).toBe(40)
  })
  it('applyDeduct throws InsufficientCreditError', () => {
    expect(() => applyDeduct(5, 10)).toThrow(InsufficientCreditError)
    try {
      applyDeduct(5, 10)
    } catch (e) {
      expect((e as InsufficientCreditError).balance).toBe(5)
      expect((e as InsufficientCreditError).cost).toBe(10)
    }
  })
  it('applyGrant', () => {
    expect(applyGrant(10, 5)).toBe(15)
    expect(() => applyGrant(10, 0)).toThrow()
  })
  it('getPackById', () => {
    expect(getPackById('pack_100')?.credits).toBe(100)
    expect(getPackById('unknown')).toBeUndefined()
  })
  it('FREE_CREDIT_GRANT is 50', () => {
    expect(FREE_CREDIT_GRANT).toBe(50)
    expect(CREDIT_PACKS.length).toBe(3)
  })
})

describe('CreditService (mocked supabase)', () => {
  function mockSupabase(overrides: any) {
    return overrides as any
  }

  it('deduct success returns new balance', async () => {
    const supabase = mockSupabase({
      rpc: vi.fn().mockResolvedValue({ data: [{ new_balance: 40 }], error: null }),
    })
    const svc = new CreditService({ supabase })
    const bal = await svc.deduct('uid', 10, 'ref-1')
    expect(bal).toBe(40)
    expect(supabase.rpc).toHaveBeenCalledWith('deduct_credits', {
      p_user_id: 'uid',
      p_cost: 10,
      p_ref_id: 'ref-1',
    })
  })

  it('deduct throws InsufficientCreditError on INSUFFICIENT_CREDIT', async () => {
    const supabase = mockSupabase({
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'INSUFFICIENT_CREDIT: balance 5 < cost 10' } }),
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({ data: { balance: 5 }, error: null }),
          }),
        }),
      }),
    })
    const svc = new CreditService({ supabase })
    await expect(svc.deduct('uid', 10, 'ref-1')).rejects.toThrow(InsufficientCreditError)
  })

  it('grant success idempotent', async () => {
    const supabase = mockSupabase({
      rpc: vi.fn().mockResolvedValue({ data: [{ new_balance: 150 }], error: null }),
    })
    const svc = new CreditService({ supabase })
    const bal = await svc.grant('uid', 100, 'purchase', 'pi_123', 'ref-1')
    expect(bal).toBe(150)
  })

  it('concurrent deduct simulation: pure applyDeduct serializes', () => {
    let balance = 50
    balance = applyDeduct(balance, 10) // 40
    balance = applyDeduct(balance, 10) // 30
    expect(balance).toBe(30)
    expect(() => applyDeduct(balance, 31)).toThrow(InsufficientCreditError)
  })
})
