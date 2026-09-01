import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { X, Upload, FileText, Sparkles, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { chunkNormalizedText, t, normalizeText } from '@flashlearn/shared-utils'
import { supabase } from '../lib/supabase'
import { flashcardsApi } from '../api/flashcards'
import { topicsApi } from '../api/topics'
import { extractRawText, isSupportedFile, getSupportedExtensions } from '../utils/fileExtractor'
import { useFileDrop } from '../hooks/useFileDrop'
import { useAppStore } from '../store'

type Tab = 'file' | 'text'
type Status = 'idle' | 'extracting' | 'generating' | 'ready' | 'importing' | 'error'

interface AiCard {
  id: string
  question: string
  answer: string
}

interface Props {
  topicId?: string
  userId: string
  onClose: () => void
  onImported: (topicId: string) => void
}

const surface = 'rgb(var(--fl-surface))'
const elev = 'rgb(var(--fl-elev))'
const accent = 'rgb(var(--fl-accent))'
const t1 = 'rgb(var(--fl-t1))'
const t2 = 'rgb(var(--fl-t2))'
const t3 = 'rgb(var(--fl-t3))'
const border = 'rgb(var(--fl-border) / 0.10)'

function nameFromFile(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, '')
  return base
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 80)
}

function nameFromText(text: string): string {
  const first = text.split(/\r?\n/).find((l) => l.trim())?.trim() ?? ''
  return first.slice(0, 80)
}

