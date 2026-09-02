import { useCallback, useEffect, useRef, useState } from 'react'
import { X, Upload, FileText, Sparkles, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { chunkNormalizedText, t, normalizeText } from '@flashlearn/shared-utils'
import { supabase } from '../lib/supabase'
import { flashcardsApi } from '../api/flashcards'
import { topicsApi } from '../api/topics'
import { extractRawText, isSupportedFile, getSupportedExtensions } from '../utils/fileExtractor'
import { useFileDrop } from '../hooks/useFileDrop'
import { useAppStore } from '../store'

const DAILY_AI_LIMIT = 100
function getVNStartISO(): string {
  const vnOffset = 7 * 60 * 60 * 1000
  const vnNow = new Date(Date.now() + vnOffset)
  const vnStart = new Date(vnNow); vnStart.setUTCHours(0,0,0,0)
  return new Date(vnStart.getTime() - vnOffset).toISOString()
}
function getVNDayKey(): string {
  const vnOffset = 7 * 60 * 60 * 1000
  return new Date(Date.now() + vnOffset).toISOString().slice(0, 10)
}
function getGuestUsage(userId: string): { used:number; remaining:number } {
  try {
    const key = `daily-ai-usage-${userId}-${getVNDayKey()}`
    const raw = localStorage.getItem(key)
    const used = raw ? parseInt(raw, 10) || 0 : 0
    return { used, remaining: Math.max(0, DAILY_AI_LIMIT - used) }
  } catch { return { used: 0, remaining: DAILY_AI_LIMIT } }
}
function incGuestUsage(userId: string, count: number): { used:number; remaining:number } {
  try {
    const key = `daily-ai-usage-${userId}-${getVNDayKey()}`
    const cur = getGuestUsage(userId)
    const nextUsed = cur.used + count
    localStorage.setItem(key, String(nextUsed))
    return { used: nextUsed, remaining: Math.max(0, DAILY_AI_LIMIT - nextUsed) }
  } catch { return { used: 0, remaining: DAILY_AI_LIMIT } }
}

type Tab = 'file' | 'text'
type Status = 'idle' | 'extracting' | 'generating' | 'ready' | 'importing' | 'error'

interface AiCard { id: string; question: string; answer: string }

interface Props {
  topicId?: string
  userId: string
  onClose: () => void
  onImported: (topicId: string) => void
}

const SHORT_TOPIC_MAX = 30
const GENERIC_TOPIC_WORDS = ['tổng hợp','toàn bộ','lý thuyết','tài liệu','ôn tập','ghi chú','bài giảng','tổng quan','kiến thức','giáo trình','chương trình','nội dung','tóm tắt','tổng kết','báo cáo','summary','theory','overview','complete','general','material','document','notes','lecture','course']
function isGenericTopicNameClient(name: string): boolean {
  const low = name.toLowerCase()
  const genericExact = ['tổng hợp toàn bộ lý thuyết','tổng hợp lý thuyết','toàn bộ lý thuyết','tổng quan lý thuyết','summary of theory','general theory']
  if (genericExact.some(g => low === g || low.includes(g))) return true
  const words = low.split(/\s+/).filter(Boolean)
  const genericCount = words.filter(w => GENERIC_TOPIC_WORDS.includes(w)).length
  if (words.length > 0 && genericCount >= words.length) return true
  if (words.length <= 4 && genericCount >= 2) return true
  return false
}
function toShortTopicName(raw: string, lang: 'vi'|'en' = 'vi'): string {
  let s = normalizeText(raw, lang).replace(/\n/g, ' ').replace(/\s+/g, ' ').trim()
  s = s.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
  s = s.replace(/[:\.!?,;]+$/g, '').trim()
  if (s.length <= SHORT_TOPIC_MAX) return s
  const cut = s.slice(0, SHORT_TOPIC_MAX)
  const lastSpace = cut.lastIndexOf(' ')
  return (lastSpace > 12 ? cut.slice(0, lastSpace) : cut).trim()
}
function nameFromFile(f: string) {
  const base = f.replace(/\.[^.]+$/, '')
  const candidate = toShortTopicName(base)
  // If file name itself is generic (e.g. "Tong Hop Ly Thuyet.pdf"), don't use it — let AI decide
  if (isGenericTopicNameClient(candidate)) return ''
  return candidate
}
function nameFromText(t: string) {
  const lines = t.split(/\r?\n/).map(l=>l.trim()).filter(Boolean)
  // Find first non-generic line (2-7 words) as better candidate
  for (const line of lines.slice(0, 5)) {
    const cleaned = line.replace(/[^A-Za-zÀ-ỹ0-9\s]/g, ' ').trim()
    const words = cleaned.split(/\s+/).filter(Boolean)
    if (words.length < 2 || words.length > 7) continue
    const low = words.map(w=>w.toLowerCase())
    const genericCount = low.filter(w=>GENERIC_TOPIC_WORDS.includes(w)).length
    if (genericCount >= 2) continue
    const cand = toShortTopicName(line)
    if (!isGenericTopicNameClient(cand) && cand.length >= 3) return cand
  }
  const firstLine = lines[0] ?? ''
  const words = firstLine.split(/\s+/)
  const candidate = words.length > 7 ? words.slice(0, 6).join(' ') : firstLine
  const res = toShortTopicName(candidate)
  if (isGenericTopicNameClient(res)) return ''
  return res
}

export default function AutoImportModal({ topicId, userId, onClose, onImported }: Props) {
  const isNewTopic = !topicId
  const lang = useAppStore((s) => s.language) as 'vi' | 'en'
  const user = useAppStore((s) => s.user)

  const [tab, setTab]           = useState<Tab>('file')
  const [status, setStatus]     = useState<Status>('idle')
  const [statusMsg, setStatusMsg] = useState('')
  const [rawText, setRawText]   = useState('')
  const [aiCards, setAiCards]   = useState<AiCard[]>([])
  const [topicName, setTopicName] = useState('')
  const [dailyUsage, setDailyUsage] = useState<{ used:number; remaining:number }|null>(null)
  const fileInputRef  = useRef<HTMLInputElement>(null)
  const cancelledRef  = useRef(false)

  // Fetch daily AI usage (remaining quota) — uses server global clock via RPC (not client system clock)
  useEffect(() => {
    let cancelled = false
    const fetchUsage = async () => {
      try {
        if ((user as any)?.isAnonymous) {
          // Guest: use server RPC get_guest_daily_usage (global VN clock), fallback to localStorage
          const { data, error } = await supabase.rpc('get_guest_daily_usage' as any, { p_user_id: userId } as any)
          if (!error && data && (data as any)[0]) {
            const row = (data as any)[0] as { used:number; remaining:number }
            if (!cancelled) setDailyUsage({ used: row.used ?? 0, remaining: row.remaining ?? DAILY_AI_LIMIT })
            return
          }
          throw error ?? new Error('rpc failed')
        }
        // Authed: try RPC get_daily_ai_usage first (server VN time), fallback to direct query
        const { data: rpcData, error: rpcErr } = await supabase.rpc('get_daily_ai_usage' as any, { p_user_id: userId } as any)
        if (!rpcErr && rpcData && (rpcData as any)[0]) {
          const row = (rpcData as any)[0] as { used:number; remaining:number }
          if (!cancelled) setDailyUsage({ used: row.used ?? 0, remaining: row.remaining ?? DAILY_AI_LIMIT })
          return
        }
        const startISO = getVNStartISO()
        const { data, error } = await supabase.from('credit_ledger').select('delta').eq('user_id', userId).eq('reason', 'ai_generate').gte('created_at', startISO)
        if (error) throw error
        const used = (data ?? []).reduce((s:number, r:any)=> s + Math.abs(r.delta as number), 0)
        if (!cancelled) setDailyUsage({ used, remaining: Math.max(0, DAILY_AI_LIMIT - used) })
      } catch {
        // Fallback to local guest storage (client clock) if server unavailable
        if (!cancelled) {
          const g = getGuestUsage(userId)
          if (g.used > 0) setDailyUsage(g)
          else setDailyUsage({ used: 0, remaining: DAILY_AI_LIMIT })
        }
      }
    }
    fetchUsage()
    return () => { cancelled = true }
  }, [userId, status, (user as any)?.isAnonymous])

  const surface = 'rgb(var(--fl-surface))'
  const elev    = 'rgb(var(--fl-elev))'
  const accent  = 'rgb(var(--fl-accent))'
  const t1      = 'rgb(var(--fl-t1))'
  const t2      = 'rgb(var(--fl-t2))'
  const t3      = 'rgb(var(--fl-t3))'
  const bdr     = 'rgb(var(--fl-border) / 0.10)'

  const generate = useCallback(async (text: string, suggestedName?: string) => {
    const cleaned = normalizeText(text, lang)
    if (!cleaned.trim()) return
    cancelledRef.current = false
    setStatus('generating')
    setStatusMsg(t(lang, 'aiImport.generating'))
    if (isNewTopic && suggestedName) setTopicName(toShortTopicName(suggestedName, lang))

    // Block if daily limit already reached
    if (dailyUsage && dailyUsage.remaining <= 0) {
      setStatus('error')
      setStatusMsg(t(lang, 'aiImport.errorDailyLimit', { used: dailyUsage.used, limit: DAILY_AI_LIMIT }))
      return
    }
    const chunks = chunkNormalizedText(cleaned, lang)
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 60_000))
    try {
      const result = await Promise.race([
        supabase.functions.invoke('generate-cards', { body: { chunks, language: lang, suggestTopicName: isNewTopic, rawText: cleaned.slice(0, 1200), userId } }),
        timeout,
      ])
      if (cancelledRef.current) return
      const data = result.data as { cards?: { question: string; answer: string }[]; topicName?: string; dailyUsage?: { used:number; remaining:number; limit:number } } | null
      const err = result.error as any
      if (err || (data as any)?.error) {
        const rawMsg = (data as any)?.error ?? err?.message ?? t(lang, 'aiImport.generationFailed')
        // Map daily-limit raw messages to localized key
        if (/DAILY_LIMIT|giới hạn.*100|Daily.*limit/i.test(rawMsg)) {
          // Try to extract used/limit from message or fallback to dailyUsage state
          throw new Error(t(lang, 'aiImport.errorDailyLimit', { used: dailyUsage?.used ?? DAILY_AI_LIMIT, limit: DAILY_AI_LIMIT }))
        }
        throw new Error(rawMsg)
      }
      // Update daily usage from server if provided (authed)
      if ((data as any)?.dailyUsage) {
        const du = (data as any).dailyUsage as { used:number; remaining:number }
        setDailyUsage({ used: du.used, remaining: du.remaining })
      }
      // Prefer AI-suggested short topic name if available (2-4 words, max 30 chars) — reject generic
      if (isNewTopic) {
        const aiName = (data as any)?.topicName as string | undefined
        if (aiName?.trim()) {
          const shortAi = toShortTopicName(aiName.trim(), lang)
          if (shortAi && !isGenericTopicNameClient(shortAi)) setTopicName(shortAi)
          else if (aiName && isGenericTopicNameClient(aiName)) {
            console.warn('[AutoImport] rejected generic AI topicName:', aiName)
          }
        }
      }
      const all: AiCard[] = ((data?.cards ?? []) as { question: string; answer: string }[]).map(
        (c, i) => ({ id: String(i), question: normalizeText(c.question, lang), answer: normalizeText(c.answer, lang) }),
      )
      if (!all.length) { setStatus('error'); setStatusMsg(t(lang, 'aiImport.noCardsDesc')); return }
      // Enforce client-side truncation if exceeds remaining (server already truncates, but double-check)
      let finalCards = all
      if (dailyUsage && all.length > dailyUsage.remaining) {
        const truncated = all.slice(0, dailyUsage.remaining)
        if (!truncated.length) {
          setStatus('error'); setStatusMsg(t(lang, 'aiImport.errorDailyLimit', { used: dailyUsage.used, limit: DAILY_AI_LIMIT })); return
        }
        finalCards = truncated
      }
      setAiCards(finalCards)
      // Guest usage is tracked server-side via guest_ai_daily_usage (global clock); no local increment needed.
      // Fallback localStorage only if server didn't return dailyUsage (offline)
      if ((user as any)?.isAnonymous && !(data as any)?.dailyUsage) {
        const g = incGuestUsage(userId, finalCards.length)
        setDailyUsage(g)
      }
      setStatus('ready')
    } catch (err) {
      if (cancelledRef.current) return
      setStatus('error')
      const msg = err instanceof Error ? err.message : ''
      if (/DAILY_LIMIT|giới hạn.*100|Daily.*limit/i.test(msg)) {
        setStatusMsg(msg)
      } else {
        setStatusMsg(msg === 'TIMEOUT' ? t(lang, 'aiImport.errorTimeout') : (msg || t(lang, 'aiImport.generationFailed')))
      }
    }
  }, [lang, isNewTopic, userId, dailyUsage])

  const handleFile = useCallback(async (file: File) => {
    if (!isSupportedFile(file)) { toast.error(t(lang, 'aiImport.unsupported', { ext: getSupportedExtensions() })); return }
    setStatus('extracting')
    setStatusMsg(t(lang, 'aiImport.extracting', { file: file.name }))
    try {
      const text = await extractRawText(file)
      const cleaned = normalizeText(text, lang)
      if (!cleaned.trim()) { setStatus('error'); setStatusMsg(t(lang, 'aiImport.noCardsDesc')); return }
      await generate(cleaned, nameFromFile(file.name))
    } catch (err) {
      setStatus('error')
      setStatusMsg(err instanceof Error ? err.message : t(lang, 'aiImport.failedRead'))
    }
  }, [generate, lang])

  const { isDragging, onDragEnter, onDragLeave, onDragOver, onDropEvent } = useFileDrop(handleFile)

  const handleImport = async () => {
    if (!aiCards.length || status === 'importing') return
    if (isNewTopic && !topicName.trim()) { toast.error(t(lang, 'aiImport.topicRequired')); return }
    setStatus('importing')
    try {
      let tid = topicId!
      if (isNewTopic) {
        const shortName = toShortTopicName(topicName.trim(), lang)
        const newTopic = await topicsApi.create(userId, shortName)
        tid = newTopic.id
      }
      const cards = aiCards.map(c => ({ question: normalizeText(c.question, lang), answer: normalizeText(c.answer, lang) }))
      await flashcardsApi.bulkCreate(userId, tid, cards)
      toast.success(isNewTopic
        ? t(lang, 'aiImport.createTopic', { count: cards.length }) + ` "${normalizeText(topicName.trim(), lang)}"`
        : t(lang, 'aiImport.importCards', { count: cards.length }))
      onImported(tid); onClose()
    } catch (err) {
      setStatus('ready')
      toast.error(err instanceof Error ? err.message : t(lang, 'aiImport.importFailed'))
    }
  }

  const isBusy = status === 'extracting' || status === 'generating' || status === 'importing'

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 p-4" style={{ background: 'rgba(0,0,0,0.55)' }}
      onClick={(e) => { if (e.target === e.currentTarget && !isBusy) onClose() }}>
      <div className="w-full max-w-xl rounded-2xl border flex flex-col"
        style={{ background: surface, borderColor: bdr, boxShadow: '0 24px 64px rgba(0,0,0,0.4)', maxHeight: '90vh' }}>

        {/* Header */}
        <div className="flex items-center justify-between px-7 pt-6 pb-4 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" style={{ color: accent }} />
            <h2 className="text-base font-semibold" style={{ color: t1 }}>
              {isNewTopic ? t(lang, 'aiImport.titleNew') : t(lang, 'aiImport.title')}
            </h2>
          </div>
          <button onClick={onClose} disabled={isBusy}
            className="w-7 h-7 rounded-lg flex items-center justify-center disabled:opacity-40"
            style={{ background: elev, border: `1px solid ${bdr}`, color: t2 }}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Daily AI limit badge */}
        {dailyUsage && (
          <div className="mx-7 mb-3 flex items-center justify-between px-3 py-2 rounded-lg" style={{ background: dailyUsage.remaining <= 10 ? 'rgba(239,68,68,0.07)' : dailyUsage.remaining <= 30 ? 'rgba(245,158,11,0.07)' : 'rgb(var(--fl-elev))', border: `1px solid ${dailyUsage.remaining <= 10 ? 'rgba(239,68,68,0.14)' : dailyUsage.remaining <= 30 ? 'rgba(245,158,11,0.14)' : bdr}` }}>
            <span className="text-xs font-medium" style={{ color: dailyUsage.remaining <= 10 ? '#F87171' : dailyUsage.remaining <= 30 ? '#F59E0B' : t2 }}>
              {t(lang, 'aiImport.dailyUsage', { used: dailyUsage.used, limit: DAILY_AI_LIMIT, remaining: dailyUsage.remaining })}
            </span>
            <span className="text-[11px]" style={{ color: t3 }}>{t(lang, 'aiImport.dailyResetAt')}</span>
          </div>
        )}


        {/* Tabs */}
        {(status === 'idle' || status === 'error') && (
          <div className="px-7 pb-4 shrink-0">
            <div className="flex rounded-xl p-1 gap-1" style={{ background: elev, border: `1px solid ${bdr}` }}>
              {(['file', 'text'] as Tab[]).map(k => (
                <button key={k} onClick={() => { setTab(k); setStatus('idle'); setStatusMsg('') }}
                  className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-sm font-medium transition-all"
                  style={{ background: tab === k ? surface : 'transparent', color: tab === k ? t1 : t3, boxShadow: tab === k ? '0 1px 3px rgba(0,0,0,0.10)' : 'none' }}>
                  {k === 'file' ? <Upload className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                  {k === 'file' ? t(lang, 'aiImport.file') : t(lang, 'aiImport.text')}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-7 pb-6 space-y-4 min-h-0">
          {/* File drop */}
          {(status === 'idle' || status === 'error') && tab === 'file' && (
            <>
              <div onDragEnter={onDragEnter} onDragLeave={onDragLeave} onDragOver={onDragOver} onDrop={onDropEvent}
                onClick={() => { if ((dailyUsage?.remaining ?? 1) <= 0) return; fileInputRef.current?.click() }}
                className={`flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed cursor-pointer transition-all py-10 ${(dailyUsage?.remaining ?? 1) <= 0 ? 'opacity-40 pointer-events-none' : ''}`}
                style={{ borderColor: isDragging ? accent : 'rgb(var(--fl-border) / 0.20)', background: isDragging ? 'rgb(var(--fl-accent) / 0.05)' : elev }}>
                <Upload className="w-8 h-8" style={{ color: isDragging ? accent : t3 }} />
                <div className="text-center">
                  <p className="text-sm font-medium" style={{ color: isDragging ? accent : t1 }}>
                    {(dailyUsage?.remaining ?? 1) <= 0 ? t(lang, 'aiImport.errorDailyLimit', { used: dailyUsage?.used ?? DAILY_AI_LIMIT, limit: DAILY_AI_LIMIT }) : isDragging ? t(lang, 'aiImport.dropActive') : t(lang, 'aiImport.drop')}
                  </p>
                  <p className="text-xs mt-1" style={{ color: t3 }}>{t(lang, 'aiImport.support')}</p>
                </div>
                <input ref={fileInputRef} type="file" accept={getSupportedExtensions()} className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = '' }} />
              </div>
              {status === 'error' && statusMsg !== 'NO_API_KEY' && (
                <div className="px-4 py-3 rounded-xl text-sm border" style={{ background: 'rgba(239,68,68,0.07)', borderColor: 'rgba(239,68,68,0.15)', color: '#F87171' }}>
                  {statusMsg}
                </div>
              )}
            </>
          )}

          {/* Text paste */}
          {(status === 'idle' || status === 'error') && tab === 'text' && (
            <div className="space-y-3">
              <p className="text-xs" style={{ color: t2 }}>{t(lang, 'aiImport.textDesc')}</p>
              <textarea value={rawText} onChange={(e) => setRawText(e.target.value)}
                placeholder={t(lang, 'aiImport.pastePlaceholder')} rows={8} autoFocus
                className="w-full px-3 py-2.5 text-sm rounded-xl border resize-y"
                style={{ background: elev, borderColor: 'rgb(var(--fl-border) / 0.08)', color: t1, outline: 'none' }}
                onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.45)' }}
                onBlur={(e)  => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.08)' }} />
              {status === 'error' && statusMsg !== 'NO_API_KEY' && (
                <div className="px-4 py-3 rounded-xl text-sm border" style={{ background: 'rgba(239,68,68,0.07)', borderColor: 'rgba(239,68,68,0.15)', color: '#F87171' }}>
                  {statusMsg}
                </div>
              )}
              <button onClick={() => generate(rawText, nameFromText(rawText))} disabled={!rawText.trim() || (dailyUsage?.remaining ?? 1) <= 0}
                className="w-full py-2.5 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-40 transition-all hover:brightness-110"
                style={{ background: accent }}>
                <Sparkles className="w-4 h-4" /> {t(lang, 'aiImport.generate')}{dailyUsage ? ` · ${dailyUsage.remaining} ${lang==='vi'?'còn lại':'left'}` : ''}
              </button>
            </div>
          )}

          {/* Busy */}
          {isBusy && (
            <div className="flex flex-col items-center justify-center gap-3 py-12">
              <Loader2 className="w-8 h-8 animate-spin" style={{ color: accent }} />
              <p className="text-sm" style={{ color: t2 }}>{statusMsg}</p>
              {status === 'generating' && (
                <button onClick={() => { cancelledRef.current = true; setStatus('idle'); setStatusMsg('') }}
                  className="mt-2 px-4 py-1.5 rounded-lg text-xs font-medium transition-all"
                  style={{ background: elev, border: `1px solid ${bdr}`, color: t3 }}>
                  {t(lang, 'aiImport.cancel')}
                </button>
              )}
            </div>
          )}

          {/* Preview */}
          {status === 'ready' && (
            <div className="space-y-3">
              {isNewTopic && (
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="block text-xs font-semibold" style={{ color: t2 }}>{t(lang, 'aiImport.topicName')}</label>
                    <span className="text-[11px]" style={{ color: t3 }}>{topicName.length}/30</span>
                  </div>
                  <input maxLength={30} value={topicName} onChange={(e) => setTopicName(e.target.value)}
                    placeholder={t(lang, 'aiImport.topicPlaceholder')}
                    className="w-full px-3 py-2.5 text-sm rounded-xl border transition-all"
                    style={{ background: elev, borderColor: 'rgb(var(--fl-border) / 0.08)', color: t1, outline: 'none' }}
                    onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.45)' }}
                    onBlur={(e)  => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.08)' }} />
                  <p className="text-[11px] mt-1" style={{ color: t3 }}>{lang==='vi'?'Tên ngắn gọn 2-4 từ, tối đa 30 ký tự.':'Short name 2-4 words, max 30 chars.'}</p>
                </div>
              )}
              <p className="text-xs font-medium" style={{ color: t2 }}>{t(lang, 'aiImport.preview', { count: aiCards.length })}</p>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {aiCards.map((card) => (
                  <div key={card.id} className="flex gap-3 rounded-xl p-3 border" style={{ background: elev, borderColor: bdr }}>
                    <div className="flex-1 min-w-0 space-y-1">
                      <p className="text-xs font-semibold truncate" style={{ color: t1 }}>{card.question}</p>
                      <p className="text-xs leading-relaxed line-clamp-2" style={{ color: t2 }}>{card.answer}</p>
                    </div>
                    <button onClick={() => setAiCards(prev => prev.filter(c => c.id !== card.id))}
                      className="shrink-0 w-6 h-6 rounded-lg flex items-center justify-center self-start mt-0.5"
                      style={{ background: 'rgba(239,68,68,0.08)', color: '#F87171' }}>
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {status === 'ready' && (
          <div className="px-7 py-4 flex justify-end gap-2 shrink-0 border-t" style={{ borderColor: bdr }}>
            <button onClick={onClose} className="px-4 py-2 text-sm rounded-lg" style={{ color: t2 }}>
              {t(lang, 'common.cancel')}
            </button>
            <button onClick={handleImport} disabled={!aiCards.length || (isNewTopic && !topicName.trim())}
              className="px-5 py-2 text-sm rounded-lg font-semibold text-white flex items-center gap-2 disabled:opacity-40 hover:brightness-110 transition-all"
              style={{ background: accent }}>
              <Sparkles className="w-3.5 h-3.5" />
              {isNewTopic
                ? t(lang, 'aiImport.createTopic', { count: aiCards.length })
                : t(lang, 'aiImport.importCards', { count: aiCards.length })}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
