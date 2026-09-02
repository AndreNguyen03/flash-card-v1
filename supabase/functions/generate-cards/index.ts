import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const AI_URL   = 'https://openrouter.ai/api/v1/chat/completions'
const AI_MODEL = 'openrouter/free'
const DAILY_AI_LIMIT = 100

function systemPrompt(lang?: string): string {
  const base = `You are an expert flashcard creation assistant using the Minimum Information Principle.
Rules:
1. Each flashcard tests exactly ONE concept (concise Q&A, under 300 chars each).
2. Rely ONLY on facts in the provided text — no hallucination.
3. Return ONLY valid JSON: {"cards":[{"question":"...","answer":"..."}]}`
  const topicRule = '5. If asked for a topic name, return 2-4 words, max 30 characters, Title Case, no punctuation.'

  if (lang === 'vi') return base + '\n4. Output language MUST be Vietnamese.\n' + topicRule
  if (lang === 'en') return base + '\n4. Output language MUST be English.\n' + topicRule
  return base + '\n4. Match the language of the input text.\n' + topicRule
}

const GENERIC_TOPIC_WORDS = [
  'tổng hợp','toàn bộ','lý thuyết','tài liệu','ôn tập','ghi chú','bài giảng','tổng quan','kiến thức','giáo trình','chương trình','nội dung','tóm tắt','tổng kết','báo cáo',
  'summary','theory','overview','complete','general','material','document','notes','lecture','course'
]

function isGenericTopicName(name: string): boolean {
  const low = name.toLowerCase()
  // Exact generic phrases
  const genericExact = ['tổng hợp toàn bộ lý thuyết','tổng hợp lý thuyết','toàn bộ lý thuyết','tổng quan lý thuyết','summary of theory','general theory']
  if (genericExact.some(g => low === g || low.includes(g))) return true
  // If name is only generic words
  const words = low.split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const genericCount = words.filter(w => GENERIC_TOPIC_WORDS.includes(w)).length
  if (genericCount >= words.length) return true // all words are generic
  if (genericCount >= 2 && words.length <= 3) return true // e.g. "Tong Hop Ly Thuyet"
  // If name contains 2+ generic words and is short, consider generic
  if (words.length <= 4 && genericCount >= 2) return true
  return false
}

function topicNamePrompt(lang?: string): string {
  const vi = `Bạn là chuyên gia đặt tên chủ đề. Nhiệm vụ: ĐỌC KỸ tài liệu và trích xuất TÊN TRỌNG TÂM (tên môn học / công nghệ / chủ đề cốt lõi).
YÊU CẦU BẮT BUỘC:
- Lấy tên trọng tâm của đoạn text (VD: "Kafka", "Spring Boot", "Giải Tích Hàm", "Tiếng Anh Giao Tiếp"), KHÔNG dùng cụm chung chung.
- TUYỆT ĐỐI CẤM các từ/cụm: "Tổng Hợp", "Toàn Bộ", "Lý Thuyết", "Tài Liệu", "Ôn Tập", "Ghi Chú", "Bài Giảng", "Tổng Quan", "Kiến Thức", "Tóm Tắt".
- 2-4 từ, tối đa 30 ký tự, Title Case, không dấu câu, đúng ngôn ngữ tài liệu.
- Chỉ trả JSON: {"topicName":"..."}
Ví dụ tốt: {"topicName":"Kiến Trúc Kafka"} | {"topicName":"Spring Data JPA"} | {"topicName":"Giải Tích Hàm"}
Ví dụ xấu (CẤM): {"topicName":"Tổng Hợp Lý Thuyết"} | {"topicName":"Tổng Quan Tài Liệu"}`

  const en = `You are a topic naming expert. Task: READ the document and extract the CORE TOPIC name (subject / technology / core theme).
MANDATORY:
- Extract central name (e.g. "Kafka Architecture", "Spring Boot", "Calculus"), NEVER use generic phrases.
- STRICTLY FORBIDDEN words: "Summary", "Theory", "Overview", "Complete", "General", "Document", "Notes", "Lecture", "Material".
- 2-4 words, max 30 chars, Title Case, no punctuation, match document language.
- Return ONLY JSON: {"topicName":"..."}
Good: {"topicName":"Kafka Architecture"} | {"topicName":"Spring Boot"}
Bad (FORBIDDEN): {"topicName":"General Theory Summary"} | {"topicName":"Complete Overview"}`

  if (lang === 'vi') return vi
  if (lang === 'en') return en
  return vi + '\n---\n' + en
}

