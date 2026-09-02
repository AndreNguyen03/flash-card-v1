import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const AI_URL   = 'https://openrouter.ai/api/v1/chat/completions'
const AI_MODEL = 'openrouter/free'

function systemPrompt(lang?: string): string {
  const base = `You are an expert flashcard creation assistant using the Minimum Information Principle.
Rules:
1. Each flashcard tests exactly ONE concept (concise Q&A, under 300 chars each).
2. Rely ONLY on facts in the provided text — no hallucination.
3. Return ONLY valid JSON: {"cards":[{"question":"...","answer":"..."}]}`

  if (lang === 'vi') return base + '\n4. Output language MUST be Vietnamese.'
  if (lang === 'en') return base + '\n4. Output language MUST be English.'
  return base + '\n4. Match the language of the input text.'
}

function parseCards(raw: string): { question: string; answer: string }[] {
  try {
    const clean = raw.replace(/```json\n?|```/g, '').trim()
    const match = clean.match(/\{[\s\S]*\}/)
    const obj = JSON.parse(match?.[0] ?? clean)
    return Array.isArray(obj) ? obj : (obj.cards ?? [])
  } catch { return [] }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  try {
    const apiKey = Deno.env.get('OPENROUTER_API_KEY')
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: 'OPENROUTER_API_KEY not set in Supabase secrets' }),
        { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } },
      )
    }

    // Verify user is authenticated
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization' }), {
        status: 401, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    )
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    const { chunks, language } = await req.json() as { chunks: string[]; language?: string }
    if (!Array.isArray(chunks) || chunks.length === 0) {
      return new Response(JSON.stringify({ error: 'chunks array required' }), {
        status: 400, headers: { ...CORS, 'Content-Type': 'application/json' },
      })
    }

    const lang = language === 'vi' || language === 'en' ? language : undefined
    const prompt = systemPrompt(lang)

    // Call OpenRouter for each chunk in parallel (max 6)
    const results = await Promise.all(
      chunks.slice(0, 6).map(async (chunk) => {
        const n = Math.max(3, Math.min(5, Math.ceil(chunk.length / 400)))
        const res = await fetch(AI_URL, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://flashlearn.app',
            'X-Title': 'FlashLearn',
          },
          body: JSON.stringify({
            model: AI_MODEL,
            temperature: 0.2,
            messages: [
              { role: 'system', content: prompt },
              { role: 'user', content: `Generate ${n} flashcards from:\n"""\n${chunk}\n"""` },
            ],
          }),
        })
        if (!res.ok) { console.error(`OpenRouter ${res.status}:`, await res.text()); return [] }
        const data = await res.json()
        return parseCards(data.choices?.[0]?.message?.content ?? '')
      }),
    )

    // Dedup by question
    const seen = new Set<string>()
    const cards = results.flat().filter((c) => {
      if (!c.question?.trim() || !c.answer?.trim()) return false
      const key = c.question.trim().toLowerCase().slice(0, 80)
      return seen.has(key) ? false : (seen.add(key), true)
    }).slice(0, 30)

    return new Response(JSON.stringify({ cards }), {
      headers: { ...CORS, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unknown error' }),
      { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } },
    )
  }
})
