// Supabase Edge Function — Stripe webhook (idempotent credit grant)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Stripe from 'https://esm.sh/stripe@22.4.0?target=deno'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, stripe-signature',
}

const CREDITS_MAP: Record<string, number> = {
  pack_100: 100,
  pack_300: 300,
  pack_700: 700,
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY')!
  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET')!
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  if (!stripeSecret || !webhookSecret) {
    return new Response(JSON.stringify({ error: 'Missing STRIPE_SECRET_KEY or STRIPE_WEBHOOK_SECRET' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const stripe = new Stripe(stripeSecret, { apiVersion: '2026-08-26.dahlia' } as any)
  const supabaseService = createClient(supabaseUrl, supabaseServiceKey)

  const signature = req.headers.get('stripe-signature')
  if (!signature) {
    return new Response(JSON.stringify({ error: 'Missing stripe-signature' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const body = await req.text()
  let event: Stripe.Event
  try {
    event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret)
  } catch (err) {
    return new Response(JSON.stringify({ error: `Webhook signature verification failed: ${(err as Error).message}` }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    // Handle checkout.session.completed (and async_payment_succeeded for delayed methods)
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object as Stripe.Checkout.Session
      // Only fulfill if payment_status != unpaid (covers async)
      if (session.payment_status === 'unpaid') {
        return new Response(JSON.stringify({ received: true, status: 'unpaid' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      const userId = (session.metadata?.userId ?? session.client_reference_id) as string | undefined
      const packId = session.metadata?.packId as string | undefined
      const credits = packId ? CREDITS_MAP[packId] : Number(session.metadata?.credits ?? 0)
      const paymentIntentId = (session.payment_intent as string) ?? session.id

      if (!userId || !credits) {
        console.error('Missing userId or credits in session metadata', session.id, session.metadata)
        return new Response(JSON.stringify({ error: 'Missing userId or credits' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      // Idempotent grant — ON CONFLICT stripe_payment_intent_id DO NOTHING
      const { error } = await supabaseService.rpc('grant_credits', {
        p_user_id: userId,
        p_credits: credits,
        p_reason: 'purchase',
        p_stripe_pid: paymentIntentId,
        p_ref_id: session.id,
      })

      if (error) {
        console.error('grant_credits failed', error)
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      console.log(`Granted ${credits} credits to ${userId} for session ${session.id}`)
    }

    if (event.type === 'checkout.session.async_payment_failed') {
      console.log('Async payment failed', (event.data.object as any).id)
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error'
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