export default function AutoImportModal({ topicId, userId, onClose, onImported }: Props) {
  const navigate = useNavigate()
  const isNewTopic = !topicId
  const lang = useAppStore((s) => s.language)

  const [tab, setTab] = useState<Tab>('file')
  const [status, setStatus] = useState<Status>('idle')
  const [statusMsg, setStatusMsg] = useState('')
  const [rawText, setRawText] = useState('')
  const [aiCards, setAiCards] = useState<AiCard[]>([])
  const [topicName, setTopicName] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cancelledRef = useRef(false)

  const generate = useCallback(async (text: string, suggestedName?: string) => {
    const cleaned = normalizeText(text, lang)
    if (!cleaned.trim()) return
    cancelledRef.current = false
    setStatus('generating')
    setStatusMsg(t(lang, 'aiImport.generating'))
    if (isNewTopic && suggestedName) setTopicName(normalizeText(suggestedName, lang).slice(0,80))

    const chunks = chunkNormalizedText(cleaned, lang)

    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('TIMEOUT')), 60_000),
    )

    let data: { cards?: { question: string; answer: string }[]; error?: string } | null = null
    let invokeError: Error | null = null
    try {
      const result = await Promise.race([
        supabase.functions.invoke('generate-cards', { body: { chunks, language: lang } }),
        timeout,
      ])
      data = result.data
      invokeError = result.error
    } catch (err) {
      if (cancelledRef.current) return
      const isTimeout = err instanceof Error && err.message === 'TIMEOUT'
      setStatus('error')
      setStatusMsg(isTimeout
        ? t(lang, 'aiImport.errorTimeout')
        : t(lang, 'aiImport.generationFailed'))
      return
    }

    if (cancelledRef.current) return

    if (invokeError || data?.error) {
      const rawMsg = (data as any)?.error ?? (data as any)?.message ?? invokeError?.message ?? t(lang, 'aiImport.generationFailed')
      const statusCode = (invokeError as any)?.context?.status ?? (data as any)?.status
      const isRateLimited = rawMsg.includes('RATE_LIMITED') || statusCode === 429 || (data as any)?.error === 'RATE_LIMITED'
      const isInsufficient =
        rawMsg.includes('INSUFFICIENT_CREDIT') ||
        statusCode === 402 ||
        (data as any)?.error === 'INSUFFICIENT_CREDIT'
      setStatus('error')
      if (isRateLimited) {
        setStatusMsg((data as any)?.message ?? t(lang, 'aiImport.errorRateLimit'))
      } else if (isInsufficient) {
        const bal = (data as any)?.balance ?? ''
        const req = (data as any)?.required ?? ''
        setStatusMsg(
          t(lang, 'aiImport.errorInsufficient', { balance: String(bal), required: String(req) }),
        )
      } else {
        setStatusMsg(rawMsg)
      }
      return
    }

    const cards: AiCard[] = ((data?.cards ?? []) as { question: string; answer: string }[]).map(
      (c, i) => ({ id: String(i), question: normalizeText(c.question, lang), answer: normalizeText(c.answer, lang) }),
    )

    if (cards.length === 0) {
      setStatus('error')
      setStatusMsg(t(lang, 'aiImport.noCardsDesc'))
      return
    }

    setAiCards(cards)
    setStatus('ready')
  }, [isNewTopic, lang])

  const handleCancel = () => {
    cancelledRef.current = true
    setStatus('idle')
    setStatusMsg('')
  }

  const handleFile = useCallback(
    async (file: File) => {
      if (!isSupportedFile(file)) {
        toast.error(t(lang, 'aiImport.unsupported', { ext: getSupportedExtensions() }))
        return
      }
      setStatus('extracting')
      setStatusMsg(t(lang, 'aiImport.extracting', { file: file.name }))
      try {
        const text = await extractRawText(file)
        const cleaned = normalizeText(text, lang)
        if (!cleaned.trim()) {
          setStatus('error')
          setStatusMsg(t(lang, 'aiImport.noCardsDesc'))
          return
        }
        await generate(cleaned, nameFromFile(file.name))
      } catch (err) {
        setStatus('error')
        setStatusMsg(err instanceof Error ? err.message : t(lang, 'aiImport.failedRead'))
      }
    },
    [generate, lang],
  )

  const { isDragging, onDragEnter, onDragLeave, onDragOver, onDropEvent } = useFileDrop(handleFile)

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) handleFile(file)
    e.target.value = ''
  }

  const removeCard = (id: string) => {
    setAiCards((prev) => prev.filter((c) => c.id !== id))
  }

  const handleImport = async () => {
    if (aiCards.length === 0 || status === 'importing') return
    if (isNewTopic && !topicName.trim()) {
      toast.error(t(lang, 'aiImport.topicRequired'))
      return
    }
    setStatus('importing')
    try {
      let tid = topicId!
      if (isNewTopic) {
        const normalizedName = normalizeText(topicName.trim(), lang)
        const newTopic = await topicsApi.create(userId, normalizedName)
        tid = newTopic.id
      }
      const normalizedCards = aiCards.map(c => ({ question: normalizeText(c.question, lang), answer: normalizeText(c.answer, lang) }))
      await flashcardsApi.bulkCreate(userId, tid, normalizedCards)
      toast.success(
        isNewTopic
          ? t(lang, 'aiImport.createTopic', { count: normalizedCards.length }) + ` "${normalizeText(topicName.trim(), lang)}"`
          : t(lang, 'aiImport.importCards', { count: normalizedCards.length }),
      )
      onImported(tid)
      onClose()
    } catch (err) {
      setStatus('ready')
      toast.error(err instanceof Error ? err.message : t(lang, 'aiImport.importFailed'))
    }
  }

  const isBusy = status === 'extracting' || status === 'generating' || status === 'importing'

  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50 p-4"
      style={{ background: 'rgba(0,0,0,0.55)' }}
      onClick={(e) => { if (e.target === e.currentTarget && !isBusy) onClose() }}
    >
      <div
        className="w-full max-w-xl rounded-2xl border flex flex-col"
        style={{
          background: surface,
          borderColor: border,
          boxShadow: '0 24px 64px rgba(0,0,0,0.4)',
          maxHeight: '90vh',
        }}
      >
        <div className="flex items-center justify-between px-7 pt-6 pb-4 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" style={{ color: accent }} />
            <h2 className="text-base font-semibold" style={{ color: t1 }}>
              {isNewTopic ? t(lang, 'aiImport.titleNew') : t(lang, 'aiImport.title')}
            </h2>
          </div>
          <button
            onClick={onClose}
            disabled={isBusy}
            className="w-7 h-7 rounded-lg flex items-center justify-center disabled:opacity-40"
            style={{ background: elev, border: `1px solid ${border}`, color: t2 }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {(status === 'idle' || status === 'error') && (
          <div className="px-7 pb-4 shrink-0">
            <div
              className="flex rounded-xl p-1 gap-1"
              style={{ background: elev, border: `1px solid ${border}` }}
            >
              {(['file', 'text'] as Tab[]).map((tabKey) => (
                <button
                  key={tabKey}
                  onClick={() => { setTab(tabKey); setStatus('idle'); setStatusMsg('') }}
                  className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-sm font-medium transition-all"
                  style={{
                    background: tab === tabKey ? surface : 'transparent',
                    color: tab === tabKey ? t1 : t3,
                    boxShadow: tab === tabKey ? '0 1px 3px rgba(0,0,0,0.10)' : 'none',
                  }}
                >
                  {tabKey === 'file' ? <Upload className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                  {tabKey === 'file' ? t(lang, 'aiImport.file') : t(lang, 'aiImport.text')}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-7 pb-6 space-y-4 min-h-0">
          {(status === 'idle' || status === 'error') && tab === 'file' && (
            <div
              onDragEnter={onDragEnter}
              onDragLeave={onDragLeave}
              onDragOver={onDragOver}
              onDrop={onDropEvent}
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed cursor-pointer transition-all py-10"
              style={{
                borderColor: isDragging ? accent : 'rgb(var(--fl-border) / 0.20)',
                background: isDragging ? 'rgb(var(--fl-accent) / 0.05)' : elev,
              }}
            >
              <Upload className="w-8 h-8" style={{ color: isDragging ? accent : t3 }} />
              <div className="text-center">
                <p className="text-sm font-medium" style={{ color: isDragging ? accent : t1 }}>
                  {isDragging ? t(lang, 'aiImport.dropActive') : t(lang, 'aiImport.drop')}
                </p>
                <p className="text-xs mt-1" style={{ color: t3 }}>
                  {t(lang, 'aiImport.support')}
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept={getSupportedExtensions()}
                className="hidden"
                onChange={handleFileInput}
              />
            </div>
          )}

          {(status === 'idle' || status === 'error') && tab === 'text' && (
            <div className="space-y-3">
              <p className="text-xs" style={{ color: t2 }}>
                {t(lang, 'aiImport.textDesc')}
              </p>
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={t(lang, 'aiImport.pastePlaceholder')}
                rows={8}
                autoFocus
                className="w-full px-3 py-2.5 text-sm rounded-xl border resize-y"
                style={{ background: elev, borderColor: 'rgb(var(--fl-border) / 0.08)', color: t1, outline: 'none' }}
                onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.45)' }}
                onBlur={(e) => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.08)' }}
              />
                  {status === 'error' && (
                    <div className="px-4 py-3 rounded-xl text-sm border space-y-2" style={{ background: 'rgba(239,68,68,0.07)', borderColor: 'rgba(239,68,68,0.15)', color: '#F87171' }}>
                      <div>{statusMsg}</div>
                      {statusMsg.includes('credit') || statusMsg.includes('Credit') || statusMsg.includes('Hết credit') && (
                        <button
                          onClick={() => {
                            onClose()
                            navigate('/pricing')
                          }}
                          className="w-full py-2 rounded-lg text-xs font-semibold text-white"
                          style={{ background: 'rgb(var(--fl-accent))' }}
                        >
                          {t(lang, 'aiImport.goPricing')}
                        </button>
                      )}
                    </div>
                  )}
                  <button
                    onClick={() => generate(rawText, nameFromText(rawText))}
                    disabled={!rawText.trim()}
                    className="w-full py-2.5 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-40 transition-all hover:brightness-110"
                    style={{ background: accent }}
                  >
                    <Sparkles className="w-4 h-4" /> {t(lang, 'aiImport.generate')}
                  </button>
            </div>
          )}

          {status === 'error' && tab === 'file' && (
            <div className="px-4 py-3 rounded-xl text-sm border space-y-2" style={{ background: 'rgba(239,68,68,0.07)', borderColor: 'rgba(239,68,68,0.15)', color: '#F87171' }}>
              <div>{statusMsg}</div>
              <button
                onClick={() => {
                  onClose()
                  navigate('/pricing')
                }}
                className="w-full py-2 rounded-lg text-xs font-semibold text-white"
                style={{ background: 'rgb(var(--fl-accent))' }}
              >
                {t(lang, 'aiImport.goPricing')}
              </button>
            </div>
          )}

          {isBusy && (
            <div className="flex flex-col items-center justify-center gap-3 py-12">
              <Loader2 className="w-8 h-8 animate-spin" style={{ color: accent }} />
              <p className="text-sm" style={{ color: t2 }}>{statusMsg}</p>
              {status === 'generating' && (
                <button
                  onClick={handleCancel}
                  className="mt-2 px-4 py-1.5 rounded-lg text-xs font-medium transition-all"
                  style={{ background: elev, border: `1px solid ${border}`, color: t3 }}
                >
                  {t(lang, 'aiImport.cancel')}
                </button>
              )}
            </div>
          )}

          {status === 'ready' && (
            <div className="space-y-3">
              {isNewTopic && (
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: t2 }}>
                    {t(lang, 'aiImport.topicName')}
                  </label>
                  <input
                    value={topicName}
                    onChange={(e) => setTopicName(e.target.value)}
                    placeholder={t(lang, 'aiImport.topicPlaceholder')}
                    className="w-full px-3 py-2.5 text-sm rounded-xl border transition-all"
                    style={{ background: elev, borderColor: 'rgb(var(--fl-border) / 0.08)', color: t1, outline: 'none' }}
                    onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.45)' }}
                    onBlur={(e) => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.08)' }}
                  />
                </div>
              )}

              <p className="text-xs font-medium" style={{ color: t2 }}>
                {t(lang, 'aiImport.preview', { count: aiCards.length })}
              </p>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {aiCards.map((card) => (
                  <div
                    key={card.id}
                    className="flex gap-3 rounded-xl p-3 border"
                    style={{ background: elev, borderColor: border }}
                  >
                    <div className="flex-1 min-w-0 space-y-1">
                      <p className="text-xs font-semibold truncate" style={{ color: t1 }}>{card.question}</p>
                      <p className="text-xs leading-relaxed line-clamp-2" style={{ color: t2 }}>{card.answer}</p>
                    </div>
                    <button
                      onClick={() => removeCard(card.id)}
                      className="shrink-0 w-6 h-6 rounded-lg flex items-center justify-center self-start mt-0.5"
                      style={{ background: 'rgba(239,68,68,0.08)', color: '#F87171' }}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {status === 'ready' && (
          <div
            className="px-7 py-4 flex justify-end gap-2 shrink-0 border-t"
            style={{ borderColor: border }}
          >
            <button onClick={onClose} className="px-4 py-2 text-sm rounded-lg" style={{ color: t2 }}>
              {t(lang, 'common.cancel')}
            </button>
            <button
              onClick={handleImport}
              disabled={aiCards.length === 0 || (isNewTopic && !topicName.trim())}
              className="px-5 py-2 text-sm rounded-lg font-semibold text-white flex items-center gap-2 disabled:opacity-40 hover:brightness-110 transition-all"
              style={{ background: accent }}
            >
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
