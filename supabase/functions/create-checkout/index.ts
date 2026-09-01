// Supabase Edge Function — Create Stripe Checkout Session for credit packs
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Stripe from 'https://esm.sh/stripe@22.4.0?target=deno'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const PRICE_MAP: Record<string, string> = {
  pack_100: 'price_1UAWJPK1UseQv4PcHqw2DK50',
  pack_300: 'price_1UAWJUK1UseQv4PcRpuMKiMl',
  pack_700: 'price_1UAWJYK1UseQv4Pc2efRnNvG',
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

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY')!

    if (!stripeSecret) {
      return new Response(JSON.stringify({ error: 'STRIPE_SECRET_KEY not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseAnon = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const {
      data: { user },
    } = await supabaseAnon.auth.getUser()
    if (!user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { packId } = (await req.json()) as { packId: string }
    if (!packId || !PRICE_MAP[packId]) {
      return new Response(JSON.stringify({ error: 'Invalid packId', valid: Object.keys(PRICE_MAP) }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const stripe = new Stripe(stripeSecret, { apiVersion: '2026-08-26.dahlia' } as any)

    // Ensure customer exists (optional: map userId to stripe customer via profiles, for now use email)
    // We store customer id in metadata for webhook recovery if needed

    const siteUrl = Deno.env.get('SITE_URL') ?? 'https://gm.uit.edu.vn'
    const priceId = PRICE_MAP[packId]

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${siteUrl}/success?session_id={CHECKOUT_SESSION_ID}&pack=${packId}`,
      cancel_url: `${siteUrl}/pricing`,
      // Integration identifier for Dashboard comparison (2026-03-25+)
      // @ts-ignore - integration_identifier is new
      integration_identifier: `uit-gm-purchase-${Math.random().toString(36).slice(2, 10)}`,
      metadata: {
        userId: user.id,
        packId,
        credits: String(CREDITS_MAP[packId]),
      },
      client_reference_id: user.id,
      // Stripe Tax — temporarily disabled until head office is set in Dashboard
      // To enable: Dashboard → Tax → Settings → Head office address (VN), then uncomment below:
      // automatic_tax: { enabled: true },
      // tax_id_collection: { enabled: true },
      // Do NOT pass payment_method_types — enables dynamic payment methods
    } as any)

    return new Response(JSON.stringify({ url: session.url, sessionId: session.id }), {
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
