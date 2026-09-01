import { supabase } from '../../lib/supabase'

export async function getBalance(): Promise<number> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  const { data, error } = await (supabase as any)
    .from('credit_balance')
    .select('balance')
    .eq('user_id', user.id)
    .single()
  if (error) throw error
  return (data as any).balance as number
}

export async function createCheckout(packId: string): Promise<{ url: string; sessionId: string }> {
  const { data, error } = await supabase.functions.invoke('create-checkout', {
    body: { packId },
  })
  if (error) throw error
  if (!data?.url) throw new Error(data?.error ?? 'Failed to create checkout')
  return data as { url: string; sessionId: string }
}

export async function getLedger(limit = 20) {
  const { data, error } = await (supabase as any)
    .from('credit_ledger')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data
}
