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

function userError(vi: string, en: string, lang?: string): Response {
  const message = lang === 'en' ? en : vi
  return new Response(
    JSON.stringify({ error: message }),
    { status: 200, headers: { ...CORS, 'Content-Type': 'application/json' } },
  )
}

function json(data: unknown): Response {
  return new Response(JSON.stringify(data), {
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  let lang: string | undefined

  try {
    const apiKey = Deno.env.get('OPENROUTER_API_KEY')
    if (!apiKey) {
      console.error('[generate-cards] OPENROUTER_API_KEY not configured')
      return userError(
        'Tính năng AI tạm thời không khả dụng. Vui lòng thử lại sau.',
        'AI feature is temporarily unavailable. Please try again later.',
        lang,
      )
    }

    const body = await req.json() as { chunks?: string[]; language?: string }
    const chunks = body.chunks
    lang = body.language

    if (!Array.isArray(chunks) || chunks.length === 0) {
      return userError(
        'Không có nội dung để tạo thẻ.',
        'No content provided to generate cards.',
        lang,
      )
    }

    const prompt = systemPrompt(lang === 'vi' || lang === 'en' ? lang : undefined)

    const results = await Promise.allSettled(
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

        if (res.status === 429) throw new Error('RATE_LIMITED')
        if (res.status === 402) throw new Error('QUOTA_EXCEEDED')
        if (!res.ok) {
          console.error(`[generate-cards] OpenRouter ${res.status}`)
          return []
        }

        const data = await res.json()
        return parseCards(data.choices?.[0]?.message?.content ?? '')
      }),
    )

    // Collect fulfilled results; if all failed check why
    const failed = results.filter(r => r.status === 'rejected').map(r => (r as PromiseRejectedResult).reason?.message)
    if (failed.includes('RATE_LIMITED')) {
      return userError(
        'Đang có quá nhiều yêu cầu. Vui lòng thử lại sau 1 phút.',
        'Too many requests. Please try again in 1 minute.',
        lang,
      )
    }
    if (failed.includes('QUOTA_EXCEEDED')) {
      return userError(
        'Hạn mức AI đã hết. Vui lòng thử lại vào ngày mai.',
        'AI quota exceeded. Please try again tomorrow.',
        lang,
      )
    }

    const cards = results
      .filter(r => r.status === 'fulfilled')
      .flatMap(r => (r as PromiseFulfilledResult<{ question: string; answer: string }[]>).value)
      .filter(c => c.question?.trim() && c.answer?.trim())

    // Dedup by question
    const seen = new Set<string>()
    const deduped = cards.filter(c => {
      const key = c.question.trim().toLowerCase().slice(0, 80)
      return seen.has(key) ? false : (seen.add(key), true)
    }).slice(0, 30)

    if (deduped.length === 0) {
      return userError(
        'Không thể tạo thẻ từ nội dung này. Hãy thử với đoạn văn bản khác.',
        'Could not generate cards from this content. Try with different text.',
        lang,
      )
    }

    return json({ cards: deduped })

  } catch (err) {
    console.error('[generate-cards] unexpected error:', err)
    return userError(
      'Đã xảy ra lỗi khi tạo thẻ. Vui lòng thử lại.',
      'An error occurred while generating cards. Please try again.',
      lang,
    )
  }
})
