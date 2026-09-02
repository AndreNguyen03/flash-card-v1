import { getSystemPrompt, buildPrompt } from '@flashlearn/shared-utils'
import type { Language } from '@flashlearn/shared-utils'

const AI_URL   = 'https://openrouter.ai/api/v1/chat/completions'
const AI_MODEL = 'openrouter/free'

export async function aiGenerate(
  chunks: string[],
  lang: Language,
): Promise<{ question: string; answer: string }[]> {
  const apiKey = process.env.EXPO_PUBLIC_OPENROUTER_API_KEY ?? ''
  if (!apiKey) throw new Error('NO_API_KEY')

  const results: { question: string; answer: string }[] = []

  for (const chunk of chunks.slice(0, 6)) {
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
        messages: [
          { role: 'system', content: getSystemPrompt(lang) },
          { role: 'user',   content: buildPrompt(chunk, 5, lang) },
        ],
        temperature: 0.3,
        max_tokens: 2048,
      }),
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      const msg = (err as any)?.error?.message ?? `HTTP ${res.status}`
      if (res.status === 401) throw new Error('API_KEY_INVALID')
      if (res.status === 429) throw new Error('RATE_LIMITED')
      throw new Error(msg)
    }

    const data = await res.json()
    const content: string = data.choices?.[0]?.message?.content ?? ''
    const match = content.match(/\{[\s\S]*\}/)
    if (!match) continue
    try {
      const parsed = JSON.parse(match[0])
      if (Array.isArray(parsed.cards)) results.push(...parsed.cards)
    } catch { /* skip malformed chunk */ }
  }

  return results
}
