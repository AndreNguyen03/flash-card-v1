import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Layers, Play, Plus, Search, Sparkles, X, Upload, MoreHorizontal, CalendarDays } from 'lucide-react'
import { toast } from 'sonner'
import { useAppStore } from '../store'
import { flashcardsApi } from '../api/flashcards'
import { topicsApi } from '../api/topics'
import { useRealtimeSync } from '../hooks/useRealtimeSync'
import { parseImportText, t, normalizeText } from '@flashlearn/shared-utils'
import type { Flashcard } from '@flashlearn/shared-types'
import AutoImportModal from '../components/AutoImportModal'

function masteryInfo(card: Flashcard, lang: 'vi'|'en' = 'vi') {
  const total = card.correctCount + card.wrongCount
  if (total === 0)               return { color: '#5A6070', label: lang==='vi'?'Mới':'New' }
  const err = card.wrongCount / total
  if (err > 0.5)                 return { color: '#F87171', label: lang==='vi'?'Yếu':'Struggling' }
  if (err > 0.2)                 return { color: '#FCD34D', label: lang==='vi'?'Đang học':'Learning' }
  if (card.reviewLevel >= 5)     return { color: '#818CF8', label: lang==='vi'?'Đã thuộc':t(lang, 'topics.filterMastered') }
  return                                { color: '#34D399', label: lang==='vi'?'Tốt':'Good' }
}

const inputStyle = {
  background: 'rgb(var(--fl-elev))',
  borderColor: 'rgb(var(--fl-border) / 0.08)',
  color: 'rgb(var(--fl-t1))',
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50 p-4"
      style={{ background: 'rgba(0,0,0,0.5)' }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="w-full max-w-lg rounded-2xl border p-7 animate-fade-in"
        style={{
          background: 'rgb(var(--fl-surface))',
          borderColor: 'rgb(var(--fl-border) / 0.1)',
          boxShadow: '0 24px 64px rgba(0,0,0,0.4)',
        }}
      >
        <h2 className="text-base font-semibold mb-5" style={{ color: 'rgb(var(--fl-t1))' }}>{title}</h2>
        {children}
      </div>
    </div>
  )
}

function TA({ label, value, onChange, placeholder, autoFocus }: {
  label: string; value: string; onChange: (v: string) => void
  placeholder?: string; autoFocus?: boolean
}) {
  return (
    <div>
      <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgb(var(--fl-t2))' }}>{label}</label>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={3}
        autoFocus={autoFocus}
        className="w-full px-3 py-2.5 text-sm rounded-xl border resize-none transition-all duration-100"
        style={inputStyle}
        onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.45)' }}
        onBlur={(e) => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.08)' }}
      />
    </div>
  )
}

