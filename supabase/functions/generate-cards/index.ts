// Supabase Edge Function — AI card generation (with credit enforcement)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const CREDIT_PER_CARD = 1
const MAX_CARDS_PER_CHUNK = 5

function getSystemPrompt(lang?: string): string {
  if (lang === 'vi') {
    return `You are an expert pedagogical assistant specializing in the Minimum Information Principle and Active Recall for flashcard creation.

Core Goal:
Extract atomic key concepts, definitions, and facts from the text passage to generate high-yield, effective study flashcards.

Rules:
1. ATOMICITY: Each flashcard must test exactly ONE concept. Keep questions and answers concise (under 300 characters).
2. ACTIVE RECALL: Phrase questions directly to trigger active retrieval. Avoid vague or double-barreled questions.
3. STRICT FIDELITY: Rely ONLY on explicit facts mentioned in the input text. Do NOT extrapolate or hallucinate outside information.
4. LANGUAGE: Output language MUST be Vietnamese. All questions and answers must be written in natural, correct Vietnamese (preserve diacritics, NFC normalized).
5. JSON OUTPUT ONLY: Respond strictly with a valid JSON object format: {"cards":[{"question":"...","answer":"..."}]}. No explanations, no markdown formatting.`
  }
  if (lang === 'en') {
    return `You are an expert pedagogical assistant specializing in the Minimum Information Principle and Active Recall for flashcard creation.

Core Goal:
Extract atomic key concepts, definitions, and facts from the text passage to generate high-yield, effective study flashcards.

Rules:
1. ATOMICITY: Each flashcard must test exactly ONE concept. Keep questions and answers concise (under 300 characters).
2. ACTIVE RECALL: Phrase questions directly to trigger active retrieval. Avoid vague or double-barreled questions.
3. STRICT FIDELITY: Rely ONLY on explicit facts mentioned in the input text. Do NOT extrapolate or hallucinate outside information.
4. LANGUAGE: Output language MUST be English. All questions and answers must be written in natural, correct English.
5. JSON OUTPUT ONLY: Respond strictly with a valid JSON object format: {"cards":[{"question":"...","answer":"..."}]}. No explanations, no markdown formatting.`
  }
  return `You are an expert pedagogical assistant specializing in the Minimum Information Principle and Active Recall for flashcard creation.

Core Goal:
Extract atomic key concepts, definitions, and facts from the text passage to generate high-yield, effective study flashcards.

Rules:
1. ATOMICITY: Each flashcard must test exactly ONE concept. Keep questions and answers concise (under 300 characters).
2. ACTIVE RECALL: Phrase questions directly to trigger active retrieval. Avoid vague or double-barreled questions.
3. STRICT FIDELITY: Rely ONLY on explicit facts mentioned in the input text. Do NOT extrapolate or hallucinate outside information.
4. LANGUAGE MATCHING: Output language MUST strictly match the input text's primary language (Vietnamese -> Vietnamese, English -> English).
5. JSON OUTPUT ONLY: Respond strictly with a valid JSON object format: {"cards":[{"question":"...","answer":"..."}]}. No explanations, no markdown formatting.`
}

interface Card {
  question: string
  answer: string
}

