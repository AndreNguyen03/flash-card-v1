import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Layers, Play, Plus, Search, X, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { useAppStore } from '../store'
import { flashcardsApi } from '../api/flashcards'
import { topicsApi } from '../api/topics'
import { useRealtimeSync } from '../hooks/useRealtimeSync'
import { parseImportText } from '@flashlearn/shared-utils'
import type { Flashcard } from '@flashlearn/shared-types'

function masteryInfo(card: Flashcard) {
  const total = card.correctCount + card.wrongCount
  if (total === 0)               return { color: '#5A6070', label: 'New' }
  const err = card.wrongCount / total
  if (err > 0.5)                 return { color: '#F87171', label: 'Struggling' }
  if (err > 0.2)                 return { color: '#FCD34D', label: 'Learning' }
  if (card.reviewLevel >= 5)     return { color: '#818CF8', label: 'Mastered' }
  return                                { color: '#34D399', label: 'Good' }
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
  const { topicId } = useParams<{ topicId: string }>()
  const navigate    = useNavigate()
  const user        = useAppStore((s) => s.user)

  const [topicName, setTopicName]     = useState('')
  const [flashcards, setFlashcards]   = useState<Flashcard[]>([])
  const [loading, setLoading]         = useState(true)
  const [error, setError]             = useState<string | null>(null)
  const [showCreate, setShowCreate]   = useState(false)
  const [editing, setEditing]         = useState<Flashcard | null>(null)
  const [deleting, setDeleting]       = useState<Flashcard | null>(null)
  const [formQ, setFormQ]             = useState('')
  const [formA, setFormA]             = useState('')
  const [search, setSearch]           = useState('')
  const [showImport, setShowImport]   = useState(false)
  const [importText, setImportText]   = useState('')
  const [importing, setImporting]     = useState(false)
  const [undoCard, setUndoCard]       = useState<Flashcard | null>(null)
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async () => {
    if (!user || !topicId) return
    const isInitial = flashcards.length === 0 && !topicName
    try {
      if (isInitial) setLoading(true); setError(null)
      const [topic, cards] = await Promise.all([
        topicsApi.getById(topicId),
        flashcardsApi.getByTopic(topicId),
      ])
      setTopicName(topic?.name ?? '')
      setFlashcards(cards)
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load') }
    finally { if (isInitial) setLoading(false) }
  }, [user, topicId, flashcards.length, topicName])

  useEffect(() => { load() }, [load])
  useRealtimeSync(user?.id, ['flashcards'], load)

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || !topicId || !formQ.trim() || !formA.trim()) return
    try {
      await flashcardsApi.create(user.id, topicId, formQ.trim(), formA.trim())
      setFormQ(''); setFormA(''); setShowCreate(false); await load()
      toast.success('Card created')
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to create'); toast.error('Failed to create card') }
  }
  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing || !formQ.trim() || !formA.trim()) return
    try {
      await flashcardsApi.update(editing.id, formQ.trim(), formA.trim())
      setEditing(null); setFormQ(''); setFormA(''); await load()
      toast.success('Card updated')
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to update'); toast.error('Failed to update card') }
  }
  const handleDelete = async () => {
    if (!deleting) return
    const backup = deleting
    try {
      await flashcardsApi.delete(deleting.id); setDeleting(null); await load()
      setUndoCard(backup)
      if (undoTimer.current) clearTimeout(undoTimer.current)
      const id = setTimeout(() => setUndoCard(null), 5000)
      undoTimer.current = id
      toast.success('Card deleted', {
        description: 'Deleted · Undo within 5s',
        action: {
          label: 'Undo',
          onClick: async () => {
            clearTimeout(id)
            try { await flashcardsApi.restore(backup); await load(); setUndoCard(null); toast.success('Card restored') }
            catch { toast.error('Failed to restore') }
          },
        },
        duration: 5000,
      })
    }
    catch (err) { setError(err instanceof Error ? err.message : 'Failed to delete'); setDeleting(null); toast.error('Failed to delete card') }
  }

  const handleUndo = async () => {
    if (!undoCard) return
    if (undoTimer.current) clearTimeout(undoTimer.current)
    try { await flashcardsApi.restore(undoCard); await load(); setUndoCard(null); toast.success('Card restored') }
    catch { toast.error('Failed to restore') }
  }

  const importParsed = useMemo(() => parseImportText(importText), [importText])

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
      {/* ── Back breadcrumb ── */}
      <Link
        to="/topics"
        className="inline-flex items-center gap-1.5 text-sm transition-colors"
        style={{ color: 'rgb(var(--fl-t3))' }}
        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = 'rgb(var(--fl-t2))' }}
        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = 'rgb(var(--fl-t3))' }}
      >
        ← Topics
      </Link>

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
          <button
            onClick={() => { setImportText(''); setShowImport(true) }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-colors"
            style={{ background: 'rgb(var(--fl-surface))', color: 'rgb(var(--fl-t2))', border: '1px solid rgb(var(--fl-border) / 0.10)' }}
          >
            <Upload className="w-4 h-4" /> Import
          </button>
          {flashcards.length > 0 && (
            <button
              onClick={() => navigate(`/study/${topicId}`)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-colors hover:brightness-110"
              style={{ background: 'rgb(var(--fl-accent))', boxShadow: '0 2px 10px rgba(99,102,241,0.25)' }}
            >
              <Play className="w-4 h-4 fill-white" /> Study
            </button>
          )}
          <button
            onClick={() => { setFormQ(''); setFormA(''); setShowCreate(true) }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-colors hover:brightness-110"
            style={{
              background: flashcards.length === 0 ? 'rgb(var(--fl-accent))' : 'rgb(var(--fl-surface))',
              color: flashcards.length === 0 ? '#fff' : 'rgb(var(--fl-t1))',
              border: flashcards.length === 0 ? 'none' : '1px solid rgb(var(--fl-border) / 0.10)',
              boxShadow: flashcards.length === 0 ? '0 2px 10px rgba(99,102,241,0.25)' : 'none',
            }}
          >
            <Plus className="w-4 h-4" /> Add Card
          </button>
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
            placeholder="Search cards…"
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
          <h3 className="text-base font-semibold mb-1.5" style={{ color: 'rgb(var(--fl-t1))' }}>No cards yet</h3>
          <p className="text-sm mb-6 max-w-sm leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>This topic is empty. Add your first flashcard or bulk import 30 cards at once.</p>
          <div className="flex gap-2">
            <button onClick={() => { setFormQ(''); setFormA(''); setShowCreate(true) }} className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-sm font-semibold text-white shadow-sm hover:brightness-110" style={{ background: 'rgb(var(--fl-accent))', boxShadow: '0 2px 10px rgba(99,102,241,0.30)' }}>
              <Plus className="w-4 h-4" /> Add your first card
            </button>
            <button onClick={() => setShowImport(true)} className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-sm font-medium" style={{ background: 'rgb(var(--fl-surface))', border: '1px solid rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' }}>
              <Upload className="w-4 h-4" /> Import
            </button>
          </div>
        </div>
      ) : (() => {
        const filtered = flashcards.filter(c => !search || c.question.toLowerCase().includes(search.toLowerCase()) || c.answer.toLowerCase().includes(search.toLowerCase()))
        if (filtered.length === 0) return (
          <div className="text-center py-12 rounded-xl border" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
            <Search className="w-8 h-8 mx-auto mb-3" style={{ color: 'rgb(var(--fl-t3))' }} />
            <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>No cards found</p>
            <p className="text-xs mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>No card matches "{search}"</p>
          </div>
        )
        return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((card, idx) => (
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
                    {(() => { const m = masteryInfo(card); return <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full" style={{ background: m.color + '18', color: m.color }}>{m.label}</span> })()}
                  </div>
                  <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-100">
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
                    <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-1.5" style={{ color: 'rgb(var(--fl-accent))' }}>Question</p>
                    <p className="text-[15px] font-semibold leading-relaxed whitespace-pre-wrap" style={{ color: 'rgb(var(--fl-t1))' }}>{card.question}</p>
                  </div>
                  <div className="h-px my-1" style={{ background: 'rgb(var(--fl-border) / 0.06)' }} />
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.10em] mb-1.5" style={{ color: 'rgb(var(--fl-t3))' }}>Answer</p>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'rgb(var(--fl-t2))' }}>{card.answer}</p>
                  </div>
                </div>
              </div>
          ))}
        </div>
        )
      })()
      }

      {showCreate && (
        <Modal title="Add Flashcard" onClose={() => setShowCreate(false)}>
          <form onSubmit={handleCreate} className="space-y-4">
            <TA label="Question" value={formQ} onChange={setFormQ} placeholder="What is…" autoFocus />
            <TA label="Answer" value={formA} onChange={setFormA} placeholder="The answer is…" />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm rounded-lg" style={{ color: 'rgb(var(--fl-t2))' }}>Cancel</button>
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
        <Modal title="Edit Flashcard" onClose={() => setEditing(null)}>
          <form onSubmit={handleUpdate} className="space-y-4">
            <TA label="Question" value={formQ} onChange={setFormQ} autoFocus />
            <TA label="Answer"   value={formA} onChange={setFormA} />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-sm rounded-lg" style={{ color: 'rgb(var(--fl-t2))' }}>Cancel</button>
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
        <Modal title="Import cards from text" onClose={() => setShowImport(false)}>
          <div className="space-y-4">
            <p className="text-xs leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
              Paste one card per line — <span style={{ color: 'rgb(var(--fl-t1))' }} className="font-medium">question | answer</span> · Tab or " - " also works. Empty lines & lines starting with # are skipped.
            </p>
            <pre className="text-[11px] p-3 rounded-lg" style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.06)', color: 'rgb(var(--fl-t2))' }}>
{`What is closure? | A function with preserved lexical scope
CAP theorem? | Consistency, Availability, Partition tolerance
# comment line is ignored`}
            </pre>
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={`What is React? | A JS library for UI\nExplain memoization | Caching results...`}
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
                  {importParsed.valid.length} valid · {importParsed.errors.length} errors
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
              <button type="button" onClick={() => setShowImport(false)} className="px-4 py-2 text-sm rounded-lg" style={{ color: 'rgb(var(--fl-t2))' }}>Cancel</button>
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

      {deleting && (
        <Modal title="Delete Card" onClose={() => setDeleting(null)}>
          <p className="text-sm mb-6 leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
            Delete this flashcard? This cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <button onClick={() => setDeleting(null)} className="px-4 py-2 text-sm rounded-lg" style={{ color: 'rgb(var(--fl-t2))' }}>Cancel</button>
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