export default function TopicDetail() {
  const lang = useAppStore((s) => s.language) as 'vi'|'en'
  const { topicId } = useParams<{ topicId: string }>()
  const navigate    = useNavigate()
  const user        = useAppStore((s) => s.user)

  const PAGE_SIZE = 20

  const [topicName, setTopicName]     = useState('')
  const [flashcards, setFlashcards]   = useState<Flashcard[]>([])
  const [totalCards, setTotalCards]   = useState(0)
  const [page, setPage]               = useState(0)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loading, setLoading]         = useState(true)
  const [error, setError]             = useState<string | null>(null)
  const [showCreate, setShowCreate]   = useState(false)
  const [editing, setEditing]         = useState<Flashcard | null>(null)
  const [deleting, setDeleting]       = useState<Flashcard | null>(null)
  const [formQ, setFormQ]             = useState('')
  const [formA, setFormA]             = useState('')
  const [search, setSearch]           = useState('')
  const [searchResults, setSearchResults] = useState<Flashcard[]>([])
  const [searching, setSearching]     = useState(false)
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [showImport, setShowImport]   = useState(false)
  const [importText, setImportText]   = useState('')
  const [importing, setImporting]     = useState(false)
  const [showAiImport, setShowAiImport] = useState(false)
  const [examDate, setExamDate] = useState<string | null>(null)
  const [examSaving, setExamSaving] = useState(false)
  const [undoCard, setUndoCard]       = useState<Flashcard | null>(null)
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false)
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const initializedRef = useRef(false)

  const load = useCallback(async () => {
    if (!user || !topicId) return
    try {
      if (!initializedRef.current) setLoading(true)
      setError(null)
      const [topic, result] = await Promise.all([
        topicsApi.getById(topicId),
        flashcardsApi.getByTopicPage(topicId, 0, PAGE_SIZE),
      ])
      setTopicName(topic?.name ?? '')
      setExamDate(topic?.examDate ?? null)
      setFlashcards(result.cards)
      setTotalCards(result.total)
      setPage(0)
      initializedRef.current = true
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load') }
    finally { setLoading(false) }
  }, [user, topicId])

  const loadMore = async () => {
    if (!topicId || loadingMore) return
    setLoadingMore(true)
    try {
      const nextPage = page + 1
      const result = await flashcardsApi.getByTopicPage(topicId, nextPage, PAGE_SIZE)
      setFlashcards((prev) => [...prev, ...result.cards])
      setPage(nextPage)
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load') }
    finally { setLoadingMore(false) }
  }

  useEffect(() => { load() }, [load])
  useRealtimeSync(user?.id, ['flashcards'], load)

  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current)
    if (!search.trim() || !user) { setSearchResults([]); return }
    setSearching(true)
    searchTimer.current = setTimeout(async () => {
      try {
        const results = await flashcardsApi.search(user.id, search)
        setSearchResults(results.filter((c) => c.topicId === topicId))
      } catch { setSearchResults([]) }
      finally { setSearching(false) }
    }, 300)
    return () => { if (searchTimer.current) clearTimeout(searchTimer.current) }
  }, [search, user, topicId])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || !topicId || !formQ.trim() || !formA.trim()) return
    try {
      const q = normalizeText(formQ.trim(), lang)
      const a = normalizeText(formA.trim(), lang)
      await flashcardsApi.create(user.id, topicId, q, a)
      setFormQ(''); setFormA(''); setShowCreate(false); await load()
      toast.success(t(lang, 'study.cardCreated'))
    } catch (err) { setError(err instanceof Error ? err.message : t(lang,'common.failedCreate')); toast.error(t(lang,'common.failedCreate')) }
  }
  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing || !formQ.trim() || !formA.trim()) return
    try {
      const q = normalizeText(formQ.trim(), lang)
      const a = normalizeText(formA.trim(), lang)
      await flashcardsApi.update(editing.id, q, a)
      setEditing(null); setFormQ(''); setFormA(''); await load()
      toast.success(t(lang, 'study.cardUpdated'))
    } catch (err) { setError(err instanceof Error ? err.message : t(lang,'common.failedUpdate')); toast.error(t(lang,'common.failedUpdate')) }
  }
  const handleDelete = async () => {
    if (!deleting) return
    const backup = deleting
    try {
      await flashcardsApi.delete(deleting.id, user.id); setDeleting(null); await load()
      setUndoCard(backup)
      if (undoTimer.current) clearTimeout(undoTimer.current)
      const id = setTimeout(() => setUndoCard(null), 5000)
      undoTimer.current = id
      toast.success(t(lang, 'study.cardDeleted'), {
        description: t(lang, 'common.cardDeletedUndo'),
        action: {
          label: t(lang, 'common.undo'),
          onClick: async () => {
            clearTimeout(id)
            try { await flashcardsApi.restore(backup); await load(); setUndoCard(null); toast.success(t(lang, 'common.cardRestored')) }
            catch { toast.error(t(lang, 'common.failedRestore')) }
          },
        },
        duration: 5000,
      })
    }
    catch (err) { setError(err instanceof Error ? err.message : t(lang,'common.failedDelete')); setDeleting(null); toast.error(t(lang,'common.failedDelete')) }
  }

  const handleUndo = async () => {
    if (!undoCard) return
    if (undoTimer.current) clearTimeout(undoTimer.current)
    try { await flashcardsApi.restore(undoCard); await load(); setUndoCard(null); toast.success(t(lang, 'common.cardRestored')) }
    catch { toast.error(t(lang, 'common.failedRestore')) }
  }

  const importParsed = useMemo(() => parseImportText(importText, lang), [importText, lang])

  const handleImport = async () => {
    if (!user || !topicId || importParsed.valid.length === 0 || importing) return
    setImporting(true)
    try {
      await flashcardsApi.bulkCreate(user.id, topicId, importParsed.valid)
      setImportText(''); setShowImport(false); await load()
      toast.success(`Imported ${importParsed.valid.length} cards`)
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Failed to import') }
    finally { setImporting(false) }
  }

  if (!user) return null

  return (
    <div className="w-full max-w-5xl xl:max-w-6xl mx-auto px-8 py-8 space-y-6">
      {/* ── Breadcrumb: Topics › Tên topic ── */}
      <nav className="flex items-center gap-1.5 text-xs" aria-label="Breadcrumb">
        <Link
          to="/topics"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-full transition-colors"
          style={{ color: 'rgb(var(--fl-t3))' }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = 'rgb(var(--fl-t1))'; (e.currentTarget as HTMLElement).style.background = 'rgb(var(--fl-elev))' }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = 'rgb(var(--fl-t3))'; (e.currentTarget as HTMLElement).style.background = 'transparent' }}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
          {t(lang, 'nav.topics')}
        </Link>
        <span style={{ color: 'rgb(var(--fl-t3))', opacity: 0.5 }}>›</span>
        <span className="px-2 py-1 rounded-full truncate max-w-[260px] font-medium" style={{ color: 'rgb(var(--fl-t1))', background: 'rgb(var(--fl-surface))', border: '1px solid rgb(var(--fl-border) / 0.08)' }}>
          {topicName || '…'}
        </span>
      </nav>

      {/* ── Page header ── */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>
            {topicName || '…'}
          </h1>
          <p className="text-sm mt-1" style={{ color: 'rgb(var(--fl-t2))' }}>
            {loading ? ' ' : `${flashcards.length} ${flashcards.length === 1 ? 'card' : 'cards'}`}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {flashcards.length > 0 && (
            <button
              onClick={() => navigate(`/study/${topicId}`)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-colors hover:brightness-105"
              style={{ background: 'rgb(var(--fl-elev))', color: 'rgb(var(--fl-t1))', border: '1px solid rgb(var(--fl-border) / 0.10)' }}
            >
              <Play className="w-4 h-4" /> {t(lang, 'topicDetail.study')}
            </button>
          )}
          <button
            onClick={() => { setFormQ(''); setFormA(''); setShowCreate(true) }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-colors hover:brightness-110"
            style={{
              background: 'rgb(var(--fl-accent))',
              color: '#fff',
              border: 'none',
              boxShadow: '0 2px 10px rgba(99,102,241,0.25)',
            }}
          >
            <Plus className="w-4 h-4" /> {t(lang, 'topicDetail.addCard')}
          </button>
          <div className="relative">
            <button
              onClick={() => setHeaderMenuOpen((v) => !v)}
              className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors hover:opacity-80"
              style={{ background: 'rgb(var(--fl-surface))', border: '1px solid rgb(var(--fl-border) / 0.10)', color: 'rgb(var(--fl-t2))' }}
              aria-label="More"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
            {headerMenuOpen && (
              <div
                className="absolute right-0 top-10 w-44 rounded-xl border py-1 z-20"
                style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.10)', boxShadow: '0 8px 24px rgba(0,0,0,0.18)' }}
                onClick={() => setHeaderMenuOpen(false)}
              >
                {flashcards.length > 0 && (
                  <button
                    onClick={() => navigate(`/study/${topicId}`)}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs text-left hover:opacity-80"
                    style={{ color: 'rgb(var(--fl-t1))' }}
                  >
                    <Play className="w-3.5 h-3.5" /> {t(lang, 'topicDetail.study')}
                  </button>
                )}
                <button
                  onClick={() => { setImportText(''); setShowImport(true) }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-left hover:opacity-80"
                  style={{ color: 'rgb(var(--fl-t1))' }}
                >
                  <Upload className="w-3.5 h-3.5" /> {t(lang, 'topicDetail.import')}
                </button>
                <button
                  onClick={() => setShowAiImport(true)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-left hover:opacity-80"
                  style={{ color: 'rgb(var(--fl-t1))' }}
                >
                  <Sparkles className="w-3.5 h-3.5" /> AI Import
                </button>
                <div className="px-3 py-2 border-t mt-1" style={{ borderColor: 'rgb(var(--fl-border) / 0.08)' }} onClick={(e)=>e.stopPropagation()}>
                  <p className="text-[10px] font-medium mb-1" style={{ color: 'rgb(var(--fl-t3))' }}>{lang==='vi'?'Ngày thi':'Exam date'}</p>
                  <input
                    type="date"
                    value={examDate ? examDate.slice(0,10) : ''}
                    onChange={async (e)=>{
                      const v = e.target.value ? new Date(e.target.value).toISOString() : null
                      setExamDate(v)
                      if(!topicId) return
                      setExamSaving(true)
                      try{ await topicsApi.updateExamDate(topicId, v)}catch(err){ console.error(err)}
                      finally{ setExamSaving(false)}
                    }}
                    className="w-full px-2 py-1 text-xs rounded-lg border"
                    style={{ background: 'rgb(var(--fl-elev))', borderColor: 'rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t2))' }}
                  />
                  {examSaving && <span className="text-[10px] mt-1 block" style={{color:'rgb(var(--fl-t3))'}}>{t(lang,'common.saving')}</span>}
                  <Link to="/review" className="mt-2 inline-flex items-center gap-1 text-xs" style={{ color: 'rgb(var(--fl-accent))' }}><CalendarDays className="w-3 h-3"/> {lang==='vi'?'Xem lịch ôn':'View schedule'} →</Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl text-sm border" style={{ background: 'rgba(239,68,68,0.07)', borderColor: 'rgba(239,68,68,0.15)', color: '#F87171' }}>
          {error}
        </div>
      )}

      {undoCard && (
        <div className="px-4 py-3 rounded-xl text-sm flex items-center justify-between border" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.10)', color: 'rgb(var(--fl-t1))' }}>
          <span>Card deleted &middot; <span style={{ color: 'rgb(var(--fl-t2))' }}>{undoCard.question.slice(0, 40)}</span></span>
          <button onClick={handleUndo} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white" style={{ background: 'rgb(var(--fl-accent))' }}>Undo</button>
        </div>
      )}

      {/* Search flashcards — lọc theo Q/A */}
      {flashcards.length > 3 && (
        <div className="relative max-w-md mb-5">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'rgb(var(--fl-t3))' }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(lang, 'topicDetail.searchPlaceholder')}
            className="w-full pl-9 pr-9 py-2.5 text-sm rounded-xl border transition-all duration-100"
            style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' }}
            onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.30)'; e.target.style.background = 'rgb(var(--fl-elev))' }}
            onBlur={(e) => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.08)'; e.target.style.background = 'rgb(var(--fl-surface))' }}
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full" style={{ background: 'rgb(var(--fl-elev))' }}>
              <X className="w-3.5 h-3.5" style={{ color: 'rgb(var(--fl-t2))' }} />
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl animate-pulse" style={{ background: 'rgb(var(--fl-surface))' }} />
          ))}
        </div>
      ) : flashcards.length === 0 ? (
        <div className="flex flex-col items-center justify-center text-center py-16 px-8 rounded-2xl border min-h-[42vh]" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', borderStyle: 'dashed' }}>
          <div className="w-20 h-20 rounded-2xl flex items-center justify-center mb-5" style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.08)' }}>
            <Layers className="w-9 h-9" style={{ color: 'rgb(var(--fl-accent))' }} />
          </div>
          <h3 className="text-base font-semibold mb-1.5" style={{ color: 'rgb(var(--fl-t1))' }}> {t(lang, 'topicDetail.noCards')}</h3>
          <p className="text-sm mb-6 max-w-sm leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>{t(lang, 'topicDetail.noCardsDesc')}</p>
          <div className="flex flex-wrap gap-2 justify-center">
            <button onClick={() => setShowAiImport(true)} className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-sm font-semibold text-white shadow-sm hover:brightness-110" style={{ background: 'rgb(var(--fl-accent))', boxShadow: '0 2px 10px rgba(99,102,241,0.30)' }}>
              <Sparkles className="w-4 h-4" /> AI Import
            </button>
            <button onClick={() => { setFormQ(''); setFormA(''); setShowCreate(true) }} className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-sm font-medium" style={{ background: 'rgb(var(--fl-surface))', border: '1px solid rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' }}>
              <Plus className="w-4 h-4" /> {t(lang, 'topicDetail.addFirst')}
            </button>
            <button onClick={() => setShowImport(true)} className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-sm font-medium" style={{ background: 'rgb(var(--fl-surface))', border: '1px solid rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' }}>
              <Upload className="w-4 h-4" /> {t(lang, 'topicDetail.import')}
            </button>
          </div>
        </div>
      ) : (() => {
        const displayCards = search.trim() ? searchResults : flashcards
        if (search.trim() && searching) return (
          <div className="text-center py-12" style={{ color: 'rgb(var(--fl-t3))' }}>{lang === 'vi' ? 'Đang tìm…' : 'Searching…'}</div>
        )
        if (displayCards.length === 0 && search.trim()) return (
          <div className="text-center py-12 rounded-xl border" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
            <Search className="w-8 h-8 mx-auto mb-3" style={{ color: 'rgb(var(--fl-t3))' }} />
            <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}> {t(lang, 'topicDetail.noFound')}</p>
            <p className="text-xs mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'topicDetail.noMatch', {query: search})}</p>
          </div>
        )
        return (
        <>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {displayCards.map((card, idx) => (
              <div
                key={card.id}
                className="group relative flex flex-col rounded-2xl border p-6 transition-all duration-100"
                style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.14)'; (e.currentTarget as HTMLElement).style.boxShadow = '0 4px 16px rgba(0,0,0,0.10)' }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.08)'; (e.currentTarget as HTMLElement).style.boxShadow = '0 1px 3px rgba(0,0,0,0.06)' }}
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold tracking-widest px-2 py-1 rounded-full" style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.06)', color: 'rgb(var(--fl-t3))' }}>#{String(idx + 1).padStart(2, '0')}</span>
                    {(() => { const m = masteryInfo(card, lang); return <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full" style={{ background: m.color + '18', color: m.color }}>{m.label}</span> })()}
                  </div>
                  <div className="flex items-center gap-1.5 opacity-30 group-hover:opacity-100 transition-opacity duration-100">
                    <button
                      onClick={() => { setEditing(card); setFormQ(card.question); setFormA(card.answer) }}
                      className="w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-100"
                      style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t2))' }}
                      title="Edit"
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4z"/></svg>
                    </button>
                    <button
                      onClick={() => setDeleting(card)}
                      className="w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-100"
                      style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.12)', color: '#F87171' }}
                      title="Delete"
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                    </button>
                  </div>
                </div>
                <div className="flex-1 flex flex-col justify-center gap-3 py-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-1.5" style={{ color: 'rgb(var(--fl-accent))' }}> {t(lang, 'topicDetail.question')}</p>
                    <p className="text-[15px] font-semibold leading-relaxed whitespace-pre-wrap" style={{ color: 'rgb(var(--fl-t1))' }}>{card.question}</p>
                  </div>
                  <div className="h-px my-1" style={{ background: 'rgb(var(--fl-border) / 0.06)' }} />
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-1.5" style={{ color: 'rgb(var(--fl-t3))' }}> {t(lang, 'topicDetail.answer')}</p>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'rgb(var(--fl-t2))' }}>{card.answer}</p>
                  </div>
                </div>
              </div>
          ))}
        </div>

        {!search && flashcards.length < totalCards && (
          <div className="flex justify-center mt-4">
            <button
              onClick={loadMore}
              disabled={loadingMore}
              className="px-6 py-2.5 rounded-xl text-sm font-medium transition-all duration-100 disabled:opacity-50"
              style={{ background: 'rgb(var(--fl-surface))', border: '1px solid rgb(var(--fl-border) / 0.10)', color: 'rgb(var(--fl-t2))' }}
            >
              {loadingMore
                ? (lang === 'vi' ? 'Đang tải…' : 'Loading…')
                : (lang === 'vi' ? `Xem thêm (${totalCards - flashcards.length} thẻ)` : `Load more (${totalCards - flashcards.length} cards)`)}
            </button>
          </div>
        )}
        </>
        )
      })()
      }

      {showCreate && (
        <Modal title={t(lang, 'topicDetail.addCard')} onClose={() => setShowCreate(false)}>
          <form onSubmit={handleCreate} className="space-y-4">
            <TA label={t(lang, 'topicDetail.question')} value={formQ} onChange={setFormQ} placeholder="What is…" autoFocus />
            <TA label={t(lang, 'topicDetail.answer')} value={formA} onChange={setFormA} placeholder="The answer is…" />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm rounded-lg" style={{ color: 'rgb(var(--fl-t2))' }}> {t(lang, 'common.cancel')}</button>
              <button
                type="submit"
                disabled={!formQ.trim() || !formA.trim()}
                className="px-4 py-2 text-sm rounded-lg font-medium text-white disabled:opacity-40"
                style={{ background: 'rgb(var(--fl-accent))' }}
              >
                Add Card
              </button>
            </div>
          </form>
        </Modal>
      )}

      {editing && (
        <Modal title={t(lang, 'common.edit')} onClose={() => setEditing(null)}>
          <form onSubmit={handleUpdate} className="space-y-4">
            <TA label={t(lang, 'topicDetail.question')} value={formQ} onChange={setFormQ} autoFocus />
            <TA label={t(lang, 'topicDetail.answer')} value={formA} onChange={setFormA} />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-sm rounded-lg" style={{ color: 'rgb(var(--fl-t2))' }}> {t(lang, 'common.cancel')}</button>
              <button
                type="submit"
                disabled={!formQ.trim() || !formA.trim()}
                className="px-4 py-2 text-sm rounded-lg font-medium text-white disabled:opacity-40"
                style={{ background: 'rgb(var(--fl-accent))' }}
              >
                Save
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showImport && (
        <Modal title={t(lang, 'topicDetail.import')} onClose={() => setShowImport(false)}>
          <div className="space-y-4">
            <p className="text-xs leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
              {lang === 'vi'
                ? <>Mỗi dòng một thẻ — <span style={{ color: 'rgb(var(--fl-t1))' }} className="font-medium">câu hỏi | câu trả lời</span>. Dấu Tab hoặc " - " cũng được. Dòng trống và dòng bắt đầu bằng # sẽ bị bỏ qua.</>
                : <>One card per line — <span style={{ color: 'rgb(var(--fl-t1))' }} className="font-medium">question | answer</span>. Tab or " - " also works. Empty lines &amp; lines starting with # are skipped.</>
              }
            </p>
            <pre className="text-[11px] p-3 rounded-lg" style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.06)', color: 'rgb(var(--fl-t2))' }}>
{lang === 'vi'
  ? `Thủ đô của Việt Nam? | Hà Nội\nCông thức tính diện tích hình tròn? | π × r²\n# dòng comment bị bỏ qua`
  : `What is closure? | A function with preserved lexical scope\nCAP theorem? | Consistency, Availability, Partition tolerance\n# comment line is ignored`}
            </pre>
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={lang === 'vi' ? `Thủ đô Pháp? | Paris\nCông thức H2O? | Nước...` : `What is React? | A JS library for UI\nExplain memoization | Caching results...`}
              rows={8}
              autoFocus
              className="w-full px-3 py-2.5 text-sm rounded-xl border resize-y"
              style={inputStyle}
              onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.45)' }}
              onBlur={(e) => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.08)' }}
            />
            {importText.trim() && (
              <div className="space-y-2">
                <p className="text-xs" style={{ color: importParsed.valid.length ? '#34D399' : 'rgb(var(--fl-t3))' }}>
                  {lang === 'vi'
                    ? `${importParsed.valid.length} thẻ hợp lệ · ${importParsed.errors.length} lỗi`
                    : `${importParsed.valid.length} valid · ${importParsed.errors.length} errors`}
                </p>
                {importParsed.errors.length > 0 && (
                  <div className="max-h-28 overflow-auto rounded-lg p-2 space-y-1" style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.12)' }}>
                    {importParsed.errors.map((e, i) => (
                      <p key={i} className="text-xs" style={{ color: '#F87171' }}>Line {e.line}: {e.reason} — "{e.raw.slice(0, 60)}"</p>
                    ))}
                  </div>
                )}
                {importParsed.valid.length > 0 && (
                  <div className="max-h-28 overflow-auto rounded-lg p-2 space-y-1" style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.06)' }}>
                    {importParsed.valid.slice(0, 5).map((c, i) => (
                      <p key={i} className="text-xs truncate" style={{ color: 'rgb(var(--fl-t2))' }}><span style={{ color: 'rgb(var(--fl-t1))' }}>{c.question}</span> → {c.answer}</p>
                    ))}
                    {importParsed.valid.length > 5 && <p className="text-xs" style={{ color: 'rgb(var(--fl-t3))' }}>+ {importParsed.valid.length - 5} more</p>}
                  </div>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowImport(false)} className="px-4 py-2 text-sm rounded-lg" style={{ color: 'rgb(var(--fl-t2))' }}> {t(lang, 'common.cancel')}</button>
              <button
                onClick={handleImport}
                disabled={importParsed.valid.length === 0 || importing}
                className="px-5 py-2 text-sm rounded-lg font-medium text-white disabled:opacity-40"
                style={{ background: 'rgb(var(--fl-accent))' }}
              >
                {importing ? 'Importing…' : `Import ${importParsed.valid.length || ''} ${importParsed.valid.length === 1 ? 'card' : 'cards'}`.trim()}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {showAiImport && topicId && user && (
        <AutoImportModal
          topicId={topicId}
          userId={user.id}
          onClose={() => setShowAiImport(false)}
          onImported={() => load()}
        />
      )}

      {deleting && (
        <Modal title={t(lang, 'common.delete')} onClose={() => setDeleting(null)}>
          <p className="text-sm mb-6 leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
            {t(lang, 'common.confirmDelete', { name: deleting?.question?.slice(0, 40) ?? '' })}
          </p>
          <div className="flex justify-end gap-2">
            <button onClick={() => setDeleting(null)} className="px-4 py-2 text-sm rounded-lg" style={{ color: 'rgb(var(--fl-t2))' }}> {t(lang, 'common.cancel')}</button>
            <button
              onClick={handleDelete}
              className="px-4 py-2 text-sm rounded-lg font-medium"
              style={{ background: 'rgba(239,68,68,0.12)', color: '#F87171' }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.18)' }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.12)' }}
            >
              Delete
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