function parseCards(content: string): Card[] {
  try {
    // Clean potential markdown wrap if the model ignores the prompt
    const cleanContent = content.replace(/```json\n?|```/g, '').trim()
    const match = cleanContent.match(/\{[\s\S]*\}|\[[\s\S]*\]/)
    const jsonStr = match?.[0] ?? cleanContent
    const obj = JSON.parse(jsonStr)
    return Array.isArray(obj) ? obj : (obj.cards ?? [])
  } catch {
    return []
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { chunks, language } = await req.json() as { chunks: string[]; language?: string }
    const lang = language === 'vi' || language === 'en' ? language : undefined
    const SYSTEM_PROMPT = getSystemPrompt(lang)

    if (!Array.isArray(chunks) || chunks.length === 0) {
      return new Response(
        JSON.stringify({ error: 'chunks array required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // ── Credit enforcement (Step 2) ─────────────────────────────────
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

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

    const supabaseService = createClient(supabaseUrl, supabaseServiceKey)

    // ── Rate limit: 5 req / minute per user ──────────────────────────
    const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString()
    const { count: recentCount } = await supabaseService
      .from('ai_rate_limit')
      .select('user_id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', oneMinuteAgo)

    if ((recentCount ?? 0) >= 5) {
      console.warn(`[rate_limit] user=${user.id} count=${recentCount} blocked`)
      return new Response(
        JSON.stringify({ error: 'RATE_LIMITED', message: 'Bạn thao tác quá nhanh — thử lại sau 1 phút (tối đa 5 lần/phút)' }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }
    // Log this request (fire-and-forget, don't block on error)
    supabaseService.from('ai_rate_limit').insert({ user_id: user.id }).then(() => {}, () => {})
    // Cleanup old rows async (best-effort)
    supabaseService.rpc('cleanup_ai_rate_limit').then(() => {}, () => {})

    // Pre-check: estimated cost = chunks * 5
    const estimatedCost = chunks.slice(0, 6).length * MAX_CARDS_PER_CHUNK * CREDIT_PER_CARD
    const { data: balanceRow } = await supabaseService
      .from('credit_balance')
      .select('balance')
      .eq('user_id', user.id)
      .single()

    const currentBalance = balanceRow?.balance ?? 0
    console.log(`[generate-cards] user=${user.id} chunks=${chunks.length} est=${estimatedCost} bal=${currentBalance}`)
    if (currentBalance < estimatedCost) {
      console.warn(`[insufficient] user=${user.id} bal=${currentBalance} req=${estimatedCost}`)
      return new Response(
        JSON.stringify({
          error: 'INSUFFICIENT_CREDIT',
          balance: currentBalance,
          required: estimatedCost,
        }),
        { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    const provider = Deno.env.get('LLM_PROVIDER') ?? 'groq'
    const isDeepSeek = provider === 'deepseek'

    const apiKey = isDeepSeek
      ? Deno.env.get('DEEPSEEK_API_KEY')
      : Deno.env.get('GROQ_API_KEY')

    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: `${isDeepSeek ? 'DEEPSEEK' : 'GROQ'}_API_KEY not configured` }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const baseUrl = isDeepSeek
      ? 'https://api.deepseek.com'
      : 'https://api.groq.com/openai'

    const defaultModel = isDeepSeek ? 'deepseek-chat' : 'qwen-2.5-32b'
    const model = Deno.env.get('LLM_MODEL') ?? defaultModel

    // Giới hạn tối đa 6 chunks để tránh rủi ro rate limit
    const targetChunks = chunks.slice(0, 6)

    // Gọi API song song (Parallel Requests) thay vì chạy vòng lặp tuần tự
    const promises = targetChunks.map(async (chunk) => {
      const n = Math.max(3, Math.min(5, Math.ceil(chunk.length / 400)))
      const langHint = lang === 'vi' ? ' (Vietnamese)' : lang === 'en' ? ' (English)' : ''

      const res = await fetch(`${baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            {
              role: 'user',
              content: `Target Number of Flashcards: ${n}${langHint}\n\nInput Text:\n"""\n${chunk}\n"""`,
            },
          ],
        }),
      })

      if (!res.ok) {
        const errText = await res.text()
        console.error(`LLM Error (${res.status}): ${errText}`)
        return []
      }

      const data = await res.json()
      const content: string = data.choices?.[0]?.message?.content ?? ''
      return parseCards(content)
    })

    const results = await Promise.all(promises)
    const allCards = results.flat()

    // Khử trùng lặp (Dedup) dựa trên câu hỏi — language-aware lowercasing
    const seen = new Set<string>()
    const locale = lang === 'vi' ? 'vi-VN' : lang === 'en' ? 'en-US' : undefined
    const deduped = allCards.filter((c) => {
      if (!c.question?.trim() || !c.answer?.trim()) return false
      const key = c.question.trim().toLocaleLowerCase(locale as any).slice(0, 80)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

    const finalCards = deduped.slice(0, 30)
    const actualCost = finalCards.length * CREDIT_PER_CARD

    // Deduct actual cost atomically
    let newBalance: number | undefined
    if (actualCost > 0) {
      const { data: deductData, error: deductError } = await supabaseService.rpc('deduct_credits', {
        p_user_id: user.id,
        p_cost: actualCost,
        p_ref_id: crypto.randomUUID(),
      })
      if (deductError) {
        if (deductError.message.includes('INSUFFICIENT_CREDIT')) {
          const { data: balRow } = await supabaseService
            .from('credit_balance')
            .select('balance')
            .eq('user_id', user.id)
            .single()
          console.warn(`[deduct_fail] user=${user.id} bal=${balRow?.balance} req=${actualCost}`)
          return new Response(
            JSON.stringify({
              error: 'INSUFFICIENT_CREDIT',
              balance: balRow?.balance ?? 0,
              required: actualCost,
            }),
            { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          )
        }
        throw deductError
      }
      const row: any = Array.isArray(deductData) ? deductData[0] : deductData
      newBalance = row?.new_balance ?? row?.newBalance
      console.log(`[deduct_ok] user=${user.id} cost=${actualCost} newBal=${newBalance} cards=${finalCards.length}`)
    } else {
      console.log(`[no_cards] user=${user.id} chunks=${chunks.length}`)
    }

    return new Response(
      JSON.stringify({ cards: finalCards, deducted: actualCost, balance: newBalance ?? currentBalance - actualCost }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error'
    return new Response(
      JSON.stringify({ error: msg }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