function shortTopicNameHeuristic(text: string, lang?: string): string {
  // Try to find first meaningful line that is NOT generic
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  // Score lines: prefer lines with 2-6 words, no generic dominance, higher case/title
  for (const line of lines.slice(0, 5)) {
    const cleaned = line.replace(/[^A-Za-zÀ-ỹ0-9\s]/g, ' ').trim()
    if (!cleaned) continue
    const words = cleaned.split(/\s+/).filter(Boolean)
    if (words.length < 2 || words.length > 7) continue
    const lowWords = words.map(w => w.toLowerCase())
    const genericCount = lowWords.filter(w => GENERIC_TOPIC_WORDS.includes(w)).length
    if (genericCount >= 2) continue // skip generic lines like "Tong Hop Toan Bo Ly Thuyet"
    if (genericCount >= 1 && words.length <= 3) continue
    let name = words.slice(0, 4).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')
    if (name.length > 30) {
      const cut = name.slice(0, 30)
      const sp = cut.lastIndexOf(' ')
      name = (sp > 10 ? cut.slice(0, sp) : cut).trim()
    }
    if (!isGenericTopicName(name) && name.length >= 3) return name
  }
  // Fallback: extract keywords from whole text, pick most frequent meaningful words
  const firstLine = lines[0] ?? text.slice(0, 80)
  const words = firstLine.replace(/[^A-Za-zÀ-ỹ0-9\s]/g, ' ').trim().split(/\s+/).filter(w => !GENERIC_TOPIC_WORDS.includes(w.toLowerCase())).slice(0, 4)
  if (words.length >= 2) {
    let name = words.map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')
    if (name.length > 30) {
      const cut = name.slice(0, 30)
      const sp = cut.lastIndexOf(' ')
      name = (sp > 10 ? cut.slice(0, sp) : cut).trim()
    }
    if (name && !isGenericTopicName(name)) return name
  }
  // Last resort: first 3 words of first line filtered
  const fallbackWords = firstLine.replace(/[^A-Za-zÀ-ỹ0-9\s]/g, ' ').trim().split(/\s+/).slice(0, 3)
  let name = fallbackWords.map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')
  if (name.length > 30) {
    const cut = name.slice(0, 30)
    const sp = cut.lastIndexOf(' ')
    name = (sp > 10 ? cut.slice(0, sp) : cut).trim()
  }
  return name || (lang === 'vi' ? 'Chủ đề mới' : 'New Topic')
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

function getDailyStartISO(now = new Date()): string {
  // VN 00:00 = UTC 17:00 previous day
  const vnOffsetMs = 7 * 60 * 60 * 1000
  const vnNow = new Date(now.getTime() + vnOffsetMs)
  const vnStart = new Date(vnNow)
  vnStart.setUTCHours(0, 0, 0, 0)
  // start of today in VN, converted to UTC
  return new Date(vnStart.getTime() - vnOffsetMs).toISOString()
}

function getDailyResetAt(now = new Date()): string {
  const start = new Date(getDailyStartISO(now))
  return new Date(start.getTime() + 24 * 60 * 60 * 1000).toISOString()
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

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? Deno.env.get('SB_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SB_SERVICE_ROLE_KEY')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SB_ANON_KEY')

    const body = await req.json() as { chunks?: string[]; language?: string; suggestTopicName?: boolean; rawText?: string; userId?: string }
    const chunks = body.chunks
    lang = body.language

    if (!Array.isArray(chunks) || chunks.length === 0) {
      return userError(
        'Không có nội dung để tạo thẻ.',
        'No content provided to generate cards.',
        lang,
      )
    }

    // --- Auth: try to get userId from JWT, fallback to body.userId ---
    let userId: string | null = body.userId ?? null
    let authedUserId: string | null = null
    const authHeader = req.headers.get('authorization') ?? req.headers.get('Authorization')
    if (authHeader && supabaseUrl && anonKey) {
      try {
        const token = authHeader.replace(/^Bearer\s+/i, '').trim()
        if (token && token !== anonKey) {
          const anonClient = createClient(supabaseUrl, anonKey, {
            global: { headers: { Authorization: `Bearer ${token}` } },
          })
          const { data: { user } } = await anonClient.auth.getUser(token)
          if (user?.id) {
            authedUserId = user.id
            userId = user.id
          }
        }
      } catch { /* ignore, fallback to body */ }
    }

    // Global clock daily limit — authed via credit_ledger, guest via guest_ai_daily_usage (server VN time)
    let dailyUsed = 0
    let dailyRemaining = DAILY_AI_LIMIT
    let adminClient: ReturnType<typeof createClient> | null = null
    const isAuthed = !!authedUserId
    if (supabaseUrl && serviceRoleKey) {
      adminClient = createClient(supabaseUrl, serviceRoleKey)
    }
    if (isAuthed && adminClient) {
      // Authed: use credit_ledger with server VN day (global clock)
      const startISO = getDailyStartISO()
      try {
        const { data, error } = await adminClient
          .from('credit_ledger')
          .select('delta')
          .eq('user_id', authedUserId)
          .eq('reason', 'ai_generate')
          .gte('created_at', startISO)
        if (!error) {
          dailyUsed = (data ?? []).reduce((sum: number, r: any) => sum + Math.abs(r.delta as number), 0)
          dailyRemaining = Math.max(0, DAILY_AI_LIMIT - dailyUsed)
        } else {
          // Fallback to RPC get_daily_ai_usage (uses server NOW() directly)
          const { data: rpcData } = await adminClient.rpc('get_daily_ai_usage', { p_user_id: authedUserId })
          if (rpcData && (rpcData as any)[0]) {
            dailyUsed = (rpcData as any)[0].used ?? dailyUsed
            dailyRemaining = (rpcData as any)[0].remaining ?? dailyRemaining
          }
        }
      } catch (e) { console.error('[generate-cards] daily usage query failed', e) }

      if (dailyRemaining <= 0) {
        return userError(
          `Bạn đã đạt giới hạn ${DAILY_AI_LIMIT} thẻ AI hôm nay. Vui lòng quay lại vào 00:00 (VN) ngày mai. Đã dùng: ${dailyUsed}/${DAILY_AI_LIMIT}.`,
          `Daily AI limit reached (${DAILY_AI_LIMIT} cards/day). Please try again at 00:00 (VN) tomorrow. Used: ${dailyUsed}/${DAILY_AI_LIMIT}.`,
          lang,
        )
      }
    } else if (!isAuthed && userId && adminClient) {
      // Guest: use server guest_ai_daily_usage table (global clock, not client system clock)
      try {
        const { data, error } = await adminClient.rpc('get_guest_daily_usage', { p_user_id: userId })
        if (!error && data && (data as any)[0]) {
          dailyUsed = (data as any)[0].used ?? 0
          dailyRemaining = (data as any)[0].remaining ?? DAILY_AI_LIMIT
        } else {
          // Fallback direct query with server day
          const { data: direct } = await adminClient.from('guest_ai_daily_usage').select('used').eq('user_id', userId).eq('day', new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' })).toISOString().slice(0, 10))
          if (direct && (direct as any)[0]) {
            dailyUsed = (direct as any)[0].used ?? 0
            dailyRemaining = Math.max(0, DAILY_AI_LIMIT - dailyUsed)
          }
        }
      } catch (e) { console.error('[generate-cards] guest daily usage failed', e) }

      if (dailyRemaining <= 0) {
        return userError(
          `Bạn đã đạt giới hạn ${DAILY_AI_LIMIT} thẻ AI hôm nay (khách). Vui lòng đăng nhập hoặc quay lại 00:00 VN. Đã dùng: ${dailyUsed}/${DAILY_AI_LIMIT}.`,
          `Daily AI limit reached (${DAILY_AI_LIMIT} cards/day) as guest. Please login or try at 00:00 VN. Used: ${dailyUsed}/${DAILY_AI_LIMIT}.`,
          lang,
        )
      }
    } else {
      // No admin client / local dev — allow but client will enforce via localStorage
      dailyUsed = 0
      dailyRemaining = DAILY_AI_LIMIT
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
    let deduped = cards.filter(c => {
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

    // Enforce daily limit on actual deduped count: truncate if exceeds (global clock, both authed & guest)
    if (userId && dailyRemaining < deduped.length) {
      if (dailyRemaining <= 0) {
        return userError(
          `Bạn đã đạt giới hạn ${DAILY_AI_LIMIT} thẻ AI hôm nay. Vui lòng quay lại vào 00:00 (VN).`,
          `Daily AI limit reached (${DAILY_AI_LIMIT} cards/day). Please try again at 00:00 (VN).`,
          lang,
        )
      }
      const truncated = deduped.slice(0, dailyRemaining)
      console.warn(`[generate-cards] truncating ${deduped.length} -> ${truncated.length} due to daily limit user=${userId} used=${dailyUsed} authed=${isAuthed}`)
      deduped = truncated
      if (deduped.length === 0) {
        return userError(
          `Bạn đã đạt giới hạn ${DAILY_AI_LIMIT} thẻ AI hôm nay.`,
          `Daily AI limit reached (${DAILY_AI_LIMIT} cards/day).`,
          lang,
        )
      }
    }

    // Deduct credits atomically only for authenticated users
    if (isAuthed && adminClient && authedUserId) {
      const cost = deduped.length // 1 credit per card
      // Check daily limit again after truncation (still need to ensure not exceed)
      if (dailyUsed + cost > DAILY_AI_LIMIT) {
        return userError(
          `Vượt giới hạn ${DAILY_AI_LIMIT} thẻ/ngày. Còn lại: ${dailyRemaining} thẻ. Cần tạo ${cost} thẻ.`,
          `Exceeds daily limit ${DAILY_AI_LIMIT} cards/day. Remaining: ${dailyRemaining} cards. Need ${cost} cards.`,
          lang,
        )
      }
      try {
        const refId = crypto.randomUUID()
        const { error } = await adminClient.rpc('deduct_credits', {
          p_user_id: authedUserId,
          p_cost: cost,
          p_ref_id: refId,
        })
        if (error) {
          if (error.message?.includes('INSUFFICIENT_CREDIT')) {
            // Fetch balance for better message
            const { data: balData } = await adminClient.from('credit_balance').select('balance').eq('user_id', authedUserId).single()
            const bal = (balData as any)?.balance ?? 0
            return userError(
              `Hết credit (còn ${bal}, cần ${cost}) — đã dùng ${dailyUsed}/${DAILY_AI_LIMIT} thẻ hôm nay. Vui lòng mua thêm gói.`,
              `Out of credits (have ${bal}, need ${cost}) — used ${dailyUsed}/${DAILY_AI_LIMIT} today. Please purchase more.`,
              lang,
            )
          }
          console.error('[generate-cards] deduct_credits failed', error)
          return userError(
            'Không thể trừ credit. Vui lòng thử lại.',
            'Failed to deduct credits. Please try again.',
            lang,
          )
        }
        // Update daily tracking after successful deduct
        dailyUsed += cost
        dailyRemaining = Math.max(0, DAILY_AI_LIMIT - dailyUsed)
      } catch (e) {
        console.error('[generate-cards] deduct exception', e)
      }
    } else if (!isAuthed && userId && adminClient) {
      // Guest: increment server guest counter (global VN clock, not client system clock)
      try {
        const cost = deduped.length
        if (dailyUsed + cost > DAILY_AI_LIMIT) {
          return userError(
            `Vượt giới hạn ${DAILY_AI_LIMIT} thẻ/ngày (khách). Còn lại: ${dailyRemaining} thẻ.`,
            `Exceeds daily limit ${DAILY_AI_LIMIT} cards/day (guest). Remaining: ${dailyRemaining} cards.`,
            lang,
          )
        }
        const { error, data } = await adminClient.rpc('increment_guest_daily_usage', { p_user_id: userId, p_count: cost })
        if (!error && data && (data as any)[0]) {
          dailyUsed = (data as any)[0].used
          dailyRemaining = (data as any)[0].remaining
        } else if (error) {
          console.error('[generate-cards] increment_guest_daily_usage failed', error)
          // Fallback: still count locally for response
          dailyUsed += cost
          dailyRemaining = Math.max(0, DAILY_AI_LIMIT - dailyUsed)
        } else {
          dailyUsed += cost
          dailyRemaining = Math.max(0, DAILY_AI_LIMIT - dailyUsed)
        }
      } catch (e) { console.error('[generate-cards] guest increment failed', e) }
    }

    // Optional: suggest a short topic name (2-4 words, max 30 chars)
    let topicName: string | undefined
    if (body.suggestTopicName !== false) {
      const rawForName = body.rawText ?? chunks[0] ?? ''
      try {
        // Try AI for a concise name, fallback to heuristic on failure
        const nameRes = await fetch(AI_URL, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://flashlearn.app',
            'X-Title': 'FlashLearn',
          },
          body: JSON.stringify({
            model: AI_MODEL,
            temperature: 0.3,
            messages: [
              { role: 'system', content: topicNamePrompt(lang === 'vi' || lang === 'en' ? lang : undefined) },
              { role: 'user', content: rawForName.slice(0, 1200) },
            ],
          }),
        })
        if (nameRes.ok) {
          const d = await nameRes.json()
          const raw = d.choices?.[0]?.message?.content ?? ''
          const m = raw.match(/"topicName"\s*:\s*"([^"]+)"/)
          let candidate = m?.[1]?.trim() ?? raw.trim().replace(/["{}\n]/g, '').slice(0, 30)
          // Clean candidate: Title Case, remove punctuation
          candidate = candidate.replace(/[:\.!?,;]+$/g, '').trim()
          if (candidate && candidate.length <= 36 && candidate.length >= 2 && !isGenericTopicName(candidate)) {
            topicName = candidate
          } else if (candidate && isGenericTopicName(candidate)) {
            console.warn(`[generate-cards] rejected generic AI topicName: "${candidate}"`)
          }
        }
      } catch (e) { console.warn('[generate-cards] topicName AI failed', e) }
      if (!topicName || isGenericTopicName(topicName)) {
        const heuristic = shortTopicNameHeuristic(rawForName, lang)
        if (!isGenericTopicName(heuristic)) topicName = heuristic
        else {
          // Final fallback: try to extract from rawForName without generic words
          topicName = heuristic || (lang === 'vi' ? 'Chủ đề mới' : 'New Topic')
        }
      }
      // Enforce 30 char max, Title Case
      if (topicName.length > 30) {
        const cut = topicName.slice(0, 30)
        const sp = cut.lastIndexOf(' ')
        topicName = (sp > 10 ? cut.slice(0, sp) : cut).trim()
      }
      if (isGenericTopicName(topicName)) {
        console.warn(`[generate-cards] final topicName still generic: "${topicName}", falling back`)
        topicName = shortTopicNameHeuristic(rawForName + ' ' + (chunks[1] ?? ''), lang)
        if (isGenericTopicName(topicName)) topicName = lang === 'vi' ? 'Chủ đề mới' : 'New Topic'
      }
    }

    return json({
      cards: deduped,
      ...(topicName ? { topicName } : {}),
      dailyUsage: userId ? { used: dailyUsed, remaining: dailyRemaining, limit: DAILY_AI_LIMIT, resetAt: getDailyResetAt() } : undefined,
    })

  } catch (err) {
    console.error('[generate-cards] unexpected error:', err)
    return userError(
      'Đã xảy ra lỗi khi tạo thẻ. Vui lòng thử lại.',
      'An error occurred while generating cards. Please try again.',
      lang,
    )
  }
})
