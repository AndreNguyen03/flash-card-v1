import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { X, Upload, FileText, Sparkles, Loader2, Trash2, Key } from 'lucide-react'
import { toast } from 'sonner'
import { chunkNormalizedText, t, normalizeText, getSystemPrompt, buildPrompt } from '@flashlearn/shared-utils'
import { flashcardsApi } from '../api/flashcards'
import { topicsApi } from '../api/topics'
import { extractRawText, isSupportedFile, getSupportedExtensions } from '../utils/fileExtractor'
import { useFileDrop } from '../hooks/useFileDrop'
import { useAppStore } from '../store'

type Tab = 'file' | 'text'
type Status = 'idle' | 'extracting' | 'generating' | 'ready' | 'importing' | 'error'

interface AiCard { id: string; question: string; answer: string }

interface Props {
  topicId?: string
  userId: string
  onClose: () => void
  onImported: (topicId: string) => void
}

const AI_MODEL = 'openrouter/free'
const AI_URL   = 'https://openrouter.ai/api/v1/chat/completions'

function nameFromFile(f: string) {
  return f.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).slice(0, 80)
}
function nameFromText(t: string) {
  return (t.split(/\r?\n/).find(l => l.trim())?.trim() ?? '').slice(0, 80)
}

async function aiGenerate(chunk: string, apiKey: string, lang: 'vi' | 'en'): Promise<{ question: string; answer: string }[]> {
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
  if (!match) return []
  try {
    const parsed = JSON.parse(match[0])
    return Array.isArray(parsed.cards) ? parsed.cards : []
  } catch { return [] }
}

export default function AutoImportModal({ topicId, userId, onClose, onImported }: Props) {
  const navigate  = useNavigate()
  const isNewTopic = !topicId
  const lang         = useAppStore((s) => s.language) as 'vi' | 'en'
  const storeKey     = useAppStore((s) => s.openRouterKey)
  const groqApiKey   = storeKey.trim() || (import.meta.env.VITE_OPENROUTER_API_KEY as string ?? '')

  const [tab, setTab]           = useState<Tab>('file')
  const [status, setStatus]     = useState<Status>('idle')
  const [statusMsg, setStatusMsg] = useState('')
  const [rawText, setRawText]   = useState('')
  const [aiCards, setAiCards]   = useState<AiCard[]>([])
  const [topicName, setTopicName] = useState('')
  const fileInputRef  = useRef<HTMLInputElement>(null)
  const cancelledRef  = useRef(false)

  const surface = 'rgb(var(--fl-surface))'
  const elev    = 'rgb(var(--fl-elev))'
  const accent  = 'rgb(var(--fl-accent))'
  const t1      = 'rgb(var(--fl-t1))'
  const t2      = 'rgb(var(--fl-t2))'
  const t3      = 'rgb(var(--fl-t3))'
  const bdr     = 'rgb(var(--fl-border) / 0.10)'

  const generate = useCallback(async (text: string, suggestedName?: string) => {
    if (!groqApiKey.trim()) {
      setStatus('error')
      setStatusMsg('NO_API_KEY')
      return
    }
    const cleaned = normalizeText(text, lang)
    if (!cleaned.trim()) return
    cancelledRef.current = false
    setStatus('generating')
    setStatusMsg(t(lang, 'aiImport.generating'))
    if (isNewTopic && suggestedName) setTopicName(normalizeText(suggestedName, lang).slice(0, 80))

    const chunks = chunkNormalizedText(cleaned, lang).slice(0, 6)
    const all: AiCard[] = []
    try {
      for (let i = 0; i < chunks.length; i++) {
        if (cancelledRef.current) return
        setStatusMsg(`${t(lang, 'aiImport.generating')} (${i + 1}/${chunks.length})`)
        const cards = await aiGenerate(chunks[i], groqApiKey, lang)
        cards.forEach((c, j) => all.push({ id: `${i}-${j}`, question: normalizeText(c.question, lang), answer: normalizeText(c.answer, lang) }))
      }
    } catch (err) {
      if (cancelledRef.current) return
      const msg = err instanceof Error ? err.message : ''
      setStatus('error')
      if (msg === 'API_KEY_INVALID') setStatusMsg(lang === 'vi' ? 'API key không hợp lệ — kiểm tra lại trong Cài đặt' : 'Invalid API key — check Settings')
      else if (msg === 'RATE_LIMITED') setStatusMsg(lang === 'vi' ? 'Quá giới hạn, thử lại sau 1 phút' : 'Rate limited, try again in 1 minute')
      else setStatusMsg(msg || t(lang, 'aiImport.generationFailed'))
      return
    }

    if (!all.length) { setStatus('error'); setStatusMsg(t(lang, 'aiImport.noCardsDesc')); return }
    setAiCards(all)
    setStatus('ready')
  }, [groqApiKey, lang, isNewTopic])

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
        const newTopic = await topicsApi.create(userId, normalizeText(topicName.trim(), lang))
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

        {/* No API key warning */}
        {!groqApiKey.trim() && (
          <div className="mx-7 mb-4 px-4 py-3 rounded-xl border flex items-start gap-3"
            style={{ background: 'rgb(var(--fl-accent) / 0.07)', borderColor: 'rgb(var(--fl-accent) / 0.20)' }}>
            <Key className="w-4 h-4 mt-0.5 shrink-0" style={{ color: accent }} />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium" style={{ color: accent }}>
                {lang === 'vi' ? 'Chưa có OpenRouter API key' : 'OpenRouter API key required'}
              </p>
              <p className="text-xs mt-0.5" style={{ color: t2 }}>
                {lang === 'vi'
                  ? 'Lấy miễn phí tại openrouter.ai, rồi thêm vào Cài đặt'
                  : 'Get yours free at openrouter.ai, then add it in Settings'}
              </p>
              <button onClick={() => { onClose(); navigate('/settings') }}
                className="mt-1.5 text-xs font-semibold" style={{ color: accent }}>
                {lang === 'vi' ? 'Mở Cài đặt →' : 'Open Settings →'}
              </button>
            </div>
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
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed cursor-pointer transition-all py-10"
                style={{ borderColor: isDragging ? accent : 'rgb(var(--fl-border) / 0.20)', background: isDragging ? 'rgb(var(--fl-accent) / 0.05)' : elev }}>
                <Upload className="w-8 h-8" style={{ color: isDragging ? accent : t3 }} />
                <div className="text-center">
                  <p className="text-sm font-medium" style={{ color: isDragging ? accent : t1 }}>
                    {isDragging ? t(lang, 'aiImport.dropActive') : t(lang, 'aiImport.drop')}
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
              <button onClick={() => generate(rawText, nameFromText(rawText))} disabled={!rawText.trim() || !groqApiKey.trim()}
                className="w-full py-2.5 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-40 transition-all hover:brightness-110"
                style={{ background: accent }}>
                <Sparkles className="w-4 h-4" /> {t(lang, 'aiImport.generate')}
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
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: t2 }}>{t(lang, 'aiImport.topicName')}</label>
                  <input value={topicName} onChange={(e) => setTopicName(e.target.value)}
                    placeholder={t(lang, 'aiImport.topicPlaceholder')}
                    className="w-full px-3 py-2.5 text-sm rounded-xl border transition-all"
                    style={{ background: elev, borderColor: 'rgb(var(--fl-border) / 0.08)', color: t1, outline: 'none' }}
                    onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.45)' }}
                    onBlur={(e)  => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.08)' }} />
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
