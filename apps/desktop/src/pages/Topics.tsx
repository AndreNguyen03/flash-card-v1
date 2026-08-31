import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Layers, MoreHorizontal, Pencil, Trash2, Search, X, ChevronRight, Play, Plus } from 'lucide-react'
import { useAppStore } from '../store'
import { topicsApi } from '../api/topics'
import { flashcardsApi } from '../api/flashcards'
import { useRealtimeSync } from '../hooks/useRealtimeSync'
import { Dialog } from '../components/ui/dialog'
import { Button } from '../components/ui/button'
import type { Topic } from '@flashlearn/shared-types'

type TopicFilter = 'all' | 'due' | 'weak' | 'mastered'

export default function Topics() {
  const user     = useAppStore((s) => s.user)
  const navigate = useNavigate()

  const [topics, setTopics]               = useState<Topic[]>([])
  const [cardCounts, setCardCounts]       = useState<Record<string, number>>({})
  const [masteredCounts, setMasteredCounts] = useState<Record<string, number>>({})
  const [dueCounts, setDueCounts]         = useState<Record<string, number>>({})
  const [loading, setLoading]             = useState(true)
  const [error, setError]                 = useState<string | null>(null)
  const [showCreate, setShowCreate]       = useState(false)
  const [editing, setEditing]             = useState<Topic | null>(null)
  const [deleting, setDeleting]           = useState<Topic | null>(null)
  const [formName, setFormName]           = useState('')
  const [menuOpen, setMenuOpen]           = useState<string | null>(null)
  const [search, setSearch]               = useState('')
  const [filter, setFilter]               = useState<TopicFilter>('all')
  const firstLoad = useRef(true)

  const load = useCallback(async () => {
    if (!user) return
    try {
      if (firstLoad.current) setLoading(true)
      setError(null)
      const data = await topicsApi.getAll(user.id)
      setTopics(data)
      const ids = data.map((t) => t.id)
      const [counts, due, mastered] = await Promise.all([
        flashcardsApi.getCountsByTopics(ids),
        flashcardsApi.getDueCountsByTopics(ids),
        flashcardsApi.getMasteredCountsByTopics(ids),
      ])
      setCardCounts(counts)
      setDueCounts(due)
      setMasteredCounts(mastered)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load topics')
    } finally {
      setLoading(false)
      firstLoad.current = false
    }
  }, [user])

  useEffect(() => { if (user) load() }, [user, load])
  useRealtimeSync(user?.id, ['topics', 'flashcards'], load)

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || !formName.trim()) return
    try {
      await topicsApi.create(user.id, formName.trim())
      setFormName(''); setShowCreate(false); await load()
      toast.success('Topic created', { description: formName.trim() })
    } catch { toast.error('Failed to create topic') }
  }
  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing || !formName.trim()) return
    try {
      await topicsApi.update(editing.id, formName.trim())
      setEditing(null); setFormName(''); await load()
      toast.success('Topic updated')
    } catch { toast.error('Failed to update') }
  }
  const handleDelete = async () => {
    if (!deleting) return
    try {
      await topicsApi.delete(deleting.id)
      setDeleting(null); await load()
      toast.success('Topic deleted')
    } catch { setDeleting(null); toast.error('Failed to delete') }
  }

  if (!user) return null

  // ── filter logic ──────────────────────────────────────────────────────────
  const bySearch = topics.filter((t) =>
    t.name.toLowerCase().includes(search.toLowerCase()),
  )
  const filtered = (() => {
    if (filter === 'due')      return bySearch.filter((t) => (dueCounts[t.id] ?? 0) > 0)
    if (filter === 'mastered') return bySearch.filter((t) => {
      const c = cardCounts[t.id] ?? 0; return c > 0 && (masteredCounts[t.id] ?? 0) === c
    })
    if (filter === 'weak')     return bySearch.filter((t) => {
      const c = cardCounts[t.id] ?? 0; return c > 0 && (masteredCounts[t.id] ?? 0) < c
    })
    return bySearch
  })()

  const dueTotal      = topics.reduce((n, t) => n + (dueCounts[t.id] ?? 0), 0)
  const weakTotal     = topics.filter((t) => { const c = cardCounts[t.id] ?? 0; return c > 0 && (masteredCounts[t.id] ?? 0) < c }).length
  const masteredTotal = topics.filter((t) => { const c = cardCounts[t.id] ?? 0; return c > 0 && (masteredCounts[t.id] ?? 0) === c }).length

  const FILTERS: { id: TopicFilter; label: string; count: number }[] = [
    { id: 'all',      label: 'All',      count: topics.length },
    { id: 'due',      label: 'Due',      count: dueTotal },
    { id: 'weak',     label: 'Weak',     count: weakTotal },
    { id: 'mastered', label: 'Mastered', count: masteredTotal },
  ]

  function getStatus(id: string) {
    const c = cardCounts[id] ?? 0, m = masteredCounts[id] ?? 0
    if (c === 0)    return { label: 'New',      dot: '#F59E0B' }
    if (m === c)    return { label: 'Mastered', dot: '#34D399' }
    return            { label: 'Learning', dot: '#818CF8' }
  }

  const inputStyle = {
    background: 'rgb(var(--fl-elev))',
    borderColor: 'rgb(var(--fl-border) / 0.10)',
    color: 'rgb(var(--fl-t1))',
    borderRadius: '10px',
  }

  return (
    <div
      className="w-full max-w-5xl xl:max-w-6xl mx-auto px-8 py-8 space-y-6"
      onClick={() => setMenuOpen(null)}
    >
      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>
            Topics
          </h1>
          <p className="text-sm mt-1" style={{ color: 'rgb(var(--fl-t2))' }}>
            {loading ? ' ' : `${topics.length} ${topics.length === 1 ? 'topic' : 'topics'} · choose what to study`}
          </p>
        </div>
        <Button
          onClick={(e) => { e.stopPropagation(); setFormName(''); setShowCreate(true) }}
          className="shrink-0 flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> New Topic
        </Button>
      </div>

      {/* ── Toolbar: search + filter tabs ────────────────────────────────── */}
      <div className="flex items-center gap-3 flex-wrap">
        {/* Search */}
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" style={{ color: 'rgb(var(--fl-t3))' }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            placeholder="Search topics..."
            className="w-full pl-9 pr-8 py-2 text-sm rounded-xl border transition-colors"
            style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.10)', color: 'rgb(var(--fl-t1))' }}
            onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.40)' }}
            onBlur={(e)  => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.10)' }}
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full"
              style={{ color: 'rgb(var(--fl-t3))' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filter pills */}
        <div
          className="flex items-center gap-1 p-1 rounded-xl shrink-0"
          style={{ background: 'rgb(var(--fl-surface))', border: '1px solid rgb(var(--fl-border) / 0.08)' }}
        >
          {FILTERS.map(({ id, label, count }) => (
            <button
              key={id}
              onClick={(e) => { e.stopPropagation(); setFilter(id) }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
              style={filter === id
                ? { background: 'rgb(var(--fl-accent))', color: '#fff' }
                : { color: 'rgb(var(--fl-t2))' }
              }
            >
              {label}
              {count > 0 && (
                <span
                  className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                  style={filter === id
                    ? { background: 'rgba(255,255,255,0.22)', color: '#fff' }
                    : { background: 'rgb(var(--fl-elev))', color: 'rgb(var(--fl-t3))' }
                  }
                >
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ── Error ────────────────────────────────────────────────────────── */}
      {error && (
        <div className="px-4 py-3 text-sm rounded-xl border" style={{ background: 'rgba(239,68,68,0.07)', borderColor: 'rgba(239,68,68,0.15)', color: '#F87171' }}>
          {error}
        </div>
      )}

      {/* ── Content ──────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-[60px] rounded-xl animate-pulse" style={{ background: 'rgb(var(--fl-surface))' }} />
          ))}
        </div>

      ) : topics.length === 0 ? (
        <div
          className="flex flex-col items-center text-center py-20 px-8 rounded-2xl border border-dashed"
          style={{ borderColor: 'rgb(var(--fl-border) / 0.12)', background: 'rgb(var(--fl-surface))' }}
        >
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ background: 'rgba(99,102,241,0.10)', border: '1px solid rgba(99,102,241,0.16)' }}>
            <Layers className="w-8 h-8" style={{ color: 'rgb(var(--fl-accent))' }} />
          </div>
          <p className="text-base font-semibold mb-1" style={{ color: 'rgb(var(--fl-t1))' }}>No topics yet</p>
          <p className="text-sm mb-6 max-w-sm leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
            Topics group cards by subject — e.g. Spring Boot, Kafka, SQL. Create your first topic to get started.
          </p>
          <Button onClick={() => setShowCreate(true)}>Create first topic</Button>
        </div>

      ) : filtered.length === 0 ? (
        <div className="text-center py-12 rounded-xl border" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
          <Search className="w-7 h-7 mx-auto mb-3" style={{ color: 'rgb(var(--fl-t3))' }} />
          <p className="text-sm font-semibold" style={{ color: 'rgb(var(--fl-t1))' }}>No topics found</p>
          <p className="text-xs mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>
            {search ? `No topic matches "${search}"` : 'No topics match this filter'}
          </p>
          {filter !== 'all' && (
            <button onClick={() => setFilter('all')} className="mt-3 text-xs font-medium" style={{ color: 'rgb(var(--fl-accent))' }}>
              Show all topics
            </button>
          )}
        </div>

      ) : (
        <div className="space-y-1.5">
          {filtered.map((topic) => {
            const count    = cardCounts[topic.id] ?? 0
            const due      = dueCounts[topic.id] ?? 0
            const mastered = masteredCounts[topic.id] ?? 0
            const progress = count > 0 ? mastered / count : 0
            const status   = getStatus(topic.id)

            return (
              <div
                key={topic.id}
                role="button"
                tabIndex={0}
                className="flex items-center gap-4 px-4 py-3.5 rounded-xl border transition-colors cursor-pointer"
                style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}
                onClick={() => navigate(`/topics/${topic.id}`)}
                onKeyDown={(e) => e.key === 'Enter' && navigate(`/topics/${topic.id}`)}
                onMouseEnter={(e) => {
                  const el = e.currentTarget as HTMLElement
                  el.style.background = 'rgb(var(--fl-elev))'
                  el.style.borderColor = 'rgb(var(--fl-border) / 0.14)'
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget as HTMLElement
                  el.style.background = 'rgb(var(--fl-surface))'
                  el.style.borderColor = 'rgb(var(--fl-border) / 0.08)'
                }}
              >
                {/* Status dot + label */}
                <div className="shrink-0 flex items-center gap-1.5 w-[88px]">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: status.dot }} />
                  <span className="text-xs font-medium" style={{ color: status.dot }}>{status.label}</span>
                </div>

                {/* Name + meta */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold truncate" style={{ color: 'rgb(var(--fl-t1))' }}>
                      {topic.name}
                    </span>
                    {due > 0 && (
                      <span className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: 'rgb(var(--fl-accent) / 0.12)', color: 'rgb(var(--fl-accent))' }}>
                        {due} due
                      </span>
                    )}
                  </div>
                  {count > 0 ? (
                    <div className="flex items-center gap-2 mt-1">
                      <div className="w-24 h-1 rounded-full overflow-hidden" style={{ background: 'rgb(var(--fl-border) / 0.12)' }}>
                        <div className="h-1 rounded-full" style={{ width: `${progress * 100}%`, background: '#34D399' }} />
                      </div>
                      <span className="text-[11px]" style={{ color: 'rgb(var(--fl-t3))' }}>
                        {count} cards &middot; {Math.round(progress * 100)}%
                      </span>
                    </div>
                  ) : (
                    <span className="text-[11px] mt-0.5 block" style={{ color: 'rgb(var(--fl-t3))' }}>No cards yet</span>
                  )}
                </div>

                {/* Action buttons — stopPropagation so row click doesn't fire */}
                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    disabled={count === 0}
                    onClick={() => navigate(`/study/${topic.id}`)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
                    style={{
                      background: count > 0 ? 'rgb(var(--fl-accent))' : 'rgb(var(--fl-elev))',
                      opacity: count === 0 ? 0.3 : 1,
                      cursor: count === 0 ? 'not-allowed' : 'pointer',
                    }}
                    title="Study this topic"
                  >
                    <Play className="w-3.5 h-3.5" style={{ fill: '#fff', stroke: 'none' }} />
                  </button>

                  {/* More menu */}
                  <div className="relative">
                    <button
                      onClick={(e) => { e.stopPropagation(); setMenuOpen(menuOpen === topic.id ? null : topic.id) }}
                      className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors hover:opacity-80"
                      style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t3))' }}
                      aria-label="More"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                    {menuOpen === topic.id && (
                      <div
                        className="absolute right-0 top-9 w-36 rounded-xl border py-1 z-20"
                        style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.10)', boxShadow: '0 8px 24px rgba(0,0,0,0.18)' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => { setMenuOpen(null); setEditing(topic); setFormName(topic.name) }}
                          className="w-full flex items-center gap-2 px-3 py-2 text-xs text-left hover:opacity-80"
                          style={{ color: 'rgb(var(--fl-t1))' }}
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          onClick={() => { setMenuOpen(null); setDeleting(topic) }}
                          className="w-full flex items-center gap-2 px-3 py-2 text-xs text-left"
                          style={{ color: '#F87171' }}
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ color: 'rgb(var(--fl-t3))' }}>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ── Dialogs ──────────────────────────────────────────────────────── */}
      <Dialog open={showCreate} onOpenChange={setShowCreate} title="New Topic">
        <form onSubmit={handleCreate} className="space-y-4">
          <input
            autoFocus
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            placeholder="e.g. Spring Boot"
            className="w-full px-3 py-2.5 text-sm rounded-xl border transition-colors"
            style={inputStyle}
            onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.45)' }}
            onBlur={(e)  => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.10)' }}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button type="submit" disabled={!formName.trim()}>Create</Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)} title="Edit Topic">
        <form onSubmit={handleUpdate} className="space-y-4">
          <input
            autoFocus
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            className="w-full px-3 py-2.5 text-sm rounded-xl border transition-colors"
            style={inputStyle}
            onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.45)' }}
            onBlur={(e)  => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.10)' }}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" disabled={!formName.trim()}>Save</Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(v) => !v && setDeleting(null)} title="Delete Topic">
        <p className="text-sm mb-6 leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
          Delete <span className="font-semibold" style={{ color: 'rgb(var(--fl-t1))' }}>"{deleting?.name}"</span>?{' '}
          This will remove all flashcards inside. This cannot be undone.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleting(null)}>Cancel</Button>
          <Button variant="destructive" onClick={handleDelete}>Delete</Button>
        </div>
      </Dialog>
    </div>
  )
}
